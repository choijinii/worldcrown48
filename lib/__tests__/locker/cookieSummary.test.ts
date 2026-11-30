/**
 * LOCKER-1 PR A — 계정 설정의 쿠키 4줄(시안 2g · 부록 B).
 * 잡으려는 사고: 아직 동의를 저장하지 않은 팬에게 창의 처음 값(켜짐)을 "지금 값"처럼 보였다.
 * 저장한 적이 없으면 필수 말고는 모두 꺼짐 — 실제로 켜진 것이 없다.
 */
import { describe, expect, it } from "vitest";
import { COOKIE_ROW_NAMES, cookieSummary } from "@/lib/locker/cookieSummary";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("쿠키 4줄 이름 — 실제 쿠키 창(ConsentModal)과 같게(대표 2026-11-30)", () => {
  it("마케팅 = 마케팅 · 광고 / Marketing / Marketing · Publicidad", () => {
    expect(COOKIE_ROW_NAMES.marketing).toEqual({ ko: "마케팅 · 광고", en: "Marketing", es: "Marketing · Publicidad" });
  });
  it("필수 · 기능 · 분석도 쿠키 창의 이름을 같은 방식으로", () => {
    expect(COOKIE_ROW_NAMES.essential).toEqual({ ko: "필수", en: "Essential", es: "Essential · Esenciales" });
    expect(COOKIE_ROW_NAMES.functional).toEqual({ ko: "기능", en: "Functional", es: "Functional · Funcionales" });
    expect(COOKIE_ROW_NAMES.analytics).toEqual({ ko: "분석", en: "Analytics", es: "Analytics · Análisis" });
  });
  it("쿠키 창의 이름 글자가 바뀌면 여기서 알아챈다(창의 한국어 · 스페인어 낱말을 그대로 품는다)", () => {
    const modal = readFileSync(path.resolve(__dirname, "../../../components/policy/ConsentModal.tsx"), "utf8");
    for (const [en, ko, es] of [["ESSENTIAL", "필수", "Esenciales"], ["FUNCTIONAL", "기능", "Funcionales"], ["ANALYTICS", "분석", "Análisis"], ["MARKETING", "광고", "Publicidad"]]) {
      expect(modal).toContain(`${en} · ${ko}`);
      expect(modal).toContain(`${en} · ${es}`);
    }
  });
});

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
