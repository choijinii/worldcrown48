/**
 * BETA-DATE-1 통합 — 2차 베타 신청 박스를 세 언어로 그리면 새 마감(12/30 · 원장 D-169)이 보이고 옛 날짜는 없다.
 * 열림 여부는 실제 판단(isBeta2Open)으로 정한다 — 옛 마감 다음 날(12/21)에도 박스가 있어야 한다.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SignupBoxes } from "@/components/landing/SignupBoxes";
import { I18nProvider } from "@/lib/i18n";
import { isBeta2Open } from "@/lib/landing/phase";

const kst = (s: string) => Date.parse(`${s}+09:00`);

function render(lang: "ko" | "en" | "es", nowMs: number, phase: "pre" | "post" = "post"): string {
  return renderToStaticMarkup(
    createElement(I18nProvider, {
      initialLang: lang,
      children: createElement(SignupBoxes, { phase, beta2Open: isBeta2Open({}, nowMs), variant: 1, afterApply: "sign-in" }),
    }),
  );
}

describe("2차 베타 신청 박스의 마감 — 옛 마감 다음 날(12/21)", () => {
  it.each([
    ["ko", "12월 30일(수)까지"],
    ["en", "Dec 30 (Wed)"],
    ["es", "30 dic (mié)"],
  ] as const)("%s → %s", (lang, deadline) => {
    const html = render(lang, kst("2026-12-21T00:00:00"));
    expect(html).toContain('data-testid="landing-box-beta"');
    expect(html).toContain(`>${deadline}<`);
    expect(html).not.toMatch(/12월 20일|Dec(ember)? 20\b|\b20 (de )?dic/i);
  });

  it("12/30 23:59:59 까지 있고 12/31 0시에는 없다", () => {
    expect(render("ko", kst("2026-12-30T23:59:59"))).toContain('data-testid="landing-box-beta"');
    expect(render("ko", kst("2026-12-31T00:00:00"))).not.toContain('data-testid="landing-box-beta"');
  });
});
