/**
 * scheduleNewsAutoQueue — 매일 00:05 KST · 하루 자동 초안 한도에서 넘친 일을 가치 순서대로 먼저 만든다
 * (NEWS-4 PR 4a · 원장 D-137). `5 0 * * *` + Asia/Seoul · asia-northeast3. 초안만 — 발행은 대표가 뉴스데스크에서.
 *
 *   가치 순서 = 마감과 최종 크라운 → 주간 차트 → 개막 → 외신 종합 → 장기 1위 · 1위 독주 → 사설 · 기획
 *   (같은 종류끼리는 참여가 많은 대회가 위). 판단 = core/newsAutoDrain · 한도 · 대기 줄 = newsAutoStore.
 *   새 날의 자리를 대기 줄이 먼저 쓴다 — 그날 다른 자동 초안(06:40 외신 · 09:15 차트 뒤 …)은 남은 자리를 쓴다.
 *   재료는 만드는 순간에 다시 읽는다. 조건이 사라진 일(숨긴 대회 · 독주가 끝남 · 이미 있음)은 줄에서 지운다.
 * NEWS-15 — 맨 앞에서 크라운 카드 언급 잠금의 두 수(로그인 팬 · 공개 대회)를 하루 한 번 센다(새 예약을 만들지 않는다).
 * 시험 서버에서는 뉴스 AI 스위치(NEWS_DRAFT_AI=off)면 돌지 않는다.
 */
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { adminAuth, adminDb } from "./admin";
import { refreshCrownLock } from "./core/newsCrownLockStore";
import { newsDraftAiOff } from "./core/newsAiSwitch";
import { drainAutoQueue, runQueued, type QueueRunners } from "./core/newsAutoDrain";
import { runInterimDraft, runOpenDraft, runQueuedWeekly, runResultDraft } from "./core/newsDraftRunners";
import { generatePressDraft, pressDraftsEnabled } from "./core/pressDraftCore";
import { isValidArticleCategory } from "./_news/articleDoc";
import { listAutoQueue, removeQueued, slotOnlyGate } from "./newsAutoStore";
import { draftPlanningById } from "./newsPlanning";
import { afterChartDeps, loadTournamentDoc, openDeps, weeklyDeps } from "./newsRunnerDeps";
import { makePressDeps } from "./pressShared";
import { loadNewsTopics } from "./newsShared";

const DRAIN_BUDGET_MS = 420_000;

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
      // 줄에 선 뒤 기사거리를 껐으면 만들지 않는다(차트 뒤 크론과 같은 기준).
      if (!(await loadNewsTopics()).result) return "gone";
      return runResultDraft(tid, { ...afterChartDeps(apiKey, gate), loadTournament: async () => data });
    },
    weekly: async (tid, queuedAt) => runQueuedWeekly(tid, queuedAt, weeklyDeps(apiKey, gate)),
    press: async (category) => {
      if (!isValidArticleCategory(category) || !pressDraftsEnabled(process.env)) return "gone";
      // claim — 그날 표지를 잡는다: 같은 날 06:40 외신 크론이 같은 분야를 한 건 더 만들지 않게(외신의 "이미 있음"은 표지뿐).
      return (await generatePressDraft(category, makePressDeps(apiKey), { claim: true, gate })).outcome;
    },
    interim: async (kind, tid) => runInterimDraft(kind, tid, await loadTournamentDoc(tid), afterChartDeps(apiKey, gate)),
    planning: async (id) => (await draftPlanningById(id, apiKey, gate)).outcome,
  };
}

/** NEWS-15 나 — 하루 한 번 세기(AI 와 상관없이 · 실패해도 대기 줄은 돈다 · 그날은 어제 상태 그대로). */
async function refreshCrownLockDaily(): Promise<void> {
  try {
    logger.info("news crown lock: counted", await refreshCrownLock(adminDb, (n, t) => adminAuth.listUsers(n, t), Date.now()));
  } catch (e) {
    logger.error("news crown lock: count failed — keeping the last state", e);
  }
}

export const scheduleNewsAutoQueue = onSchedule(
  {
    schedule: "5 0 * * *",
    timeZone: "Asia/Seoul",
    region: "asia-northeast3",
    secrets: ["ANTHROPIC_API_KEY", "BRAVE_SEARCH_API_KEY"],
    timeoutSeconds: 540,
    // 겹쳐 돌지 않게(같은 일을 두 번 만들지 않는다 — 실행기의 "이미 있음" 검사가 최종 방어).
    maxInstances: 1,
  },
  async () => {
    await refreshCrownLockDaily();
    if (newsDraftAiOff(process.env)) return;
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      logger.error("scheduleNewsAutoQueue: ANTHROPIC_API_KEY unset — skipping");
      return;
    }
    const startedAt = Date.now();
    try {
      const runners = queueRunners(apiKey);
      const r = await drainAutoQueue({
        listQueue: listAutoQueue,
        remove: removeQueued,
        run: (item) => runQueued(item, runners),
        logInfo: (m) => logger.info(m),
        logError: (m, e) => logger.error(m, e),
        // 제한 540초 — 한 건이 길어도 2분 안쪽이라 7분을 넘기면 새 일을 시작하지 않는다.
        outOfTime: () => Date.now() - startedAt > DRAIN_BUDGET_MS,
      });
      logger.info("scheduleNewsAutoQueue: done", r);
    } catch (err) {
      logger.error("scheduleNewsAutoQueue: failed", err);
    }
  },
);
