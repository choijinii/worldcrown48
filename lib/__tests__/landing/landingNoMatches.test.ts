/**
 * 대표 매치가 0개일 때(대표 2026-12-27) — 매치 장면(1번 떠오르는 매치 · 2번 영화관 스크린)을 빼고
 * 신청 상자부터 보여 준다. 새 문구는 없다. 매치가 있으면 지금처럼 장면 → 신청 상자 순서.
 */
import { describe, expect, it, vi } from "vitest";

// 머리(LandingHeader)의 언어 단추가 앱 길잡이를 쓴다 — 서버 렌더 시험에는 없으므로 빈 것을 준다.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LandingView } from "@/components/landing/LandingView";
import { LANDING_MATCHES } from "@/lib/landing/matches";

const base = {
  phase: "post" as const,
  beta2Open: true,
  pickMode: "arena" as const,
  anchor: "beta" as const,
  afterApply: "beta-page" as const,
  navHidden: false,
};

function render(variant: 1 | 2, matches: typeof LANDING_MATCHES | []) {
  return renderToStaticMarkup(createElement(LandingView, { ...base, variant, matches }));
}

describe.each([1, 2] as const)("랜딩 %s번", (variant) => {
  it("대표 매치 0개 → 장면이 없고 신청 상자가 맨 앞", () => {
    const html = render(variant, []);
    expect(html).not.toContain('data-testid="landing-rising"');
    expect(html).not.toContain('data-testid="landing-cinema"');
    expect(html).not.toContain('data-testid="landing-scene"');
    const main = html.indexOf('data-testid="landing"');
    const box = html.indexOf('data-testid="landing-box-beta"');
    expect(box).toBeGreaterThan(main);
    // 신청 상자 앞에 다른 덩어리(장면)가 없다 — main 바로 안 첫 덩어리가 신청 상자 묶음
    expect(html.slice(main, box)).not.toContain("landing-match-");
  });

  it("대표 매치 5개 → 지금처럼 장면이 신청 상자보다 앞", () => {
    const html = render(variant, LANDING_MATCHES);
    const scene = html.indexOf('data-testid="landing-scene"');
    expect(scene).toBeGreaterThan(-1);
    expect(scene).toBeLessThan(html.indexOf('data-testid="landing-box-beta"'));
  });
});

it("대표 매치 0개 + 메뉴바 숨김(/launch 커튼) → 머리는 그대로 남는다", () => {
  const html = renderToStaticMarkup(createElement(LandingView, { ...base, variant: 1, matches: [], navHidden: true }));
  expect(html).toContain('data-testid="landing-header"');
  expect(html.indexOf('data-testid="landing-header"')).toBeLessThan(html.indexOf('data-testid="landing-box-beta"'));
});
