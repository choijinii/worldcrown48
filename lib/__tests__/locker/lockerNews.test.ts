/**
 * LOCKER-1 고침(대표 눈검사 2026-12-04) — 관심 카테고리 뉴스 칸 고르기.
 *   기사 3개 → 300×250 → 그 아래 기사 3개(아레나 홈 오른쪽 뉴스 칸 장수 NEWS_BOX_SIZE 와 같다) = 모두 6개.
 *   관심 카테고리 기사가 먼저(최신 순), 모자라면 전체 최신 기사로 채운다. 고르지 않았으면 전체 최신.
 *   기사 카테고리 = 대회 기사는 그 대회 카테고리 · 외신 기사(PRESS)는 기사에 적힌 카테고리(kpop → KPOP).
 */
import { describe, expect, it } from "vitest";
import { NEWS_BOX_SIZE } from "@/lib/arenaHome/arenaPicks";
import { articleCategory, LOCKER_NEWS_BELOW, LOCKER_NEWS_COUNT, LOCKER_NEWS_TOP, pickLockerNews, splitLockerNews, type LockerArticle } from "@/lib/locker/lockerNews";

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

describe("장수", () => {
  it("배너 위 3개 · 배너 아래는 아레나 홈 오른쪽 뉴스 칸과 같은 장수 · 합 6개", () => {
    expect(LOCKER_NEWS_TOP).toBe(3);
    expect(LOCKER_NEWS_BELOW).toBe(NEWS_BOX_SIZE);
    expect(LOCKER_NEWS_COUNT).toBe(LOCKER_NEWS_TOP + LOCKER_NEWS_BELOW);
  });
});

const more = [...articles, a("old1", 30, "tC"), a("old2", 20, null)];

describe("pickLockerNews", () => {
  it("관심 카테고리를 고르지 않았으면 전체 최신 6개", () => {
    expect(pickLockerNews(more, categoryOf, []).map((x) => x.slug)).toEqual(["c1", "press-k", "k1", "weekly", "k2", "k3"]);
  });
  it("골랐으면 그 카테고리 기사가 먼저(외신 포함 · 최신 순), 모자란 자리는 전체 최신으로", () => {
    expect(pickLockerNews(more, categoryOf, ["KPOP"]).map((x) => x.slug)).toEqual(["press-k", "k1", "k2", "k3", "c1", "weekly"]);
  });
  it("맞는 기사가 1개뿐이면 그것이 맨 앞 · 나머지는 전체 최신", () => {
    expect(pickLockerNews(articles, categoryOf, ["CREATOR"]).map((x) => x.slug)).toEqual(["c1", "press-k", "k1", "weekly", "k2", "k3"]);
  });
  it("여러 카테고리를 고르면 합쳐서 최신 순", () => {
    expect(pickLockerNews(more, categoryOf, ["KPOP", "CREATOR"]).map((x) => x.slug)).toEqual(["c1", "press-k", "k1", "k2", "k3", "old1"]);
  });
  it("골랐는데 맞는 기사가 없으면 전체 최신", () => {
    expect(pickLockerNews(more, categoryOf, ["KDRAMA"]).map((x) => x.slug)).toEqual(["c1", "press-k", "k1", "weekly", "k2", "k3"]);
  });
  it("같은 기사를 두 번 넣지 않는다 · 기사가 6개보다 적으면 있는 만큼", () => {
    const few = articles.slice(0, 4);
    expect(pickLockerNews(few, categoryOf, ["KPOP"]).map((x) => x.slug)).toEqual(["press-k", "k1", "c1", "weekly"]);
  });
  it("발행 시각 순서가 섞여 들어와도 최신 순", () => {
    const shuffled = [articles[4], articles[0], articles[2]];
    expect(pickLockerNews(shuffled, categoryOf, []).map((x) => x.slug)).toEqual(["c1", "k1", "k2"]);
  });
  it("기사가 하나도 없으면 빈 목록", () => {
    expect(pickLockerNews([], categoryOf, ["KPOP"])).toEqual([]);
  });
});

describe("splitLockerNews", () => {
  it("앞 3개는 배너 위 · 나머지는 배너 아래", () => {
    const { top, below } = splitLockerNews(["a", "b", "c", "d", "e"]);
    expect(top).toEqual(["a", "b", "c"]);
    expect(below).toEqual(["d", "e"]);
  });
  it("3개 이하면 아래는 빈 목록", () => {
    expect(splitLockerNews(["a"])).toEqual({ top: ["a"], below: [] });
  });
});
