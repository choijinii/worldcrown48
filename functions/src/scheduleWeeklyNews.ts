/**
 * scheduleWeeklyNews — 매주 금 12:00 KST 크론 → 주간 랭킹 동향 news DRAFT
 * (ND-1 §3 #7, AC 3). `0 12 * * 5` + Asia/Seoul, asia-northeast3.
 *
 * Reuses the existing ranking_cache (누적 기반, 현행 — TODO(ND-CROWN-SCORE) 랭킹
 * 개편 시 데이터 소스 스왑). DRAFT-ONLY (AC 1). An empty field (참가 직후) yields a
 * 0-active digest — still a draft, never a throw. Idempotency uses the KST week's
 * date in the doc — a re-fire on the same day is deduped by an existing weekly
 * draft dated today.
 *
 * NEWS-0a — 시험 대회(isTestTournament)와 문서가 없는 대회의 순위 기록은 세지 않는다(몸통 runWeeklyDraft).
 */
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { runWeeklyDraft } from "./core/newsDraftRunners";
import { weeklyDeps } from "./newsRunnerDeps";
import { autoDraftGate } from "./newsAutoStore";

export const scheduleWeeklyNews = onSchedule(
  {
    schedule: "0 12 * * 5",
    timeZone: "Asia/Seoul",
    region: "asia-northeast3",
    secrets: ["ANTHROPIC_API_KEY"],
    timeoutSeconds: 300,
  },
  async () => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      logger.error("scheduleWeeklyNews: ANTHROPIC_API_KEY unset — skipping");
      return;
    }
    try {
      // NEWS-4 PR 4a(원장 D-137) — 하루 자동 초안 한도: 자리가 없으면 만들지 않고 대기 줄에 적는다(autoDraftGate).
      const r = await runWeeklyDraft(weeklyDeps(apiKey, autoDraftGate));
      if (r.outcome === "deferred") logger.info("scheduleWeeklyNews: daily auto-draft limit — weekly draft queued");
      if (r.outcome === "exists") logger.info("scheduleWeeklyNews: weekly draft already exists today — skip");
    } catch (err) {
      logger.error("scheduleWeeklyNews: failed", err);
    }
  },
);
