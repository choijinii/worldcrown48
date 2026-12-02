/**
 * LOCKER-1 PR B — 완주 수 세기 핵심(설계 문서 · 대표 결정 2026-12-01).
 *   roundProgress 가 complete false → true 로 바뀌는 순간 한 번 센다 · 익명 계정 판은 세지 않는다 ·
 *   로그인 뒤 옮겨진 게스트 판(linkSessionVote 의 두 단계 쓰기)은 센다 · 문턱을 넘는 판에서 earnedAt 을 찍는다.
 */
import { describe, expect, it } from "vitest";
import { BADGE_THRESHOLDS, badgeStampsFor, isAnonymousAccount, shouldCountCompletion } from "../core/runCountCore";

const run = (extra: Record<string, unknown> = {}) => ({ userId: "g1", tournamentId: "t1", runIndex: 1, complete: false, ...extra });

describe("shouldCountCompletion", () => {
  it("false → true 가 될 때 한 번", () => {
    expect(shouldCountCompletion(run(), run({ complete: true, championId: "c1" }))).toBe(true);
  });
  it("이미 완주였던 판의 다시 온 사건 · 아직 미완주 · 지워진 문서는 안 센다", () => {
    expect(shouldCountCompletion(run({ complete: true }), run({ complete: true }))).toBe(false);
    expect(shouldCountCompletion(run(), run())).toBe(false);
    expect(shouldCountCompletion(run(), undefined)).toBe(false);
    expect(shouldCountCompletion(run(), run({ complete: true, userId: "" }))).toBe(false);
  });
  it("옮긴 판이 완주 수에 더해진다 — linkSessionVote 가 구글 uid 로 complete:false 로 만든 뒤 true 로 바꾸는 두 단계 쓰기", () => {
    // 1단계: set({...guestData, userId: googleUid, complete: false}) — 새 문서(만들기 사건)라 이 트리거는 안 돈다.
    const created = run({ userId: "google-uid", isGuestCopy: undefined, complete: false });
    // 2단계: merge({complete: true, championId}) — 바뀜 사건 before=false · after=true → 센다.
    expect(shouldCountCompletion(created, { ...created, complete: true, championId: "c9" })).toBe(true);
  });
});

describe("isAnonymousAccount — 옮겨지지 않은 게스트 판(익명 계정)은 세지 않는다", () => {
  it("로그인 수단이 없는 계정 = 익명", () => {
    expect(isAnonymousAccount({ providerData: [] })).toBe(true);
    expect(isAnonymousAccount({ providerData: [{ providerId: "google.com" }] })).toBe(false);
    expect(isAnonymousAccount(null)).toBe(true);
  });
});

describe("badgeStampsFor — 문턱을 넘는 판에서만", () => {
  it("99 → 100 터쿼이즈 · 999 → 1,000 크림슨 · 그 밖에는 없음", () => {
    expect(BADGE_THRESHOLDS).toEqual({ turquoise: 100, crimson: 1000, amber: 3000 });
    expect(badgeStampsFor(99, 100)).toEqual(["turquoise"]);
    expect(badgeStampsFor(100, 101)).toEqual([]);
    expect(badgeStampsFor(999, 1000)).toEqual(["crimson"]);
    expect(badgeStampsFor(0, 1)).toEqual([]);
  });
  it("채우기처럼 한 번에 크게 오르면 지나간 문턱 모두", () => {
    expect(badgeStampsFor(0, 1500)).toEqual(["turquoise", "crimson"]);
  });
  it("앰버는 숫자만으로 찍지 않는다(내 대회 조건이 함께 — 유저 대회 전)", () => {
    expect(badgeStampsFor(2999, 3000)).toEqual([]);
  });
});
