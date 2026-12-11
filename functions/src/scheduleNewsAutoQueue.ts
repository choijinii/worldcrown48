/**
 * scheduleNewsAutoQueue — 매일 00:05 KST · 하루 자동 초안 한도에서 넘친 일을 가치 순서대로 먼저 만든다
 * (NEWS-4 PR 4a · 원장 D-137). `5 0 * * *` + Asia/Seoul · asia-northeast3. 초안만 — 발행은 대표가 뉴스데스크에서.
 *
 *   가치 순서 = 마감과 최종 크라운 → 주간 차트 → 개막 → 외신 종합 → 장기 1위 · 1위 독주 → 사설 · 기획
 *   (같은 종류끼리는 참여가 많은 대회가 위). 판단 = core/newsAutoDrain · 한도 · 대기 줄 = newsAutoStore.
 *   새 날의 자리를 대기 줄이 먼저 쓴다 — 그날 다른 자동 초안(06:40 외신 · 09:15 차트 뒤 …)은 남은 자리를 쓴다.
 *   재료는 만드는 순간에 다시 읽는다. 조건이 사라진 일(숨긴 대회 · 독주가 끝남 · 이미 있음)은 줄에서 지운다.
 * 시험 서버에서는 뉴스 AI 스위치(NEWS_DRAFT_AI=off)면 돌지 않는다.
 */
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { newsDraftAiOff } from "./core/newsAiSwitch";
import { drainAutoQueue, runQueued, type QueueRunners } from "./core/newsAutoDrain";
import { runInterimDraft, runOpenDraft, runResultDraft, runWeeklyDraft } from "./core/newsDraftRunners";
import { generatePressDraft, pressDraftsEnabled } from "./core/pressDraftCore";
import { isValidArticleCategory } from "./_news/articleDoc";
import { listAutoQueue, removeQueued, slotOnlyGate } from "./newsAutoStore";
import { draftPlanningById } from "./newsPlanning";
import { afterChartDeps, loadTournamentDoc, openDeps, weeklyDeps } from "./newsRunnerDeps";
import { makePressDeps } from "./pressShared";

export function queueRunners(apiKey: string): QueueRunners {
  const gate = slotOnlyGate;
  return {
    open: async (tid) => {
      const data = await loadTournamentDoc(tid);
      // 숨겼거나 지운 대회는 개막 기사를 만들지 않는다.
      if (!data || data.status !== "active") return "gone";
      return runOpenDraft(tid, data, openDeps(apiKey, gate));
    },
    result: async (tid) => {
      const data = await loadTournamentDoc(tid);
      // 숨겼거나 지운 대회는 결과 기사를 만들지 않는다(차트 뒤 크론과 같은 기준).
      if (!data || data.status !== "active") return "gone";
      return runResultDraft(tid, { ...afterChartDeps(apiKey, gate), loadTournament: async () => data });
    },
    weekly: async () => (await runWeeklyDraft(weeklyDeps(apiKey, gate))).outcome,
    press: async (category) => {
      if (!isValidArticleCategory(category) || !pressDraftsEnabled(process.env)) return "gone";
      return (await generatePressDraft(category, makePressDeps(apiKey), { gate })).outcome;
    },
    interim: async (kind, tid) => runInterimDraft(kind, tid, await loadTournamentDoc(tid), afterChartDeps(apiKey, gate)),
    planning: async (id) => (await draftPlanningById(id, apiKey, gate)).outcome,
  };
}

export const scheduleNewsAutoQueue = onSchedule(
  {
    schedule: "5 0 * * *",
    timeZone: "Asia/Seoul",
    region: "asia-northeast3",
    secrets: ["ANTHROPIC_API_KEY"],
    timeoutSeconds: 540,
    // 겹쳐 돌지 않게(같은 일을 두 번 만들지 않는다 — 실행기의 "이미 있음" 검사가 최종 방어).
    maxInstances: 1,
  },
  async () => {
    if (newsDraftAiOff(process.env)) return;
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      logger.error("scheduleNewsAutoQueue: ANTHROPIC_API_KEY unset — skipping");
      return;
    }
    try {
      const runners = queueRunners(apiKey);
      const r = await drainAutoQueue({
        listQueue: listAutoQueue,
        remove: removeQueued,
        run: (item) => runQueued(item, runners),
        logInfo: (m) => logger.info(m),
        logError: (m, e) => logger.error(m, e),
      });
      logger.info("scheduleNewsAutoQueue: done", r);
    } catch (err) {
      logger.error("scheduleNewsAutoQueue: failed", err);
    }
  },
);
