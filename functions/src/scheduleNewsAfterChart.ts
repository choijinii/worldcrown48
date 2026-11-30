/**
 * scheduleNewsAfterChart — NEWS-3 결정 P(대표 2026-11-30): 차트 발표(09:00 · 21:00 KST · scheduleRankingCache) 15분 뒤.
 *   ① 마감 결과 초안(마감과 최종 크라운) — 마감이 지났고 · 공개 대회 · 판 수 10 이상 · 마감 뒤 발표된 차트 · 아직 없음 → 1건
 *   ② 마감 전 중간 기사 — 장기 1위(14번 연속) · 1위 독주(100점 이상 4번 연속) · 종류마다 대회당 한 번
 *   판단은 core/newsAfterChartCore · 몸통은 core/newsDraftRunners.runAfterChart. 이 파일은 Firestore · AI 를 붙이는 얇은 어댑터.
 *
 * 차트 발표 함수 끝에 붙이지 않은 이유: 발표 함수는 다시 세기에 540초 예산을 쓴다 — AI 호출과 실패가 거기 얹히면
 * 차트 발표가 늦거나 멈출 수 있다. 따로 두면 뉴스 쪽이 실패해도 차트 발표는 그대로다.
 * 첫 완주 신호로 결과 초안을 만들던 onChampionForNews 는 없앴다(크라운 카드 onChampionConfirmed 는 그대로).
 */
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { runAfterChart } from "./core/newsDraftRunners";
import { NEWS_INTERIM_DOC, interimSettingsFrom, type ArchiveGenLike } from "./core/newsAfterChartCore";
import { ARCHIVE } from "./core/rankingArchive";
import { makeNewsCreateMessage, newNewsSlug, kstStamp, existingDraftKeys, writeNewsDraft, loadNewsPolicyLines, loadNewsTopics } from "./newsShared";
import { kstDate } from "./core/voteRecord";
import { newsDraftAiOff } from "./core/newsAiSwitch";

const DAY_MS = 86_400_000;
/** 마감 뒤 결과 초안을 찾는 기간 — 한 번 놓쳐도 다음 발표들에서 다시 본다. */
const RESULT_LOOKBACK_DAYS = 7;

export const scheduleNewsAfterChart = onSchedule(
  {
    schedule: "15 9,21 * * *",
    timeZone: "Asia/Seoul",
    region: "asia-northeast3",
    secrets: ["ANTHROPIC_API_KEY"],
    timeoutSeconds: 540,
  },
  async () => {
    if (newsDraftAiOff(process.env)) return;
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      logger.error("scheduleNewsAfterChart: ANTHROPIC_API_KEY unset — skipping");
      return;
    }
    try {
      const r = await runAfterChart({
        loadCandidates: async () => {
          const since = Timestamp.fromMillis(Date.now() - RESULT_LOOKBACK_DAYS * DAY_MS);
          const snap = await adminDb.collection("tournaments").where("tournamentDeadline", ">", since).get();
          return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
        },
        loadRankingCache: async (tid) => {
          const d = (await adminDb.collection("ranking_cache").doc(tid).get()).data();
          if (!d) return undefined;
          const at = (d.generatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? null;
          return { ...d, generatedAtMs: at };
        },
        loadArchiveGens: async (tid, n) => {
          const snap = await adminDb.collection(ARCHIVE).doc(tid).collection("gens").orderBy("seq", "desc").limit(n).get();
          return snap.docs.map((d) => d.data() as ArchiveGenLike);
        },
        existingDraftKeys,
        loadInterimSettings: async () => interimSettingsFrom((await adminDb.doc(NEWS_INTERIM_DOC).get()).data()),
        createMessage: makeNewsCreateMessage(apiKey),
        writeNewsDraft,
        newSlug: newNewsSlug,
        kstDay: kstDate,
        stamp: kstStamp,
        nowMs: Date.now,
        logError: (m, e) => logger.error(m, e),
        logInfo: (m) => logger.info(m),
        loadPolicyLines: loadNewsPolicyLines,
        loadTopics: loadNewsTopics,
      });
      logger.info("scheduleNewsAfterChart: done", r);
    } catch (err) {
      logger.error("scheduleNewsAfterChart: failed", err);
    }
  },
);
