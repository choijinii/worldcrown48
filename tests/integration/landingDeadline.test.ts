/**
 * LANDING-DEADLINE-1 통합 — 대회 문서 상태(4개 마감 · 1개 진행) → 서버 거르기 → 두 시안 서버 렌더.
 * 2026-12-27 실제 상황(5개 중 4개가 12/26 마감)을 그대로 옮겼다: 목록이 5 → 1개로 줄고, 남은 매치의 [참가하기]는 매치 무대.
 */
import { describe, expect, it, vi } from "vitest";

// LandingView 머리(LandingHeader)의 언어 단추가 앱 길잡이를 쓴다 — 서버 렌더 시험에는 없으므로 빈 것을 준다.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RisingMatch } from "@/components/landing/RisingMatch";
import { CinemaScreens } from "@/components/landing/CinemaScreens";
import { LandingView } from "@/components/landing/LandingView";
import { LANDING_MATCHES } from "@/lib/landing/matches";
import { loadLandingMatches, type LandingDocState } from "@/lib/landing/liveMatches";

const NOW = Date.parse("2026-12-27T12:00:00+09:00");
const CLOSED_1226 = Date.parse("2026-12-26T23:59:00+09:00");
const LIVE_ORDER = 1;

const read = async (ids: string[]): Promise<Record<string, LandingDocState>> =>
  Object.fromEntries(
    ids.map((id) => {
      const m = LANDING_MATCHES.find((x) => x.tournamentId === id)!;
      const deadlineMs = m.order === LIVE_ORDER ? Date.parse("2027-01-31T23:59:00+09:00") : CLOSED_1226;
      return [id, { kind: "ok", doc: { id, status: "active", deadlineMs } } satisfies LandingDocState];
    }),
  );

describe("목록 5 → 1개", async () => {
  const matches = await loadLandingMatches(NOW, read, "production");
  const target = { pickMode: "arena" as const, anchor: null };
  const rising = renderToStaticMarkup(createElement(RisingMatch, { ...target, variant: 1, matches }));
  const cinema = renderToStaticMarkup(createElement(CinemaScreens, { ...target, variant: 2, matches }));
  const live = LANDING_MATCHES.find((m) => m.order === LIVE_ORDER)!;

  it("남는 매치는 마감 전 대회 하나", () => {
    expect(matches.map((m) => m.order)).toEqual([LIVE_ORDER]);
  });

  it("1번 시안 — 매치 하나 · 번호 01 / 01 · [참가하기] → 그 대회 매치 무대", () => {
    expect(rising.match(/data-testid="landing-match-\d"/g)).toHaveLength(1);
    expect(rising).toContain("01 / 01");
    expect(rising).toContain(`href="/arena/${live.tournamentId}"`);
    for (const m of LANDING_MATCHES) if (m.order !== LIVE_ORDER) expect(rising).not.toContain(m.tournamentId);
  });

  it("2번 시안 — 스크린 2장 모두 그 매치 · 마감 대회 주소 없음", () => {
    const orders = Array.from(cinema.matchAll(/data-testid="landing-screen-\d+"[^>]*data-order="(\d)"/g)).map((m) => m[1]);
    expect(orders).toEqual([String(LIVE_ORDER), String(LIVE_ORDER)]);
    for (const m of LANDING_MATCHES) if (m.order !== LIVE_ORDER) expect(cinema).not.toContain(m.tournamentId);
  });
});

describe("목록 5 → 0개 — 장면 없이 신청 상자부터(대표 2026-12-27 · LandingView)", async () => {
  const allClosed = async (ids: string[]): Promise<Record<string, LandingDocState>> =>
    Object.fromEntries(ids.map((id) => [id, { kind: "ok", doc: { id, status: "active", deadlineMs: CLOSED_1226 } } satisfies LandingDocState]));
  const matches = await loadLandingMatches(NOW, allClosed, "production");

  it("서버 거르기가 빈 목록을 넘긴다", () => {
    expect(matches).toEqual([]);
  });

  it.each([1, 2] as const)("%s번 시안 — 매치 장면이 없고 2차 베타 신청 상자가 맨 앞", (variant) => {
    const html = renderToStaticMarkup(
      createElement(LandingView, {
        variant,
        phase: "post",
        beta2Open: true,
        pickMode: "arena",
        anchor: "beta",
        afterApply: "beta-page",
        navHidden: false,
        matches,
      }),
    );
    expect(html).not.toContain('data-testid="landing-scene"');
    expect(html).not.toContain("/arena/");
    expect(html).toContain('data-testid="landing-box-beta"');
  });
});

describe("2027-01-02 — 런칭 대회가 모두 마감된 뒤 · '체포하겠어' 커버가 첫 장면(LANDING-ARREST-1)", async () => {
  const ARREST = "TKxEtZwkEEkGGOAxXgzs";
  const RISING_STAR = "wnOUAYRlSph66q9ihguH";
  const BESTIE = "tuINHUkLVJOrQQCTXzmW";
  const CLOSED_1231 = Date.parse("2026-12-31T23:59:59.999+09:00");
  // 실서비스 문서의 마감(2027-01-02 읽음).
  const OPEN: Record<string, number> = {
    [ARREST]: Date.parse("2027-02-05T23:59:59.999+09:00"),
    [RISING_STAR]: Date.parse("2027-01-31T23:59:00+09:00"),
    [BESTIE]: Date.parse("2027-01-12T23:59:59.999+09:00"),
  };
  const readAfterLaunch = async (ids: string[]): Promise<Record<string, LandingDocState>> =>
    Object.fromEntries(
      ids.map((id) => {
        const deadlineMs = OPEN[id] ?? CLOSED_1231;
        return [id, { kind: "ok", doc: { id, status: "active", deadlineMs } } satisfies LandingDocState];
      }),
    );
  const at = (t: string) => loadLandingMatches(Date.parse(t), readAfterLaunch, "production");

  const tags = (matches: Awaited<ReturnType<typeof at>>) =>
    Array.from(
      renderToStaticMarkup(createElement(RisingMatch, { variant: 1, pickMode: "arena", anchor: null, matches })).matchAll(/>(\d\d) \/ (\d\d)</g),
    ).map((m) => m[0].slice(1, -1));

  it("런칭 대회 마감 1분 전에는 5개 · 지금(2027-01-02)은 '체포하겠어' · 라이징 스타 · 베스티 3개", async () => {
    expect(await at("2026-12-31T23:58:59+09:00")).toHaveLength(5);
    const now = await at("2027-01-02T23:10:00+09:00");
    expect(now.map((m) => m.tournamentId)).toEqual([ARREST, RISING_STAR, BESTIE]);
    expect(tags(now)).toEqual(["01 / 03", "02 / 03", "03 / 03"]);
  });

  it("베스티 마감(1/12) 뒤 2개 — 번호 01 / 02 · 02 / 02 · [참가하기] · 제목 자리 그대로", async () => {
    const matches = await at("2027-01-13T00:00:00+09:00");
    expect(matches.map((m) => m.tournamentId)).toEqual([ARREST, RISING_STAR]);
    expect(tags(matches)).toEqual(["01 / 02", "02 / 02"]);
    // 매치가 2개여도 [참가하기] · 제목은 같은 자리 규칙(작은 그림 줄 아랫변 · D-188).
    const html = renderToStaticMarkup(createElement(RisingMatch, { variant: 1, pickMode: "arena", anchor: null, matches }));
    expect(html).toContain("--pick-bottom:104px");
    expect(html).toContain("--caption-bottom:229px");
  });

  it("'체포하겠어' 커버 — 마감 순간까지 있고, 마감(2027-02-05 23:59:59)이 지나면 빠진다", async () => {
    expect((await at("2027-02-05T23:59:59+09:00")).map((m) => m.tournamentId)).toEqual([ARREST]);
    expect(await at("2027-02-06T00:00:00+09:00")).toEqual([]);
  });

  it("'체포하겠어' 커버만 마감되면 남은 둘의 번호가 01부터 다시 매겨진다", async () => {
    const read = async (ids: string[]) => {
      const states = await readAfterLaunch(ids);
      states[ARREST] = { kind: "ok", doc: { id: ARREST, status: "active", deadlineMs: CLOSED_1231 } };
      return states;
    };
    const matches = await loadLandingMatches(Date.parse("2027-01-02T23:10:00+09:00"), read, "production");
    expect(matches.map((m) => m.tournamentId)).toEqual([RISING_STAR, BESTIE]);
    expect(tags(matches)).toEqual(["01 / 02", "02 / 02"]);
  });

  it("2번 시안 — 스크린 6장 · 세 매치가 차례로 두 번씩", async () => {
    const matches = await at("2027-01-02T23:10:00+09:00");
    const html = renderToStaticMarkup(createElement(CinemaScreens, { variant: 2, pickMode: "arena", anchor: null, matches }));
    const order = [ARREST, RISING_STAR, BESTIE];
    expect(Array.from(html.matchAll(/href="\/arena\/([A-Za-z0-9]+)"/g)).map((m) => m[1])).toEqual([...order, ...order]);
  });
});
