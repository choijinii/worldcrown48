/**
 * CELEB-1A — 서랍의 CELEB 줄을 보일지 정하는 "공개(live) 카테고리" 목록.
 */
import { describe, expect, it } from "vitest";
import {
  LIVE_CATEGORIES_CACHE_SECONDS,
  fetchLiveCategories,
  liveCategoriesCacheControl,
  liveCategoryIds,
  parseLiveCategories,
} from "@/lib/taxonomy/liveCategories";
import type { CategoryDoc, CategoryStatus } from "@/lib/taxonomy/category";

const cat = (id: string, status: CategoryStatus, order: number): CategoryDoc => ({
  id,
  name: { ko: id, en: id, es: id },
  status,
  phase: 1,
  order,
});

describe("liveCategoryIds — 공개 카테고리만 · order 순", () => {
  it("scheduled · hidden 은 뺀다", () => {
    expect(
      liveCategoryIds([cat("CELEB", "scheduled", 3), cat("CREATOR", "live", 2), cat("KPOP", "live", 1), cat("FOOTBALL", "hidden", 9)]),
    ).toEqual(["KPOP", "CREATOR"]);
  });
  it("CELEB 이 공개면 들어온다", () => {
    expect(liveCategoryIds([cat("CELEB", "live", 3), cat("KPOP", "live", 1)])).toEqual(["KPOP", "CELEB"]);
  });
});

describe("캐시", () => {
  it("CDN 만 1분 이하로 · 브라우저 0 · 지난 답을 더 끌지 않는다", () => {
    expect(LIVE_CATEGORIES_CACHE_SECONDS).toBeGreaterThan(0);
    expect(LIVE_CATEGORIES_CACHE_SECONDS).toBeLessThanOrEqual(60);
    expect(liveCategoriesCacheControl()).toBe(`public, max-age=0, s-maxage=${LIVE_CATEGORIES_CACHE_SECONDS}`);
  });
});

describe("fetchLiveCategories — 실패는 빈 목록(CELEB 줄 없음)", () => {
  it("받으면 그 목록 · 정해진 경로를 브라우저 캐시 없이 부른다", async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const got = await fetchLiveCategories(async (url, init) => {
      calls.push([String(url), init]);
      return new Response(JSON.stringify({ live: ["KPOP", "CELEB"] }));
    });
    expect(got).toEqual(["KPOP", "CELEB"]);
    expect(calls).toEqual([["/api/categories/live", { cache: "no-store" }]]);
  });
  it("오류 응답에 목록이 실려 와도 믿지 않는다", async () => {
    expect(await fetchLiveCategories(async () => new Response('{"live":["CELEB"]}', { status: 503 }))).toEqual([]);
  });
  it("연결 실패 · JSON 아닌 응답", async () => {
    expect(await fetchLiveCategories(async () => Promise.reject(new TypeError("Failed to fetch")))).toEqual([]);
    expect(await fetchLiveCategories(async () => new Response("<html>"))).toEqual([]);
  });
});

describe("parseLiveCategories — 깨진 모양은 빈 목록", () => {
  it("글자가 아닌 값은 버린다", () => expect(parseLiveCategories({ live: ["CELEB", 3, null] })).toEqual(["CELEB"]));
  it.each([null, undefined, "x", [], {}, { live: "CELEB" }])("%j", (v) => expect(parseLiveCategories(v)).toEqual([]));
});
