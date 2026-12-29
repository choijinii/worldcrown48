/**
 * NEWS-14 — 분류 줄 한 부품(SectionBar)을 뉴스룸 홈과 공통 머리(기사 페이지 · 분류 목록)가 같이 쓴다.
 * 검색을 눌렀을 때의 움직임(홈 = 안에서 거름 · 다른 두 화면 = 홈으로)은 E2E 가 본다.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NewsHead } from "@/components/news/newsroom/NewsHead";
import { NewsroomHome } from "@/components/news/newsroom/NewsroomHome";
import { SectionBar } from "@/components/news/newsroom/SectionBar";
import { NEWS_SECTIONS } from "@/lib/news/newsSection";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/news" }));

const bar = (section: "weekly" | null, lang: string | null, q = "") =>
  renderToStaticMarkup(createElement(SectionBar, { section, lang, q, onSearch: () => {}, searchTestId: "s" }));
const tabs = (html: string) => Array.from(html.matchAll(/<a [^>]*data-testid="news-head-section-[^>]*>/g), (m) => m[0]);
const hrefs = (html: string) => tabs(html).map((a) => /href="([^"]*)"/.exec(a)![1]);

describe("SectionBar", () => {
  it("분류 7개 · 순서대로 · 주소", () => {
    expect(hrefs(bar(null, null))).toEqual(NEWS_SECTIONS.map((s) => `/news/section/${s}`));
    expect(NEWS_SECTIONS).toHaveLength(7);
  });
  it("화면 언어를 남긴다", () => {
    expect(hrefs(bar(null, "es"))).toEqual(NEWS_SECTIONS.map((s) => `/news/section/${s}?lang=es`));
  });
  it("지금 분류에만 켜진 표시 · 분류가 없으면 아무 데도 없다", () => {
    expect(tabs(bar("weekly", null)).filter((a) => a.includes("aria-current")).map((a) => a.includes("section-weekly"))).toEqual([true]);
    expect(bar(null, null)).not.toContain("aria-current");
  });
  it("받은 검색어를 검색창에 채운다", () => {
    expect(bar(null, null, "지효")).toContain('value="지효"');
  });
});

describe("같은 줄을 쓰는 화면", () => {
  it("공통 머리 — 지금 분류가 켜지고 검색창은 하나", () => {
    const html = renderToStaticMarkup(createElement(NewsHead, { categories: [], cat: null, section: "weekly", areaHref: () => "/x" }));
    expect(tabs(html)).toHaveLength(7);
    expect(tabs(html).filter((a) => a.includes("aria-current"))).toHaveLength(1);
    expect(html.match(/type="search"/g)).toHaveLength(1);
    expect(html).toContain('data-testid="news-head-search-input"');
  });
  it("홈 — 7개 모두 꺼져 있고 검색창은 하나 · 분야 탭 다음 자리", () => {
    const html = renderToStaticMarkup(createElement(NewsroomHome));
    expect(tabs(html)).toHaveLength(7);
    expect(tabs(html).some((a) => a.includes("aria-current"))).toBe(false);
    expect(html.match(/type="search"/g)).toHaveLength(1);
    expect(html).toContain('data-testid="newsroom-search-input"');
    expect(html.indexOf("newsroom-tabs")).toBeLessThan(html.indexOf("news-head-sections"));
    expect(html.indexOf("news-head-sections")).toBeLessThan(html.indexOf("newsroom-search"));
  });
});
