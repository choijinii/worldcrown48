/**
 * scheduleVideoGoneCheck — 매일 06:00 KST, 진행 중인 영상 대회의 엔트리 영상이 유튜브에 살아 있는지 본다
 * (ENTRY-VIDEO-1 3-4 · 원장 D-163). 판정 · 알림 모양은 core/videoGoneCheck.ts.
 *
 * 비용: 유튜브 공개 확인 주소(oEmbed) — 돈 0 · YouTube Data API 할당량 0. 2026-12-15 기준 진행 중인 영상 대회 약 4개 ×
 * 엔트리 48개 = 하루 약 190번. 동시에 8개씩 · 한 번에 5초 안에 답이 없으면 "모름"(알리지 않음).
 * 사라진 영상은 관리자 알림 `admin_alerts/video_gone_{엔트리}_{영상 번호}` 에 한 번만 — 바꾸거나 내리지 않는다.
 */
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { pickGoneCheckTargets, runGoneCheck, type GoneCheckTarget } from "./core/videoGoneCheck";

const CONCURRENCY = 8;
const TIMEOUT_MS = 5000;

async function oembedStatus(videoId: string): Promise<number> {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  return res.status;
}

export const scheduleVideoGoneCheck = onSchedule(
  { schedule: "0 6 * * *", timeZone: "Asia/Seoul", region: "asia-northeast3", timeoutSeconds: 300 },
  async () => {
    try {
      const nowMs = Date.now();
      const tSnap = await adminDb.collection("tournaments").where("status", "==", "active").get();
      const tournaments = tSnap.docs.map((d) => ({ id: d.id, data: d.data() }));
      const contestantsByTournament: Record<string, { id: string; data: Record<string, unknown> }[]> = {};
      for (const t of tournaments) {
        if (t.data.mediaKind === "image") continue;
        const cSnap = await adminDb.collection("contestants").where("tournamentId", "==", t.id).get();
        contestantsByTournament[t.id] = cSnap.docs.map((d) => ({ id: d.id, data: d.data() }));
      }
      const targets = pickGoneCheckTargets(tournaments, contestantsByTournament, nowMs);

      // 8개씩 나눠 돌린다(유튜브에 한꺼번에 몰리지 않게).
      const totals = { checked: 0, gone: 0, unknown: 0, newAlerts: 0 };
      for (let i = 0; i < targets.length; i += CONCURRENCY) {
        const slice: GoneCheckTarget[] = targets.slice(i, i + CONCURRENCY);
        const parts = await Promise.all(
          slice.map((t) =>
            runGoneCheck([t], {
              nowMs,
              oembedStatus,
              createAlertOnce: async (id, doc) => {
                try {
                  await adminDb.collection("admin_alerts").doc(id).create({ ...doc, createdAt: FieldValue.serverTimestamp() });
                  return true;
                } catch (err) {
                  if ((err as { code?: number }).code === 6) return false; // ALREADY_EXISTS — 이미 알렸다
                  throw err;
                }
              },
            }),
          ),
        );
        for (const p of parts) {
          totals.checked += p.checked;
          totals.gone += p.gone;
          totals.unknown += p.unknown;
          totals.newAlerts += p.newAlerts;
        }
      }
      logger.info(
        `scheduleVideoGoneCheck: ${totals.checked} videos in ${tournaments.length} active Tournament(s) · gone ${totals.gone} · unknown ${totals.unknown} · new alerts ${totals.newAlerts}`,
      );
    } catch (err) {
      // 크론은 throw 로 죽지 않는다 — 내일 다시 돈다.
      logger.error("scheduleVideoGoneCheck: failed", err);
    }
  },
);
