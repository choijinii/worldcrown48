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

/** LANDING-DEADLINE-1 — 마감 · 비공개 대회가 빠져 1~4개만 남아도 깨지지 않는다(남는 조합은 어느 것이든 · 순서는 그대로). */
const pickOrders = (...orders: number[]) => LANDING_MATCHES.filter((m) => orders.includes(m.order));
const COUNTS: [string, readonly (typeof LANDING_MATCHES)[number][]][] = [
  ["5개", LANDING_MATCHES],
  ["4개(2번 빠짐)", pickOrders(1, 3, 4, 5)],
  ["3개(1 · 3 · 5번)", pickOrders(1, 3, 5)],
  ["2개(3 · 5번)", pickOrders(3, 5)],
  ["1개(4번만)", pickOrders(4)],
];

describe.each(COUNTS)("1번 떠오르는 매치 — %s", (_, matches) => {
  const html = renderToStaticMarkup(createElement(RisingMatch, { ...target, matches }));
  const n = matches.length;
  const ord = matches.map((m) => m.order);
  const rest = ord.slice(1);

  it("첫 화면에서 첫 매치만 on — 나머지는 off(자바스크립트 없이도 첫 매치가 떠오른다)", () => {
    expect(tag(html, `landing-match-${ord[0]}`)).toContain('data-state="on"');
    expect(tag(html, `landing-info-${ord[0]}`)).toContain('data-state="on"');
    for (const k of rest) {
      expect(tag(html, `landing-match-${k}`)).toContain('data-state="off"');
      expect(tag(html, `landing-info-${k}`)).toContain('data-state="off"');
    }
  });

  it("빠진 매치는 그리지 않는다", () => {
    for (const m of LANDING_MATCHES) {
      if (ord.includes(m.order)) continue;
      expect(html).not.toContain(`data-testid="landing-match-${m.order}"`);
      expect(html).not.toContain(m.tournamentId);
    }
  });

  it("첫 화면에는 미리 그리는(next) 매치가 없다 · 첫 매치만 미리 그리기 신호(6.2초)를 갖는다 · 쉬는 [참가하기]는 키보드로 가지 않는다", () => {
    expect(html).not.toContain('data-state="next"');
    expect(html.match(/data-cue=""/g)?.length).toBe(1);
    expect(tag(html, `landing-pick-${ord[0]}`)).not.toContain("tabindex");
    for (const k of rest) expect(tag(html, `landing-pick-${k}`)).toContain('tabindex="-1"');
  });

  it("쉬는 매치의 [참가하기]는 off 묶음 안에 있다", () => {
    rest.forEach((k, j) => {
      const start = html.indexOf(tag(html, `landing-info-${k}`));
      const pick = html.indexOf(`data-testid="landing-pick-${k}"`);
      const next = j + 1 < rest.length ? html.indexOf(tag(html, `landing-info-${rest[j + 1]}`)) : html.length;
      expect(pick).toBeGreaterThan(start);
      expect(pick).toBeLessThan(next);
    });
  });

  it(`번호는 남은 자리 순서(01 / 0${n} … 0${n} / 0${n}) · 작은 그림 ${n}장 번호도 01~0${n} · 오른쪽 끝 1312`, () => {
    matches.forEach((m, i) => {
      expect(tag(html, `landing-title-${m.order}`)).toBeTruthy();
      const cap = html.slice(html.indexOf(tag(html, `landing-title-${m.order}`)));
      expect(cap).toMatch(new RegExp(`^<p[^>]*><span[^>]*>0${i + 1} / 0${n}</span>`));
    });
    const firstInfo = html.indexOf(tag(html, `landing-thumbs-${ord[0]}`));
    const end = n > 1 ? html.indexOf(tag(html, `landing-info-${ord[1]}`)) : html.length;
    const first = html.slice(firstInfo, end);
    const xs = Array.from(first.matchAll(/--x:(\d+)px/g)).map((m) => Number(m[1]));
    expect(xs).toHaveLength(n);
    expect(xs[n - 1] + 150).toBe(1312);
    const thumbNos = Array.from(first.matchAll(/>(\d\d)<\/span><\/span>/g)).map((m) => m[1]);
    expect(thumbNos).toEqual(matches.map((_, i) => `0${i + 1}`));
  });

  it("빛은 두 장 — 지금 매치 빛 하나만 켜져 있다", () => {
    const glows = Array.from(html.matchAll(/data-testid="landing-glow-(\d)"[^>]*data-glow-seq="(-?\d+)"/g));
    expect(glows.map((g) => g[2])).toEqual(["0", "-1"]);
  });
});

describe.each(COUNTS.map(([name, list]) => [name, list, list.length * 2] as const))("2번 영화관 스크린 — %s", (_, matches, screens) => {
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

  it("1번 · 2번 장면이 쓰는 그림은 m2 · m4 · m5 · m6 · m7 다섯 폴더 · 파일이 모두 public/ 에 있다", () => {
    expect(new Set(Array.from(srcs, (s) => s.split("/")[2]))).toEqual(new Set(["m2", "m4", "m5", "m6", "m7"]));
    srcs.forEach((s) => expect(existsSync(path.join(ROOT, "public", s)), s).toBe(true));
  });

  it("첫 장면(1번 매치)은 '체포하겠어' 커버 그림(m7)이고 [참가하기]는 그 대회 무대로 간다", () => {
    const first = html.slice(html.indexOf('data-testid="landing-match-1"'), html.indexOf('data-testid="landing-match-2"'));
    expect(first).toContain("/landing/m7/fA.webp");
    expect(first).toContain("/landing/m7/bB.jpg");
    expect(tag(html, "landing-pick-1")).toContain('href="/arena/TKxEtZwkEEkGGOAxXgzs"');
  });
});
