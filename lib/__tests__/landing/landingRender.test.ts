/**
 * LANDING-PERF-1 §11 통합 — 랜딩 1번 · 2번 장면을 서버 렌더로 그려 본다(진짜 5개 · 추가 지시 2).
 *   · 1번: 서버가 그린 첫 화면에서 1번 매치만 움직이는 상태(data-state="on")이고, 나머지는 쉬는 상태("off") —
 *     쉬는 매치는 애니메이션이 돌지 않고 [참가하기]도 눌리지 않는다(CSS: 장면은 display:none · 글 묶음은 visibility:hidden).
 *   · 번호 · 작은 그림 줄이 5개에서도 맞다.
 *   · 2번: 스크린 수 = 매치 수 × 2.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RisingMatch } from "@/components/landing/RisingMatch";
import { CinemaScreens } from "@/components/landing/CinemaScreens";
import { existsSync } from "node:fs";
import path from "node:path";
import { LANDING_MATCHES } from "@/lib/landing/matches";

const ROOT = path.resolve(__dirname, "../../..");
const target = { variant: 1 as const, pickMode: "arena" as const, anchor: null };

/** data-testid 가 붙은 요소의 여는 태그 하나. */
function tag(html: string, testId: string): string {
  const m = new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`).exec(html);
  if (!m) throw new Error(`없음: ${testId}`);
  return m[0];
}

describe.each([["5개", LANDING_MATCHES]])("1번 떠오르는 매치 — %s", (_, matches) => {
  const html = renderToStaticMarkup(createElement(RisingMatch, { ...target, matches }));
  const n = matches.length;

  it("첫 화면에서 1번 매치만 on — 나머지는 off(자바스크립트 없이도 1번이 떠오른다)", () => {
    expect(tag(html, "landing-match-1")).toContain('data-state="on"');
    expect(tag(html, "landing-info-1")).toContain('data-state="on"');
    for (let k = 2; k <= n; k++) {
      expect(tag(html, `landing-match-${k}`)).toContain('data-state="off"');
      expect(tag(html, `landing-info-${k}`)).toContain('data-state="off"');
    }
  });

  it("첫 화면에는 미리 그리는(next) 매치가 없다 · 1번만 미리 그리기 신호(6.2초)를 갖는다 · 쉬는 [참가하기]는 키보드로 가지 않는다", () => {
    expect(html).not.toContain('data-state="next"');
    expect(html.match(/data-cue=""/g)?.length).toBe(1);
    expect(tag(html, "landing-pick-1")).not.toContain("tabindex");
    for (let k = 2; k <= n; k++) expect(tag(html, `landing-pick-${k}`)).toContain('tabindex="-1"');
  });

  it("쉬는 매치의 [참가하기]는 off 묶음 안에 있다", () => {
    for (let k = 2; k <= n; k++) {
      const start = html.indexOf(tag(html, `landing-info-${k}`));
      const pick = html.indexOf(`data-testid="landing-pick-${k}"`);
      const next = k < n ? html.indexOf(tag(html, `landing-info-${k + 1}`)) : html.length;
      expect(pick).toBeGreaterThan(start);
      expect(pick).toBeLessThan(next);
    }
  });

  it(`번호는 01 / 0${n} · 작은 그림 ${n}장 · 오른쪽 끝 1312`, () => {
    expect(html).toContain(`01 / 0${n}`);
    const first = html.slice(html.indexOf(tag(html, "landing-thumbs-1")), html.indexOf(tag(html, "landing-info-2")));
    const xs = Array.from(first.matchAll(/--x:(\d+)px/g)).map((m) => Number(m[1]));
    expect(xs).toHaveLength(n);
    expect(xs[n - 1] + 150).toBe(1312);
  });

  it("빛은 두 장 — 지금 매치 빛 하나만 켜져 있다", () => {
    const glows = Array.from(html.matchAll(/data-testid="landing-glow-(\d)"[^>]*data-glow-seq="(-?\d+)"/g));
    expect(glows.map((g) => g[2])).toEqual(["0", "-1"]);
  });
});

describe.each([["5개", LANDING_MATCHES, 10]])("2번 영화관 스크린 — %s", (_, matches, screens) => {
  const html = renderToStaticMarkup(createElement(CinemaScreens, { ...target, variant: 2 as const, matches }));
  it(`스크린 ${screens}장 · 매치마다 두 번`, () => {
    const orders = Array.from(html.matchAll(/data-testid="landing-screen-\d+"[^>]*data-order="(\d)"/g)).map((m) => Number(m[1]));
    expect(orders).toHaveLength(screens);
    for (const m of matches) expect(orders.filter((o) => o === m.order)).toHaveLength(2);
  });
});

describe("그림 주소 — 5벌이 모두 불린다(없는 파일 = 404 없음)", () => {
  const target1 = { variant: 1 as const, pickMode: "arena" as const, anchor: null };
  const html =
    renderToStaticMarkup(createElement(RisingMatch, { ...target1, matches: LANDING_MATCHES })) +
    renderToStaticMarkup(createElement(CinemaScreens, { ...target1, variant: 2 as const, matches: LANDING_MATCHES }));
  const srcs = new Set(Array.from(html.matchAll(/\/landing\/m\d\/[A-Za-z]+\.(?:webp|jpg)/g)).map((m) => m[0]));

  it("1번 · 2번 장면이 쓰는 그림은 m1~m5 다섯 폴더 · 파일이 모두 public/ 에 있다", () => {
    expect(new Set(Array.from(srcs, (s) => s.split("/")[2]))).toEqual(new Set(["m1", "m2", "m3", "m4", "m5"]));
    srcs.forEach((s) => expect(existsSync(path.join(ROOT, "public", s)), s).toBe(true));
  });

  it("첫 장면(1번 매치)은 베스티 커버 그림(m5)이고 [참가하기]는 그 대회 무대로 간다", () => {
    const first = html.slice(html.indexOf('data-testid="landing-match-1"'), html.indexOf('data-testid="landing-match-2"'));
    expect(first).toContain("/landing/m5/fA.webp");
    expect(first).toContain("/landing/m5/bB.jpg");
    expect(tag(html, "landing-pick-1")).toContain('href="/arena/tuINHUkLVJOrQQCTXzmW"');
  });
});
