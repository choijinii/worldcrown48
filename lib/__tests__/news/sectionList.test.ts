/**
 * 분류 목록 `/news/section/[key]` 의 고르기 규칙 (NEWS-4 PR 3 · 원장 D-136 · 지시서 §3 PR 3).
 */
import { describe, expect, it } from "vitest";
import type { HomeArticle } from "@/lib/pitch/home";
import { heroArticles } from "@/lib/news/newsroom";
import {
  SECTION_HERO_SIZE,
  SECTION_PAGE_SIZE,
  pageNumbers,
  pageOf,
  readSectionParams,
  sectionHero,
  sectionLatest,
  sectionListHref,
  sectionPopular,
} from "@/lib/news/sectionList";

const text = (ko: string) => ({ ko, en: "", es: "" });

function art(slug: string, section: HomeArticle["section"], publishedAtMs: number, over: Partial<HomeArticle> = {}): HomeArticle {
  return { slug, title: text(slug), subhead: text(""), publishedAtMs, tournamentId: null, thumb: null, isPress: section === "world", section, ...over };
}

const TODAY = "2026-12-10";
const DAY = "d20261210";

describe("sectionLatest — 그 분류의 발행 기사 최신순", () => {
  const list = [art("w1", "weekly", 10), art("o1", "open", 50), art("w3", "weekly", 30), art("w2", "weekly", 20, { tournamentId: "t-cr" }), art("x", null, 99)];
  it("그 분류만 · 최신순", () => {
    expect(sectionLatest(list, "weekly", {}, null).map((a) => a.slug)).toEqual(["w3", "w2", "w1"]);
  });
  it("외신 분류는 외신 기사", () => {
    expect(sectionLatest([...list, art("p1", "world", 5)], "world", {}, null).map((a) => a.slug)).toEqual(["p1"]);
  });
  it("분야 탭을 고르면 그 분야 기사만", () => {
    expect(sectionLatest(list, "weekly", { "t-cr": "CREATOR" }, "CREATOR").map((a) => a.slug)).toEqual(["w2"]);
  });
  it("기사가 없는 분류는 빈 목록", () => {
    expect(sectionLatest(list, "editorial", {}, null)).toEqual([]);
  });
});

describe("sectionPopular — 같은 묶음을 조회 순으로 · 조회가 없으면 최신순", () => {
  const list = [art("a", "issue", 10), art("b", "issue", 20), art("c", "issue", 30)];
  it("오늘 + 어제 조회가 많은 순", () => {
    expect(sectionPopular(list, { a: { total: 9, [DAY]: 9 }, b: { total: 2, [DAY]: 2 } }, TODAY).map((a) => a.slug)).toEqual(["a", "b", "c"]);
  });
  it("조회가 하나도 없으면 최신순", () => {
    expect(sectionPopular(list, {}, TODAY).map((a) => a.slug)).toEqual(["c", "b", "a"]);
  });
});

describe("pageOf — 한 칸 10줄, 넘으면 다음 쪽", () => {
  const items = Array.from({ length: 23 }, (_, i) => i + 1);
  it("한 쪽 10개", () => {
    expect(SECTION_PAGE_SIZE).toBe(10);
  });
  it("1쪽 = 앞 10개 · 11번째는 2쪽 첫 줄", () => {
    expect(pageOf(items, 1)).toEqual({ items: items.slice(0, 10), page: 1, pageCount: 3 });
    expect(pageOf(items, 2).items[0]).toBe(11);
    expect(pageOf(items, 3).items).toEqual([21, 22, 23]);
  });
  it("범위를 벗어난 쪽은 가까운 쪽으로", () => {
    expect(pageOf(items, 0).page).toBe(1);
    expect(pageOf(items, 9).page).toBe(3);
    expect(pageOf(items, Number.NaN).page).toBe(1);
  });
  it("10개 이하면 한 쪽 · 0개여도 쪽 수는 1", () => {
    expect(pageOf(items.slice(0, 10), 1).pageCount).toBe(1);
    expect(pageOf([], 1)).toEqual({ items: [], page: 1, pageCount: 1 });
  });
});

describe("pageNumbers — 쪽 번호 줄", () => {
  it("한 쪽뿐이면 그리지 않는다(빈 목록)", () => {
    expect(pageNumbers(1, 1)).toEqual([]);
  });
  it("7쪽까지는 전부", () => {
    expect(pageNumbers(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });
  it("많으면 처음 · 끝 · 지금 쪽 앞뒤만, 사이는 null(…)", () => {
    expect(pageNumbers(1, 20)).toEqual([1, 2, null, 20]);
    expect(pageNumbers(10, 20)).toEqual([1, null, 9, 10, 11, null, 20]);
    expect(pageNumbers(20, 20)).toEqual([1, null, 19, 20]);
  });
});

describe("주소 — ?cat= · ?p=(Latest) · ?pp=(Most Popular)", () => {
  it("읽기 — 모르는 분야는 전체 · 이상한 쪽은 1", () => {
    expect(readSectionParams("?cat=creator&p=2&pp=3", ["KPOP", "CREATOR"])).toEqual({ cat: "CREATOR", latestPage: 2, popularPage: 3 });
    expect(readSectionParams("?cat=zzz&p=-1&pp=abc", ["KPOP"])).toEqual({ cat: null, latestPage: 1, popularPage: 1 });
    expect(readSectionParams("", [])).toEqual({ cat: null, latestPage: 1, popularPage: 1 });
  });
  it("쓰기 — 1쪽 · 전체 탭은 주소에서 뺀다 · 화면 언어는 남긴다", () => {
    expect(sectionListHref("weekly", { cat: null, latestPage: 1, popularPage: 1 })).toBe("/news/section/weekly");
    expect(sectionListHref("weekly", { cat: "CREATOR", latestPage: 2, popularPage: 1, lang: "en" })).toBe("/news/section/weekly?cat=creator&p=2&lang=en");
    expect(sectionListHref("world", { cat: null, latestPage: 1, popularPage: 3 })).toBe("/news/section/world?pp=3");
  });
});

describe("sectionHero — 분류 목록 전광판은 그 분류 최신 5장까지 (NEWS-14)", () => {
  const weekly = (n: number) => Array.from({ length: n }, (_, i) => art(`w${i + 1}`, "weekly", 100 - i));
  const heroOf = (list: HomeArticle[], cat: string | null = null, categoryOf: Record<string, string> = {}) =>
    sectionHero(sectionLatest(list, "weekly", categoryOf, cat)).map((a) => a.slug);

  it("5장까지", () => {
    expect(SECTION_HERO_SIZE).toBe(5);
    expect(heroOf([])).toEqual([]);
    expect(heroOf(weekly(1))).toEqual(["w1"]);
    expect(heroOf(weekly(5))).toEqual(["w1", "w2", "w3", "w4", "w5"]);
    expect(heroOf(weekly(6))).toEqual(["w1", "w2", "w3", "w4", "w5"]);
  });
  it("섞여 들어와도 최신순 · 다른 분류는 한 장도 없다", () => {
    expect(heroOf([art("o1", "open", 999), art("old", "weekly", 1), art("new", "weekly", 9), art("p1", "world", 500)])).toEqual(["new", "old"]);
  });
  it("분야를 고르면 그 분야 안에서만", () => {
    const list = [art("k", "weekly", 9, { tournamentId: "t-kp" }), art("c", "weekly", 1, { tournamentId: "t-cr" })];
    expect(heroOf(list, "CREATOR", { "t-kp": "KPOP", "t-cr": "CREATOR" })).toEqual(["c"]);
  });
  it("홈 전광판 규칙(분류마다 최신 한 장)은 그대로", () => {
    expect(heroArticles([...weekly(3), art("o1", "open", 1)]).map((a) => a.slug)).toEqual(["o1", "w1"]);
  });
});
