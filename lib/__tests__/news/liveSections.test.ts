/**
 * DRAWER-FIX-1 — 서랍 분류 줄이 링크가 되는 분류 = 발행 기사가 1건 이상인 분류(대표 2026-12-12).
 * 계산은 `sectionsWithArticles` 하나 — 사이트맵과 같은 답.
 */
import { describe, expect, it } from "vitest";
import {
  LIVE_SECTIONS_CACHE_SECONDS,
  LIVE_SECTIONS_PATH,
  fetchLiveSections,
  liveSectionsCacheControl,
  liveSectionsFrom,
  parseLiveSections,
} from "@/lib/news/liveSections";

const pub = (slug: string, template: string, origin = "manual_ai") => ({ slug, status: "published", template, origin });

describe("liveSectionsFrom — 발행 기사가 있는 분류만", () => {
  it("기사 0건 → 켜지는 분류 없음", () => expect(liveSectionsFrom([])).toEqual([]));

  it("발행 기사 1건 → 그 분류만", () => {
    expect(liveSectionsFrom([pub("a", "weekly", "cron_weekly")])).toEqual(["weekly"]);
  });

  it("여러 분류 — 분류 순서대로 · 이슈는 장기 1위와 1위 독주가 함께", () => {
    expect(
      liveSectionsFrom([pub("p", "column", "cron_press"), pub("s", "streak"), pub("r", "runaway"), pub("o", "open")]),
    ).toEqual(["open", "issue", "world"]);
  });

  it("외신이 아닌 column 만 발행 → 어느 분류도 켜지지 않는다", () => {
    expect(liveSectionsFrom([pub("old", "column", "manual_ai")])).toEqual([]);
  });

  it("초안 · 내린 기사는 세지 않는다", () => {
    expect(
      liveSectionsFrom([
        { slug: "d", status: "draft", template: "open", origin: "event_open" },
        { slug: "u", status: "unpublished", template: "editorial", origin: "manual_ai" },
        pub("f", "feature"),
      ]),
    ).toEqual(["feature"]);
  });
});

describe("캐시 — 기사가 생기면 1분 안에 링크", () => {
  it("캐시 시간은 1분을 넘지 않는다", () => {
    expect(LIVE_SECTIONS_CACHE_SECONDS).toBeGreaterThan(0);
    expect(LIVE_SECTIONS_CACHE_SECONDS).toBeLessThanOrEqual(60);
  });

  it("브라우저는 캐시하지 않고 CDN 만 그 시간만큼 · 지난 답을 더 끌지 않는다", () => {
    const h = liveSectionsCacheControl();
    expect(h).toBe(`public, max-age=0, s-maxage=${LIVE_SECTIONS_CACHE_SECONDS}`);
    expect(h).not.toContain("stale-while-revalidate");
  });

  it("경로", () => expect(LIVE_SECTIONS_PATH).toBe("/api/news/sections"));
});

describe("fetchLiveSections — 서랍이 열릴 때 받는다 · 실패는 빈 목록", () => {
  const answer = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });

  it("받으면 그 목록 · 브라우저 캐시를 쓰지 않고 정해진 경로를 부른다", async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const got = await fetchLiveSections(async (url, init) => {
      calls.push([String(url), init]);
      return new Response(JSON.stringify({ sections: ["chart"] }), { status: 200 });
    });
    expect(got).toEqual(["chart"]);
    expect(calls).toEqual([["/api/news/sections", { cache: "no-store" }]]);
  });
  it("503(읽기 실패) → 빈 목록", async () => expect(await fetchLiveSections(answer(503, { sections: [] }))).toEqual([]));
  it("오류 응답에 목록이 실려 와도 믿지 않는다", async () => {
    expect(await fetchLiveSections(answer(500, { sections: ["open"] }))).toEqual([]);
  });
  it("경로가 막힘(연결 실패) → 빈 목록", async () => {
    expect(await fetchLiveSections(async () => Promise.reject(new TypeError("Failed to fetch")))).toEqual([]);
  });
  it("JSON 이 아닌 응답 → 빈 목록", async () => {
    expect(await fetchLiveSections(async () => new Response("<html>", { status: 200 }))).toEqual([]);
  });
});

describe("parseLiveSections — 자료가 없거나 깨지면 빈 목록(7줄 모두 흐림)", () => {
  it("바른 응답", () => expect(parseLiveSections({ sections: ["open", "world"] })).toEqual(["open", "world"]));
  it("모르는 키는 버린다", () => expect(parseLiveSections({ sections: ["open", "sports", 3] })).toEqual(["open"]));
  it.each([null, undefined, "x", 3, [], {}, { sections: "open" }, { sections: null }])("깨진 모양 %j → 빈 목록", (v) => {
    expect(parseLiveSections(v)).toEqual([]);
  });
});
