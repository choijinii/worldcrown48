/**
 * LANDING-DEADLINE-1 통합 — 대회 문서 상태(4개 마감 · 1개 진행) → 서버 거르기 → 두 시안 서버 렌더.
 * 2026-12-27 실제 상황(5개 중 4개가 12/26 마감)을 그대로 옮겼다: 목록이 5 → 1개로 줄고, 남은 매치의 [참가하기]는 매치 무대.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RisingMatch } from "@/components/landing/RisingMatch";
import { CinemaScreens } from "@/components/landing/CinemaScreens";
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
