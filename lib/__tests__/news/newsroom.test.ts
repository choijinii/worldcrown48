/**
 * 뉴스룸 홈 `/news` 의 고르기 규칙 (NEWS-4 PR 2 · 원장 D-136 · 지시서 §3 PR 2).
 */
import { describe, expect, it } from "vitest";
import type { ChartPickRow, HomeArticle } from "@/lib/pitch/home";
import {
  HERO_INTERVAL_MS,
  articleArea,
  articleThumb,
  globalTrending,
  heroArticles,
  latestCharts,
  latestNews,
  mostPopular,
  newsroomHref,
  nextHeroIndex,
  popularTournaments,
  readNewsroomParams,
  searchArticles,
} from "@/lib/news/newsroom";

const text = (ko: string, en = "", es = "") => ({ ko, en, es });

function art(slug: string, section: HomeArticle["section"], publishedAtMs: number, over: Partial<HomeArticle> = {}): HomeArticle {
  return {
    slug,
    title: text(`제목 ${slug}`),
    subhead: text(`부제 ${slug}`),
    publishedAtMs,
    tournamentId: null,
    thumb: null,
    isPress: section === "world",
    section,
    ...over,
  };
}

describe("heroArticles — 분류마다 가장 새 발행 기사 한 장", () => {
  it("분류 순서(개막 · 차트 · 주간 차트 · 이슈 · 사설 · 기획 · 외신)대로, 기사가 있는 분류만", () => {
    const list = [
      art("w2", "world", 50),
      art("w1", "world", 90),
      art("o1", "open", 10),
      art("k1", "weekly", 70),
      art("k2", "weekly", 80),
      art("x", null, 100),
    ];
    expect(heroArticles(list).map((a) => a.slug)).toEqual(["o1", "k2", "w1"]);
  });

  it("기사가 없으면 빈 목록", () => {
    expect(heroArticles([])).toEqual([]);
  });
});

describe("nextHeroIndex — 5초마다 다음 장", () => {
  it("5초", () => {
    expect(HERO_INTERVAL_MS).toBe(5000);
  });
  it("끝에서 처음으로 돈다", () => {
    expect(nextHeroIndex(0, 3)).toBe(1);
    expect(nextHeroIndex(2, 3)).toBe(0);
  });
  it("장이 하나거나 없으면 0", () => {
    expect(nextHeroIndex(0, 1)).toBe(0);
    expect(nextHeroIndex(4, 0)).toBe(0);
  });
});

describe("Latest News · Most Popular — 외신 아닌 발행 기사 5", () => {
  const list = [
    art("a", "open", 10),
    art("b", "chart", 20),
    art("c", "weekly", 30),
    art("d", "issue", 40),
    art("e", "editorial", 50),
    art("f", "feature", 60),
    art("w", "world", 99),
  ];

  it("Latest News = 최신 5 · 외신 빠짐", () => {
    expect(latestNews(list).map((a) => a.slug)).toEqual(["f", "e", "d", "c", "b"]);
  });

  it("Most Popular = 오늘 + 어제 조회 순 · 조회가 없는 기사는 최신순으로 채운다", () => {
    const views = { a: { total: 9, d20261209: 7 }, c: { total: 3, d20261208: 2 }, w: { total: 99, d20261209: 99 } };
    expect(mostPopular(list, views, "2026-12-09").map((x) => x.slug)).toEqual(["a", "c", "f", "e", "d"]);
  });

  it("조회가 모두 0이면 최신순", () => {
    expect(mostPopular(list, {}, "2026-12-09").map((x) => x.slug)).toEqual(["f", "e", "d", "c", "b"]);
  });
});

describe("globalTrending — 외신 최신 5", () => {
  it("외신만 · 최신 먼저 · 5장까지", () => {
    const list = [art("n", "open", 500), ...[1, 2, 3, 4, 5, 6].map((i) => art(`w${i}`, "world", i))];
    expect(globalTrending(list).map((a) => a.slug)).toEqual(["w6", "w5", "w4", "w3", "w2"]);
  });
});

describe("searchArticles — 제목 · 부제에 그 말이 든 기사(3언어 모두)", () => {
  const list = [
    art("a", "open", 1, { title: text("올해의 팀", "Team of the Year", "Equipo del año") }),
    art("b", "world", 2, { subhead: text("부제", "A year of SHORT video", "") }),
    art("c", "chart", 3),
  ];
  it("대소문자를 가리지 않고 세 언어에서 찾는다", () => {
    expect(searchArticles(list, "equipo")?.map((a) => a.slug)).toEqual(["a"]);
    expect(searchArticles(list, " short ")?.map((a) => a.slug)).toEqual(["b"]);
    expect(searchArticles(list, "올해")?.map((a) => a.slug)).toEqual(["a"]);
  });
  it("빈 말이면 거르지 않는다(null)", () => {
    expect(searchArticles(list, "  ")).toBeNull();
  });
  it("맞는 기사가 없으면 빈 목록", () => {
    expect(searchArticles(list, "zzz")).toEqual([]);
  });
});

describe("articleThumb — 기사 사진 → 본문 그림 → 없음 (피치와 같은 순서 · 대표 2026-12-10)", () => {
  it("기사 사진이 먼저 — 본문 그림이 함께 있어도", () => {
    expect(articleThumb(art("a", "open", 1, { thumb: "body.jpg", photoThumb: "photo.jpg" }))).toBe("photo.jpg");
  });
  it("기사 사진이 없으면 본문 그림", () => {
    expect(articleThumb(art("a", "world", 1, { thumb: "body.jpg" }))).toBe("body.jpg");
  });
  it("둘 다 없으면 null(화면은 왕관 마크 칸)", () => {
    expect(articleThumb(art("a", "open", 1))).toBeNull();
  });
});

describe("latestCharts — 최신 차트 5", () => {
  const row = (id: string, generatedAtMs: number, over: Partial<ChartPickRow> = {}): ChartPickRow => ({
    id,
    title: id,
    titleI18n: null,
    category: "kpop",
    runsTotal: 20,
    generatedAtMs,
    top: [{ name: "A", avatar: "" }],
    ...over,
  });

  it("발표가 새로운 순 · 5개까지 · 점수가 열린(10판 이상) 차트만", () => {
    const rows = [row("a", 1), row("b", 7), row("c", 3), row("d", 4), row("e", 5), row("f", 6), row("few", 99, { runsTotal: 9 })];
    expect(latestCharts(rows, null).map((r) => r.id)).toEqual(["b", "f", "e", "d", "c"]);
  });

  it("분야 탭으로 거른다", () => {
    const rows = [row("a", 1), row("b", 2, { category: "creator" })];
    expect(latestCharts(rows, "creator").map((r) => r.id)).toEqual(["b"]);
  });
});

describe("popularTournaments — 인기 순 4장", () => {
  const t = (id: string, category: string, createdAtMs: number) => ({ id, category, createdAtMs });
  it("판 수가 많은 순 · 같으면 새로 열린 순 · 4장까지", () => {
    const open = [t("a", "kpop", 1), t("b", "kpop", 2), t("c", "creator", 3), t("d", "kpop", 4), t("e", "kpop", 5)];
    expect(popularTournaments(open, { a: 50, c: 50 }, null).map((x) => x.id)).toEqual(["c", "a", "e", "d"]);
  });
  it("분야 탭으로 거른다", () => {
    const open = [t("a", "kpop", 1), t("c", "creator", 3)];
    expect(popularTournaments(open, {}, "creator").map((x) => x.id)).toEqual(["c"]);
  });
});

describe("주소 — ?cat= · ?q=", () => {
  it("읽기 — 모르는 분야는 전체", () => {
    expect(readNewsroomParams("?cat=kpop&q=%EC%98%AC%ED%95%B4", ["KPOP", "CREATOR"])).toEqual({ cat: "KPOP", q: "올해" });
    expect(readNewsroomParams("?cat=nope", ["KPOP"])).toEqual({ cat: null, q: "" });
  });
  it("만들기 — 언어는 그대로 따라간다", () => {
    expect(newsroomHref({ cat: null, q: "" })).toBe("/news");
    expect(newsroomHref({ cat: "KPOP", q: "", lang: "en" })).toBe("/news?cat=kpop&lang=en");
    expect(newsroomHref({ cat: null, q: "올해 팀" })).toBe("/news?q=%EC%98%AC%ED%95%B4%20%ED%8C%80");
  });
});

describe("articleArea — 카드의 분야 글자", () => {
  const cats = [
    { id: "KPOP", name: { en: "K-Pop" } },
    { id: "CREATOR", name: { en: "Creator" } },
  ];
  it("연결된 대회의 분야가 먼저", () => {
    expect(articleArea(art("a", "open", 1, { tournamentId: "t1", category: "creator" }), { t1: "KPOP" }, cats)).toBe("K-POP");
  });
  it("외신은 기사의 분야 칸(소문자)으로", () => {
    expect(articleArea(art("w", "world", 1, { category: "creator" }), {}, cats)).toBe("CREATOR");
  });
  it("분야가 없으면 null", () => {
    expect(articleArea(art("e", "editorial", 1), {}, cats)).toBeNull();
  });
});
