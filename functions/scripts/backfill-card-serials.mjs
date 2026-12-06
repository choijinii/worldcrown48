#!/usr/bin/env node
/**
 * backfill-card-serials.mjs — 지난 크라운 카드에 일련번호를 채운다 (CARD-NO-1 · 대표 2026-12-03 ~ 12-04).
 *
 * 번호가 없는 크라운 카드(crown_cards) 가운데 로그인 계정의 것을 **만든 시각 순서대로** 채운다.
 *   · 연도 = 카드를 만든 한국 시각 · 등급 글자 = 카드를 만든 순간 그 계정이 가진 가장 높은 배지
 *     (베타 카드는 네이비를 받기 전이라 글자 없음)
 *   · 익명 계정 카드(옮겨지지 않은 게스트 판) · 계정이 없는 카드 · 만든 시각이 없는 카드는 건너뛴다
 *   · 새 카드와 같은 카운터(card_serials/{연도}) · 같은 트랜잭션(functions/src/core/cardSerialStore) —
 *     실행 중에 새 카드가 생겨도 번호가 겹치지 않는다. 두 번 돌려도 같다(이미 번호가 있으면 건너뜀).
 *
 * 기본은 dry-run — 연도별 채울 장수 · 첫 번호와 끝 번호 · 등급 글자별 장수 · 건너뛴 익명 계정 카드 수만 찍고
 * 아무것도 쓰지 않는다. 대표 확인 뒤 --apply. 출력에 uid 원문 · 메일은 남기지 않는다.
 *
 * 먼저 함수 빌드(functions/lib)가 있어야 한다: (cd functions && npm run build)
 *   FIREBASE_ADMIN_SDK_KEY="$(cat <키파일>)" node functions/scripts/backfill-card-serials.mjs
 *   FIREBASE_ADMIN_SDK_KEY="$(cat <키파일>)" node functions/scripts/backfill-card-serials.mjs --apply
 * 에뮬레이터: FIRESTORE_EMULATOR_HOST · FIREBASE_AUTH_EMULATOR_HOST 가 있으면 그쪽(--project demo-…).
 */
import admin from "firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { formatSummaryLines, planSerialBackfill, summarizeAssigned, summarizeSerialPlan } from "./backfill-card-serials.lib.mjs";
import cardSerial from "../lib/core/cardSerial.js";
import cardSerialStore from "../lib/core/cardSerialStore.js";

const { buildSerialFields } = cardSerial;
const { assignSerialToExisting, SERIAL_COUNTERS } = cardSerialStore;

function parseArgs(argv) {
  const out = { apply: false, project: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") out.apply = true;
    else if (a === "--project") out.project = argv[++i];
    else if (a === "--help" || a === "-h") {
      console.log("backfill-card-serials [--apply] [--project id]  (기본 dry-run)");
      process.exit(0);
    } else throw new Error(`알 수 없는 인자: ${a}`);
  }
  return out;
}

function init(project) {
  const raw = process.env.FIREBASE_ADMIN_SDK_KEY;
  if (raw) {
    const json = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
    admin.initializeApp({ credential: admin.credential.cert(json) });
  } else {
    admin.initializeApp({ projectId: project ?? process.env.GCLOUD_PROJECT ?? "demo-wc48" });
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  init(args.project);
  const db = admin.firestore();

  const snap = await db.collection("crown_cards").get();
  const cards = snap.docs.map((d) => ({
    id: d.id,
    voterUid: typeof d.get("voterUid") === "string" ? d.get("voterUid") : undefined,
    createdAtMs: typeof d.get("createdAt")?.toMillis === "function" ? d.get("createdAt").toMillis() : null,
    hasSerial: typeof d.get("serialNo") === "number",
  }));

  // 번호 없는 카드의 주인만 계정을 조회한다(100개씩).
  const uids = [...new Set(cards.filter((c) => !c.hasSerial && c.voterUid).map((c) => c.voterUid))];
  const numbered = new Set();
  const anonymous = new Set();
  for (let i = 0; i < uids.length; i += 100) {
    const r = await admin.auth().getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })));
    for (const u of r.users) (u.providerData?.length ? numbered : anonymous).add(u.uid);
  }

  const { todo, skipped } = planSerialBackfill(cards, numbered, anonymous);

  let summary;
  if (args.apply) {
    const done = [];
    for (const c of todo) {
      const r = await assignSerialToExisting(db, db.collection("crown_cards").doc(c.id), { uid: c.voterUid, at: new Date(c.createdAtMs) }, FieldValue);
      if (r) done.push(r);
    }
    summary = summarizeAssigned(done);
  } else {
    const badges = new Map();
    for (const uid of new Set(todo.map((c) => c.voterUid))) badges.set(uid, (await db.collection("users").doc(uid).get()).data()?.badges);
    const lastByYear = new Map();
    for (const d of (await db.collection(SERIAL_COUNTERS).get()).docs) lastByYear.set(Number(d.id), Number(d.get("last")) || 0);
    summary = summarizeSerialPlan(todo, badges, lastByYear, buildSerialFields);
  }

  console.log(args.apply ? "[실행] 채웠습니다" : "[dry-run] 쓰지 않았습니다");
  console.log(`크라운 카드 ${snap.size}장 · 이미 번호 있음 ${skipped.already}장`);
  console.log(`  건너뜀: 익명 계정 카드 ${skipped.anonymous}장 · 계정 없음 ${skipped.missing}장 · 만든 시각 없음 ${skipped.noDate}장`);
  for (const line of formatSummaryLines(summary)) console.log(line);
}

main().catch((e) => {
  console.error("ERR", e.message);
  process.exit(1);
});
