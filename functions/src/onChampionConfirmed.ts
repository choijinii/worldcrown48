/**
 * onChampionConfirmed — Firestore trigger that generates a Voter's Crown Card
 * (Domain 3 · The Arena, handoff §3, 부록 D, ADR-0005).
 *
 * C-1 is per-Voter: there is NO global `tournaments.status='closed'`. When a
 * Voter completes THE FINAL, advanceRound sets `roundProgress.complete=true` +
 * `championId`. This trigger fires on that false→true edge, renders the 1.91:1
 * PNG server-side, uploads it to Storage, and writes the `crown_cards` doc.
 *
 * Idempotent: the pure guard ignores redelivered "already complete" events, and
 * we skip if `crown_cards/{cardId}` already exists — so a Voter gets exactly one
 * card **per 판(Run)** even under at-least-once trigger delivery.
 *
 * RUN-1: 판마다 카드가 1장씩 남는다(AC 4). 회차는 진행 문서의 **필드**에서 읽는다 —
 * 문서 id를 파싱하지 않는다(§9 함정 2: 실제 슬러그가 '_'를 포함해 잘라내면 깨진다).
 * Storage 경로에도 회차가 들어간다 — 문서만 나누고 그림이 하나면 2판째가 1판째 그림을
 * 덮어써서 AC 5(지난 카드 보존)가 실패한다(§9 함정 10).
 *
 * CARD-NO-1 (대표 2026-12-03 ~ 12-04): 로그인 계정의 카드는 저장되는 그 트랜잭션에서 연도별 일련번호와
 * 등급 글자를 받는다(core/cardSerialStore). 익명 계정 카드는 번호가 없다 — 로그인 뒤 linkSessionVote 가
 * 구글 uid 로 다시 완주시킨 판이 이 트리거를 다시 지나며 그 순간 번호를 받는다. 번호 앞에 완주를 먼저 센다
 * (onRunCompleted 와 같은 표지 · 두 번 세지 않음) — 100번째 완주 판의 카드가 첫 T 카드가 되게.
 *
 * Region inherits `asia-northeast3` from setGlobalOptions in index.ts.
 */
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb, adminStorage } from "./admin";
import { championPhoto, crownPngInput, isNumberedAccount, shouldGenerateCrownCard, type RoundProgressData } from "./core/onChampionConfirmedCore";
import { writeCardWithSerial } from "./core/cardSerialStore";
import { countRunInTx } from "./core/runCountStore";
import { buildCrownCardRecord, crownCardId } from "./core/crownCardRecord";
import { crownCardStoragePath } from "./_run/runDocId";
import { renderCrownPng } from "./core/canvasServer";
import { fetchFirstThumb, youtubeThumbBase } from "./core/youtubeThumb";
import {
  CROWN_RENDER_ALERT_TYPE,
  recordRenderFailure,
  type AlertStore,
} from "./core/crownRenderAlert";

/** admin_alerts 저장소 — 시각은 서버 시각으로 찍는다(차트 dedup 과 같은 필드 이름). */
const adminAlertStore: AlertStore = {
  async findOpen() {
    const snap = await adminDb
      .collection("admin_alerts")
      .where("type", "==", CROWN_RENDER_ALERT_TYPE)
      .where("resolved", "==", false)
      .limit(1)
      .get();
    const doc = snap.docs[0];
    return doc ? { id: doc.id, count: Number(doc.get("count")) } : null;
  },
  async create(doc) {
    await adminDb.collection("admin_alerts").add({
      ...doc,
      createdAt: FieldValue.serverTimestamp(),
      firstSeenAt: FieldValue.serverTimestamp(),
    });
  },
  async update(id, patch) {
    await adminDb
      .collection("admin_alerts")
      .doc(id)
      .update({ ...patch, createdAt: FieldValue.serverTimestamp() });
  },
};

export const onChampionConfirmed = onDocumentUpdated(
  "roundProgress/{progressId}",
  async (event) => {
    const before = event.data?.before.data() as RoundProgressData | undefined;
    const after = event.data?.after.data() as RoundProgressData | undefined;

    if (!shouldGenerateCrownCard(before, after) || !after) return;
    const voterUid = after.userId as string;
    const tournamentId = after.tournamentId as string;
    const championId = after.championId as string;
    // 옛 진행 문서(회차 도입 전)에는 필드가 없다 → 1회차 (AC 11).
    const runIndex = Number(after.runIndex ?? 1);

    // Idempotency — never regenerate an existing card (판마다 1장).
    const cardId = crownCardId(voterUid, tournamentId, runIndex);
    const cardRef = adminDb.collection("crown_cards").doc(cardId);
    if ((await cardRef.get()).exists) return;

    // Denormalise Tournament + Champion Contestant for the card.
    const [tournamentSnap, contestantSnap] = await Promise.all([
      adminDb.collection("tournaments").doc(tournamentId).get(),
      adminDb.collection("contestants").doc(championId).get(),
    ]);
    const tournament = tournamentSnap.data();
    const contestant = contestantSnap.data();
    if (!tournament || !contestant) return;

    const tournamentTitle = String(tournament.title ?? "");
    const tournamentCategory = String(tournament.category ?? "");

    // Render the 1.91:1 PNG. A render failure is PERMANENT (e.g. the node-canvas
    // binary is absent on this instance) — log and return WITHOUT throwing, so the
    // at-least-once trigger does not retry-storm for days. CARD-FIX(2026-10-04):
    // 로그 한 줄만으로는 1주일 넘게 아무도 몰랐다 → 운영자 페이지 알림에도 남긴다.
    // ⚠️ 로그 문구의 "render failed" 는 대표 메일 알림(로그 기반 알림)의 조건이다 — 바꾸지 마라.
    // IMAGE-1 (원장 D-77) — 그림 엔트리 챔피언은 그 그림을 사진 자리에(HTTP 가 아니라 Storage 에서 경로로).
    // IMAGE-1 PR 3 — 영상 대회는 그 엔트리의 유튜브 썸네일(4초 안에 못 받으면 다음 주소 · 다 실패하면 이니셜).
    // 내린 엔트리(D-93)는 늘 이니셜. 못 받는 것은 렌더 실패로 세지 않는다.
    const photoRef = championPhoto(contestant, youtubeThumbBase(process.env));
    let photo: Buffer | undefined;
    if (photoRef?.kind === "storage") {
      try {
        [photo] = await adminStorage.bucket().file(photoRef.storagePath).download();
      } catch (err) {
        console.warn(`[onChampionConfirmed] champion photo unavailable for ${cardId} — card without photo:`, err);
      }
    } else if (photoRef?.kind === "youtube") {
      photo =
        (await fetchFirstThumb(photoRef.urls, (url) => fetch(url, { signal: AbortSignal.timeout(4000) }))) ?? undefined;
      if (!photo) console.warn(`[onChampionConfirmed] youtube thumbnail unavailable for ${cardId} — card without photo`);
    }

    let png: Buffer;
    try {
      // 카드 안 이름 = 언어와 상관없이 영어, 없으면 한글 (NAME-I18N-1 · 원장 D-62).
      png = renderCrownPng(
        crownPngInput({ tournamentId, tournament, contestant }),
        photo,
        photoRef?.kind === "storage" ? photoRef.focusY : 40,
      );
    } catch (err) {
      console.error(
        `[onChampionConfirmed] render failed for ${cardId} (canvas unavailable?) — skipping without retry:`,
        err,
      );
      await recordRenderFailure(adminAlertStore, { error: err, cardId, tournamentId });
      return;
    }

    // Upload (admin SDK only — storage.rules). storage.rules makes /crown-cards
    // publicly readable, so we use the tokenless Firebase media URL — no
    // getSignedUrl, which would need signBlob perms the default runtime SA lacks.
    const storagePath = crownCardStoragePath(tournamentId, voterUid, runIndex);
    const bucket = adminStorage.bucket();
    await bucket.file(storagePath).save(png, { contentType: "image/png", resumable: false });
    const imageUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(storagePath)}?alt=media`;

    // Write the crown_cards doc (createdAt stamped here; builder validates).
    const record = buildCrownCardRecord({
      voterUid,
      tournamentId,
      championId,
      tournamentTitle,
      tournamentCategory,
      imageUrl,
      runIndex,
    });
    // CARD-NO-1 — 로그인 계정이면 완주를 먼저 세고(100번째 판 = 첫 T 카드), 카드 쓰기와 번호를 한 트랜잭션으로.
    const numbered = isNumberedAccount(
      await adminAuth.getUser(voterUid).then(
        (user) => ({ ok: true as const, user }),
        (err: { code?: string }) =>
          err?.code === "auth/user-not-found" ? { ok: true as const, user: null } : { ok: false as const },
      ),
    );
    if (numbered) {
      // 세기가 실패해도 카드는 만든다(완주 수는 onRunCompleted 가 따로 센다).
      await countRunInTx(adminDb, voterUid, event.params.progressId, tournamentId, FieldValue).catch((err) =>
        console.warn(`[onChampionConfirmed] run count before serial failed for ${cardId}:`, err),
      );
    }
    await writeCardWithSerial(adminDb, cardRef, { ...record }, { uid: voterUid, numbered, now: new Date() }, FieldValue);
  },
);
