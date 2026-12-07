/**
 * 2차 베타 설문 (BETA-GATE-2 §3-4 · 대표 2026-12-07 "찾거나 헤매게 해서는 안 된다").
 *
 * 설문 주소는 여기 한 곳. 네 자리(랜딩 2차 베타 박스 · 신청 성공 뒤 · 완주 화면 · /beta)가 SurveyLink 부품으로 가져다 쓴다
 * (lib/__tests__/beta/betaGate2.test.ts 가 화면 코드에 다른 설문 주소가 없는지 본다).
 */
export const BETA2_SURVEY_URL =
  "https://docs.google.com/forms/d/e/1FAIpQLScvzvNQ5VIhqPOca6kWbJ5V4hzyvduyHNXxHFMgVG2ntv_giA/viewform";

/** 완주 화면의 [설문 참여하기] — 2차 베타 모집이 끝나는 시각(BETA2_CLOSE_AT · lib/landing/phase.ts)까지만 보인다. */
export function showRunSurvey(closeAtMs: number, nowMs: number): boolean {
  return nowMs <= closeAtMs;
}
