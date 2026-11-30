/**
 * LOCKER-1 PR A — 계정 설정의 쿠키 4줄(시안 2g · 부록 B).
 * 잡으려는 사고: 아직 동의를 저장하지 않은 팬에게 창의 처음 값(켜짐)을 "지금 값"처럼 보였다.
 * 저장한 적이 없으면 필수 말고는 모두 꺼짐 — 실제로 켜진 것이 없다.
 */
import { describe, expect, it } from "vitest";
import { cookieSummary } from "@/lib/locker/cookieSummary";

const allOn = { essential: true as const, functional: true, analytics: true, marketing: true };

describe("cookieSummary", () => {
  it("저장한 적이 없으면 필수만 항상 켜짐 · 나머지 꺼짐", () => {
    expect(cookieSummary(allOn, null)).toEqual({ essential: "alwaysOn", functional: "off", analytics: "off", marketing: "off" });
  });
  it("저장했으면 저장한 값 그대로", () => {
    const saved = new Date("2026-11-30T00:00:00Z");
    expect(cookieSummary({ ...allOn, marketing: false }, saved)).toEqual({
      essential: "alwaysOn",
      functional: "on",
      analytics: "on",
      marketing: "off",
    });
  });
});
