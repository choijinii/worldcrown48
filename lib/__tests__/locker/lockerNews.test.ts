/**
 * LOCKER-1 PR C — 관심 카테고리 뉴스 칸 고르기(지시서 §4-9 · 대표 2026-12-03 '가').
 *   관심 카테고리를 고르지 않았으면 전체 최신 3개 · 골랐으면 그 카테고리 기사 최신 3개 ·
 *   골랐는데 맞는 기사가 하나도 없으면 전체 최신 3개를 대신(제목 그대로).
 *   기사 카테고리 = 대회 기사는 그 대회 카테고리 · 외신 기사(PRESS)는 기사에 적힌 카테고리(kpop → KPOP).
 */
import { describe, expect, it } from "vitest";
import { articleCategory, pickLockerNews, type LockerArticle } from "@/lib/locker/lockerNews";

const T = { ko: "", en: "", es: "" };
function a(slug: string, ms: number, tournamentId: string | null, category: string | null = null): LockerArticle {
  return { slug, title: T, publishedAtMs: ms, tournamentId, thumb: null, category };
}
const categoryOf = { tK: "KPOP", tC: "CREATOR" };
const articles = [
  a("c1", 90, "tC"),
  a("press-k", 80, null, "kpop"),
  a("k1", 70, "tK"),
  a("weekly", 60, null),
  a("k2", 50, "tK"),
  a("k3", 40, "tK"),
];

describe("articleCategory", () => {
  it("대회 기사는 대회 카테고리 · 외신은 적힌 카테고리(대문자) · 둘 다 없으면 null", () => {
    expect(articleCategory(a("x", 1, "tK"), categoryOf)).toBe("KPOP");
    expect(articleCategory(a("x", 1, null, "creator"), categoryOf)).toBe("CREATOR");
    expect(articleCategory(a("x", 1, null), categoryOf)).toBeNull();
    expect(articleCategory(a("x", 1, "unknown"), categoryOf)).toBeNull();
  });
});

describe("pickLockerNews", () => {
  it("관심 카테고리를 고르지 않았으면 전체 최신 3개", () => {
    expect(pickLockerNews(articles, categoryOf, []).map((x) => x.slug)).toEqual(["c1", "press-k", "k1"]);
  });
  it("골랐으면 그 카테고리 기사만 최신 3개(외신 기사 포함)", () => {
    expect(pickLockerNews(articles, categoryOf, ["KPOP"]).map((x) => x.slug)).toEqual(["press-k", "k1", "k2"]);
  });
  it("여러 카테고리를 고르면 합쳐서 최신 순", () => {
    expect(pickLockerNews(articles, categoryOf, ["KPOP", "CREATOR"]).map((x) => x.slug)).toEqual(["c1", "press-k", "k1"]);
  });
  it("골랐는데 맞는 기사가 없으면 전체 최신 3개를 대신(대표 12-03 '가')", () => {
    expect(pickLockerNews(articles, categoryOf, ["KDRAMA"]).map((x) => x.slug)).toEqual(["c1", "press-k", "k1"]);
  });
  it("맞는 기사가 1~2개뿐이면 그것만(빈자리를 다른 카테고리로 채우지 않는다)", () => {
    expect(pickLockerNews(articles, categoryOf, ["CREATOR"]).map((x) => x.slug)).toEqual(["c1"]);
  });
  it("발행 시각 순서가 섞여 들어와도 최신 순", () => {
    const shuffled = [articles[4], articles[0], articles[2]];
    expect(pickLockerNews(shuffled, categoryOf, []).map((x) => x.slug)).toEqual(["c1", "k1", "k2"]);
  });
  it("기사가 하나도 없으면 빈 목록", () => {
    expect(pickLockerNews([], categoryOf, ["KPOP"])).toEqual([]);
  });
});
