/**
 * 라커룸 배지 계산 (LOCKER-1 PR B · 지시서 §4-5 · 대표 확정 기준).
 *
 *   터쿼이즈 크라운 = 완주 100 · 크림슨 크라운 = 완주 1,000 ·
 *   앰버 크라운 = 완주 3,000 + 다른 팬이 1,000번 넘게 완주한 내 대회 20개(유저 대회는 MVP 1.5 — 지금 값 0) ·
 *   네이비 크라운 = 한정, 계정에 badges.navy 가 있을 때만.
 * 순서(낮은 → 높은) 터쿼이즈 → 크림슨 → 앰버 → 네이비. 배지는 내려가지 않는다 — 서버(onRunCompleted)가 문턱을
 * 처음 넘은 시각(badges.{id}.earnedAt)을 남기고, 여기서는 그 기록이 있으면 숫자와 상관없이 받은 것으로 본다.
 * 문턱 숫자는 functions/src/core/runCountCore.ts 와 같아야 한다(맞대기 시험).
 */

export type BadgeId = "turquoise" | "crimson" | "amber" | "navy";
export const BADGE_ORDER: readonly BadgeId[] = ["turquoise", "crimson", "amber", "navy"];
export const BADGE_THRESHOLDS = { turquoise: 100, crimson: 1000, amber: 3000 } as const;
export const AMBER_OWN_TOURNAMENTS = 20;

export interface BadgeState {
  completedRuns: number;
  /** 다른 팬이 1,000번 넘게 완주한 내 대회 수 — 유저 대회가 열리기 전(MVP 1.5)에는 늘 0. */
  ownedTournaments: number;
  badges?: Partial<Record<BadgeId, unknown>> | null;
}

const has = (s: BadgeState, id: BadgeId) => s.badges?.[id] != null && s.badges?.[id] !== false;

export function earnedBadges(s: BadgeState): BadgeId[] {
  const out: BadgeId[] = [];
  const n = s.completedRuns;
  if (n >= BADGE_THRESHOLDS.turquoise || has(s, "turquoise")) out.push("turquoise");
  if (n >= BADGE_THRESHOLDS.crimson || has(s, "crimson")) out.push("crimson");
  if ((n >= BADGE_THRESHOLDS.amber && s.ownedTournaments >= AMBER_OWN_TOURNAMENTS) || has(s, "amber")) out.push("amber");
  if (has(s, "navy")) out.push("navy");
  return out;
}

export function highestBadge(earned: readonly BadgeId[]): BadgeId | null {
  for (let i = BADGE_ORDER.length - 1; i >= 0; i--) if (earned.includes(BADGE_ORDER[i])) return BADGE_ORDER[i];
  return null;
}

/** 다음 배지(네이비 제외 — 한정이라 안내하지 않는다). 앰버까지 받았으면 null. */
export function nextBadge(
  s: BadgeState,
): { badge: Exclude<BadgeId, "navy">; remaining: number; target: number; amberExtra: boolean } | null {
  const earned = earnedBadges(s);
  for (const id of ["turquoise", "crimson", "amber"] as const) {
    if (earned.includes(id)) continue;
    const target = BADGE_THRESHOLDS[id];
    return { badge: id, remaining: Math.max(0, target - s.completedRuns), target, amberExtra: id === "amber" };
  }
  return null;
}

export function unseenBadges(earned: readonly BadgeId[], seen: readonly string[] | undefined): BadgeId[] {
  return earned.filter((b) => !(seen ?? []).includes(b));
}

/** "기록이 보이지 않나요?" — 0번 완주 · 배지 없음일 때만(대표 2026-11-30). */
export function showZeroHint(s: BadgeState): boolean {
  return s.completedRuns === 0 && earnedBadges(s).length === 0;
}
