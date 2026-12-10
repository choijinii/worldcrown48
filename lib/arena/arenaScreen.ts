/**
 * arenaScreen — which screen /arena/[tournamentId] should render.
 *
 * Pure decision extracted from the page so it can be unit-tested. It replaces
 * an inline guard that conflated three different states:
 *
 *   if (loading && !tournament)                    → "불러오는 중…"
 *   if (error === "not-found" || (!loading && !tournament)) → "찾을 수 없어요"
 *
 * The store starts at `loading:false, tournament:null` and the page's load
 * effect is gated on `if (uid)`, so on the FIRST paint — and for as long as
 * auth takes to resolve — the second branch was true and every Voter was told
 * the Tournament does not exist. Measured on production 2026-08-05:
 * `not-found@282ms → loading@590ms → MATCH@996ms` (verdict §10.1).
 *
 * It also rendered a genuine load failure as "not found", which is a different
 * claim and offers the Voter no way forward.
 */

export type ArenaScreen = "loading" | "not-found" | "load-failed" | "ready";

export interface ArenaScreenInput {
  /** authStore.loading — true until the first onAuthStateChanged tick. */
  authLoading: boolean;
  /** The resolved uid, or null/undefined when there is no signed-in user. */
  uid: string | null | undefined;
  /** voteStore.loading — a load is in flight. */
  loading: boolean;
  /** voteStore.tournament !== null. */
  hasTournament: boolean;
  /** voteStore.error — "not-found" | "load-failed" | null. */
  error: string | null;
}

export function arenaScreenState(input: ArenaScreenInput): ArenaScreen {
  // Auth first: without a resolved uid the load effect cannot even start, so
  // "we don't know yet" must read as loading, never as not-found.
  if (input.authLoading) return "loading";

  // A concrete answer from the server outranks anything else, including a
  // tournament left over from a previous load.
  if (input.error === "not-found") return "not-found";
  if (input.error) return "load-failed";

  // Auth settled with no user at all: the load can never run. Say so instead of
  // spinning forever — the surface offers a retry.
  if (!input.uid) return "load-failed";

  // Already have data — keep showing it through any background refetch.
  if (input.hasTournament) return "ready";

  // Effect not run yet, or in flight. Both are "loading".
  return "loading";
}

/**
 * RUN-FIX-3 (2026-12-11) — 이 판의 대진(씨앗)이 아직 도착하지 않았는가.
 *
 * [다시 참여]는 선택 기록을 비우고 씨앗을 0으로 되돌린 뒤(`voteStore.startNextRun`) 새 판의 씨앗을 받아 온다.
 * 받아 오는 동안(실서비스에서 수백 ms) 무대를 그리면 씨앗 0의 임시 대진이 보였다가 진짜 대진으로 바뀐다. 그때 고르면
 * 확정 연출(520ms) 안에 대진이 바뀌는 경우 누른 것이 조용히 버려지고, 그 뒤에 바뀌는 경우 사라질 대진의 엔트리로
 * 저장된다(미리보기 CI 실측 2026-12-09: 2판째 48강 선택이 24개가 아니라 23개). 도착할 때까지 무대를 그리지 않는다.
 * 씨앗 0은 "아직 없음"을 뜻하는 값이라 `randomSeed` 는 0을 만들지 않는다.
 */
export function isBracketPending(seed: number): boolean {
  return seed === 0;
}
