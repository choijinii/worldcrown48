/**
 * LOCKER-1 PR B — 배지 계산(지시서 §4-5 · 대표 확정 기준). 경계값 전부.
 *   터쿼이즈 100 · 크림슨 1,000 · 앰버 3,000 + 다른 팬이 1,000번 넘게 완주한 내 대회 20개 · 네이비 = badges.navy
 *   순서 터쿼이즈 → 크림슨 → 앰버 → 네이비 · 내려가지 않는다(earnedAt 이 남으면 그대로)
 */
import { describe, expect, it } from "vitest";
import {
  AMBER_OWN_TOURNAMENTS,
  BADGE_ORDER,
  BADGE_THRESHOLDS,
  earnedBadges,
  highestBadge,
  nextBadge,
  showZeroHint,
  unseenBadges,
} from "@/lib/locker/badges";

const st = (completedRuns: number, extra: Record<string, unknown> = {}) => ({ completedRuns, ownedTournaments: 0, badges: {}, ...extra });

describe("문턱 맞대기 — 서버(onRunCompleted)와 화면이 같은 숫자", () => {
  it("functions/src/core/runCountCore.ts 의 BADGE_THRESHOLDS 와 같다", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../../../functions/src/core/runCountCore.ts", import.meta.url), "utf8");
    expect(src).toContain("BADGE_THRESHOLDS = { turquoise: 100, crimson: 1000, amber: 3000 }");
  });
});

describe("문턱 · 순서", () => {
  it("대표 확정 값", () => {
    expect(BADGE_THRESHOLDS).toEqual({ turquoise: 100, crimson: 1000, amber: 3000 });
    expect(AMBER_OWN_TOURNAMENTS).toBe(20);
    expect(BADGE_ORDER).toEqual(["turquoise", "crimson", "amber", "navy"]);
  });
});

describe("earnedBadges — 경계값", () => {
  it("99 → 없음 · 100 → 터쿼이즈 · 999 → 터쿼이즈 · 1,000 → 터쿼이즈 + 크림슨", () => {
    expect(earnedBadges(st(0))).toEqual([]);
    expect(earnedBadges(st(99))).toEqual([]);
    expect(earnedBadges(st(100))).toEqual(["turquoise"]);
    expect(earnedBadges(st(999))).toEqual(["turquoise"]);
    expect(earnedBadges(st(1000))).toEqual(["turquoise", "crimson"]);
  });
  it("앰버 = 3,000 그리고 내 대회 20개 — 하나만 맞으면 없음", () => {
    expect(earnedBadges(st(3000))).toEqual(["turquoise", "crimson"]);
    expect(earnedBadges(st(2999, { ownedTournaments: 20 }))).toEqual(["turquoise", "crimson"]);
    expect(earnedBadges(st(3000, { ownedTournaments: 19 }))).toEqual(["turquoise", "crimson"]);
    expect(earnedBadges(st(3000, { ownedTournaments: 20 }))).toEqual(["turquoise", "crimson", "amber"]);
  });
  it("네이비 = badges.navy 가 있을 때만 — 완주 수와 상관없이", () => {
    expect(earnedBadges(st(0, { badges: { navy: { grantedAt: 1 } } }))).toEqual(["navy"]);
    expect(earnedBadges(st(150, { badges: { navy: true } }))).toEqual(["turquoise", "navy"]);
  });
  it("내려가지 않는다 — 서버가 남긴 earnedAt 이 있으면 숫자가 모자라도 받은 것", () => {
    expect(earnedBadges(st(50, { badges: { turquoise: { earnedAt: 1 } } }))).toEqual(["turquoise"]);
  });
});

describe("highestBadge — 이름 옆에는 가장 높은 것 하나", () => {
  it("순서대로 가장 높은 것 · 없으면 null", () => {
    expect(highestBadge([])).toBeNull();
    expect(highestBadge(["turquoise", "crimson"])).toBe("crimson");
    expect(highestBadge(["turquoise", "navy"])).toBe("navy");
  });
});

describe("nextBadge — 다음 배지 · 남은 수", () => {
  it("0 → 터쿼이즈 100 남음 · 127 → 크림슨 873 남음 · 1,000 → 앰버 2,000 남음(조건 줄 있음)", () => {
    expect(nextBadge(st(0))).toEqual({ badge: "turquoise", remaining: 100, target: 100, amberExtra: false });
    expect(nextBadge(st(127))).toEqual({ badge: "crimson", remaining: 873, target: 1000, amberExtra: false });
    expect(nextBadge(st(1000))).toEqual({ badge: "amber", remaining: 2000, target: 3000, amberExtra: true });
  });
  it("3,000 넘고 내 대회 조건만 남으면 남은 수 0 · 조건 줄", () => {
    expect(nextBadge(st(3200))).toEqual({ badge: "amber", remaining: 0, target: 3000, amberExtra: true });
  });
  it("네이비는 한정이라 다음 배지로 안내하지 않는다 · 앰버까지 받으면 null", () => {
    expect(nextBadge(st(3000, { ownedTournaments: 20 }))).toBeNull();
    expect(nextBadge(st(0, { badges: { navy: true } }))?.badge).toBe("turquoise");
  });
});

describe("축하 한 번 · 0번 안내", () => {
  it("받았지만 아직 본 적 없는 배지만", () => {
    expect(unseenBadges(["turquoise", "crimson"], ["turquoise"])).toEqual(["crimson"]);
    expect(unseenBadges(["turquoise"], ["turquoise"])).toEqual([]);
    expect(unseenBadges([], undefined)).toEqual([]);
  });
  it("'기록이 보이지 않나요?' = 0번 완주 · 배지 없음일 때만", () => {
    expect(showZeroHint(st(0))).toBe(true);
    expect(showZeroHint(st(1))).toBe(false);
    expect(showZeroHint(st(0, { badges: { navy: true } }))).toBe(false);
  });
});
