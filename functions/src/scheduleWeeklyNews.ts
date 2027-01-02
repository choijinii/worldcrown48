/**
 * scheduleWeeklyNews — 매주 금 12:00 KST 크론 → 주간 차트 기사 초안, **대회 하나에 하나** (WEEKLY-1 · 대표 결정 2026-12-28).
 * `0 12 * * 5` + Asia/Seoul, asia-northeast3.
 *
 *   기사 대상(공개된 진행 중 대회 · 마감 전 · 완주 10판 이상)이 5개까지면 대회마다 1건, 6개부터는 2건을 돌아가며(core/newsWeeklyPick).
 *   대상이 없으면 만들지 않는다. 같은 날 다시 돌아도 그 대회의 주간 초안이 있으면 건너뛴다.
 * 재료 = 이미 있는 ranking_cache 의 그 대회 차트. 초안만 — 발행은 대표가 뉴스데스크에서.
 */
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { runWeeklyDrafts } from "./core/newsDraftRunners";
import { weeklyDeps } from "./newsRunnerDeps";
import { autoDraftGate } from "./newsAutoStore";

export const scheduleWeeklyNews = onSchedule(
  {
    schedule: "0 12 * * 5",
    timeZone: "Asia/Seoul",
    region: "asia-northeast3",
    secrets: ["ANTHROPIC_API_KEY", "BRAVE_SEARCH_API_KEY"],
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
      const r = await runWeeklyDrafts(weeklyDeps(apiKey, autoDraftGate));
      logger.info("scheduleWeeklyNews: done", r);
    } catch (err) {
      logger.error("scheduleWeeklyNews: failed", err);
    }
  },
);
