/**
 * runCountCore — 라커룸 완주 수 세기 핵심 (LOCKER-1 PR B · 대표 결정 2026-12-01).
 *
 *   roundProgress/{판 id} 가 complete false → true 로 바뀌는 순간 그 계정의 completedRuns 를 +1(onRunCompleted).
 *   익명 계정(로그인 수단 없음)의 판은 세지 않는다 — 옮겨지지 않은 게스트 판.
 *   로그인 뒤 linkSessionVote 가 구글 uid 로 다시 완주시킨 판(옮긴 판)은 센다 — 따로 표시를 달아 빼지 않는다.
 *   문턱(100 · 1,000)을 처음 넘는 판에서 badges.{id}.earnedAt 을 찍는다 — 배지는 내려가지 않는다.
 * 문턱 숫자는 lib/locker/badges.ts 와 같아야 한다(맞대기 시험).
 */

export const BADGE_THRESHOLDS = { turquoise: 100, crimson: 1000, amber: 3000 } as const;

export interface RoundProgressLike {
  userId?: string | null;
  tournamentId?: string | null;
  complete?: boolean;
}

export function shouldCountCompletion(before: RoundProgressLike | undefined, after: RoundProgressLike | undefined): boolean {
  if (!after) return false;
  if (before?.complete === true) return false;
  if (after.complete !== true) return false;
  return Boolean(after.userId && after.tournamentId);
}

export function isAnonymousAccount(user: { providerData?: readonly unknown[] } | null | undefined): boolean {
  return !user || !user.providerData || user.providerData.length === 0;
}

/** prev → next 로 오를 때 새로 넘은 문턱(앰버는 숫자만으로 찍지 않는다 — 내 대회 조건이 함께). */
export function badgeStampsFor(prev: number, next: number): ("turquoise" | "crimson")[] {
  const out: ("turquoise" | "crimson")[] = [];
  for (const id of ["turquoise", "crimson"] as const) {
    const t = BADGE_THRESHOLDS[id];
    if (prev < t && next >= t) out.push(id);
  }
  return out;
}
