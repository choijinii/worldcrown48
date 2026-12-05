/**
 * LANDING-1 — 반달 교대(결정 A). 한국 날짜 1~15일 = 1번 "떠오르는 매치" · 16일~말일 = 2번 "영화관 스크린".
 */
import { describe, expect, it } from "vitest";
import { LANDING_READY_VARIANTS, kstDayOfMonth, landingVariant } from "@/lib/landing/variant";

const at = (iso: string) => Date.parse(iso);
const BOTH = [1, 2] as const;

describe("kstDayOfMonth — 한국 시각의 날짜", () => {
  it.each([
    ["2026-12-15T14:59:59Z", 15], // KST 15일 23:59:59
    ["2026-12-15T15:00:00Z", 16], // KST 16일 0시 — UTC 는 아직 15일
    ["2026-12-31T14:59:59Z", 31],
    ["2026-12-31T15:00:00Z", 1], // KST 새해 1일
    ["2027-02-28T15:00:00Z", 1], // 2월 말일 → 3월 1일
    ["2026-12-01T00:00:00+09:00", 1],
  ])("%s → %i일", (iso, day) => {
    expect(kstDayOfMonth(at(iso))).toBe(day);
  });
});

describe("landingVariant", () => {
  it("1~15일은 1번", () => {
    expect(landingVariant({ nowMs: at("2026-12-01T00:00:00+09:00"), query: undefined, ready: BOTH })).toBe(1);
    expect(landingVariant({ nowMs: at("2026-12-15T23:59:59+09:00"), query: undefined, ready: BOTH })).toBe(1);
  });

  it("16일~말일은 2번", () => {
    expect(landingVariant({ nowMs: at("2026-12-16T00:00:00+09:00"), query: undefined, ready: BOTH })).toBe(2);
    expect(landingVariant({ nowMs: at("2026-12-31T23:59:59+09:00"), query: undefined, ready: BOTH })).toBe(2);
    expect(landingVariant({ nowMs: at("2027-02-28T12:00:00+09:00"), query: undefined, ready: BOTH })).toBe(2);
  });

  it("?landing=1 · ?landing=2 는 날짜와 상관없이 그 시안", () => {
    expect(landingVariant({ nowMs: at("2026-12-20T12:00:00+09:00"), query: "1", ready: BOTH })).toBe(1);
    expect(landingVariant({ nowMs: at("2026-12-05T12:00:00+09:00"), query: "2", ready: BOTH })).toBe(2);
  });

  it.each(["abc", "", "3", "0", " 2"])("못 읽는 쿼리 %j 는 날짜를 따른다", (query) => {
    expect(landingVariant({ nowMs: at("2026-12-05T12:00:00+09:00"), query, ready: BOTH })).toBe(1);
    expect(landingVariant({ nowMs: at("2026-12-20T12:00:00+09:00"), query, ready: BOTH })).toBe(2);
  });

  it("준비되지 않은 시안은 1번으로 돌린다 (PR A — 2번은 PR B 에서)", () => {
    expect(landingVariant({ nowMs: at("2026-12-20T12:00:00+09:00"), query: undefined, ready: [1] })).toBe(1);
    expect(landingVariant({ nowMs: at("2026-12-05T12:00:00+09:00"), query: "2", ready: [1] })).toBe(1);
  });

  it("ready 를 안 주면 LANDING_READY_VARIANTS 를 쓴다", () => {
    const got = landingVariant({ nowMs: at("2026-12-20T12:00:00+09:00"), query: undefined });
    expect(got).toBe(LANDING_READY_VARIANTS.includes(2) ? 2 : 1);
  });
});
