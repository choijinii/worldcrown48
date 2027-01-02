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
import { runAfterChart } from "./core/newsDraftRunners";
import { afterChartDeps } from "./newsRunnerDeps";
import { newsDraftAiOff } from "./core/newsAiSwitch";
import { autoDraftGate } from "./newsAutoStore";

export const scheduleNewsAfterChart = onSchedule(
  {
    schedule: "15 9,21 * * *",
    timeZone: "Asia/Seoul",
    region: "asia-northeast3",
    secrets: ["ANTHROPIC_API_KEY", "BRAVE_SEARCH_API_KEY"],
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
      // NEWS-4 PR 4a(원장 D-137) — 하루 자동 초안 한도: 자리가 없으면 만들지 않고 대기 줄에 적는다(autoDraftGate).
      const r = await runAfterChart(afterChartDeps(apiKey, autoDraftGate));
      logger.info("scheduleNewsAfterChart: done", r);
    } catch (err) {
      logger.error("scheduleNewsAfterChart: failed", err);
    }
  },
);
