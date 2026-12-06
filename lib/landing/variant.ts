/**
 * 랜딩 페이지 반달 교대 (LANDING-1 · 결정 A — 대표 2026-12-06).
 *
 * 매달 한국 날짜 1~15일은 1번 "떠오르는 매치", 16일~말일은 2번 "영화관 스크린".
 * 서버가 이 함수로 정해 내려 준다 — 화면에서 정하면 첫 그림이 바뀌며 깜빡인다.
 * `?landing=1` · `?landing=2` 는 눈검사용 강제 보기(누구나).
 */
export type LandingVariant = 1 | 2;

/** 지금 코드에 들어 있는 시안. 여기 없는 시안을 달라고 하면 1번을 보여 준다(PR A 때는 1번만 있었다). */
export const LANDING_READY_VARIANTS: readonly LandingVariant[] = [1, 2];

const KST_OFFSET_MS = 9 * 3_600_000;

/** 한국 시각(UTC+9 · 서머타임 없음)의 날짜 중 '일'. */
export function kstDayOfMonth(nowMs: number): number {
  return new Date(nowMs + KST_OFFSET_MS).getUTCDate();
}

export function landingVariant(input: {
  nowMs: number;
  query: string | undefined;
  ready?: readonly LandingVariant[];
}): LandingVariant {
  const ready = input.ready ?? LANDING_READY_VARIANTS;
  const wanted: LandingVariant =
    input.query === "1" ? 1 : input.query === "2" ? 2 : kstDayOfMonth(input.nowMs) <= 15 ? 1 : 2;
  return ready.includes(wanted) ? wanted : 1;
}
