/**
 * newsroom — 뉴스룸 홈 `/news` 의 고르기 규칙 (NEWS-4 PR 2 · 원장 D-136 · 지시서 §3 PR 2). 순수 모듈.
 *
 *   히어로         7개 분류 각각의 가장 새 발행 기사 한 장(기사가 있는 분류만 · 분류 순서) · 5초마다 다음 장
 *   Latest News    외신 아닌 발행 기사 최신 5
 *   Most Popular   같은 묶음을 조회(오늘 + 어제) 순으로 5 — 조회가 없으면 최신순으로 채운다
 *   Global Trending 외신 최신 5 (오른쪽 칸 · 기사 페이지 · 분류 목록이 같이 쓴다 — PR 3)
 *   최신 차트       점수가 열린 차트를 발표가 새로운 순으로 5 (자료 = 피치 `chartRows`)
 *   인기 토너먼트   열려 있는 공개 대회 · 판 수가 많은 순 4
 *
 * 분류는 `sectionOf` 하나로 계산한 값(`HomeArticle.section`)만 본다(D-134).
 */
import { pickCardThumb } from "@/lib/news/cardThumb";
import { categoryFromParam, categoryParam, filterByCategory } from "@/lib/arenaHome/arenaHome";
import type { ChartPickRow, HomeArticle } from "@/lib/pitch/home";
import { MIN_RUNS_FOR_CHART } from "@/lib/ranking/rankState";
import { sortTrending, type ArticleViews } from "./articleViews";
import { sameCategory } from "./articleCrumb";
import { NEWS_SECTIONS } from "./newsSection";

export const HERO_INTERVAL_MS = 5000;
export const NEWSROOM_COLUMN_SIZE = 5;
export const GLOBAL_TRENDING_SIZE = 5;
export const LATEST_CHART_COUNT = 5;
export const POPULAR_TOURNAMENT_COUNT = 4;

const latestFirst = (a: HomeArticle, b: HomeArticle) => (b.publishedAtMs ?? 0) - (a.publishedAtMs ?? 0);

/** 분류마다 가장 새 발행 기사 — 분류 순서대로, 기사가 있는 분류만. */
export function heroArticles(articles: readonly HomeArticle[]): HomeArticle[] {
  const sorted = [...articles].sort(latestFirst);
  const out: HomeArticle[] = [];
  for (const s of NEWS_SECTIONS) {
    const first = sorted.find((a) => a.section === s);
    if (first) out.push(first);
  }
  return out;
}

export function nextHeroIndex(index: number, count: number): number {
  return count > 1 ? (index + 1) % count : 0;
}

const local = (articles: readonly HomeArticle[]) => articles.filter((a) => !a.isPress);

export function latestNews(articles: readonly HomeArticle[], n = NEWSROOM_COLUMN_SIZE): HomeArticle[] {
  return local(articles).sort(latestFirst).slice(0, n);
}

export function mostPopular(
  articles: readonly HomeArticle[],
  viewsBySlug: Readonly<Record<string, ArticleViews | undefined>>,
  todayKst: string,
  n = NEWSROOM_COLUMN_SIZE,
): HomeArticle[] {
  const withViews = local(articles).map((a) => ({ a, publishedAtMs: a.publishedAtMs, views: viewsBySlug[a.slug] }));
  return sortTrending(withViews, todayKst)
    .slice(0, n)
    .map((x) => x.a);
}

export function globalTrending(articles: readonly HomeArticle[], n = GLOBAL_TRENDING_SIZE): HomeArticle[] {
  return articles
    .filter((a) => a.isPress)
    .sort(latestFirst)
    .slice(0, n);
}

/** 제목 · 부제(3언어 모두)에 그 말이 든 기사. 빈 말이면 null(거르지 않음). */
export function searchArticles(articles: readonly HomeArticle[], q: string): HomeArticle[] | null {
  const needle = q.normalize("NFC").trim().toLocaleLowerCase();
  if (!needle) return null;
  const has = (v: { ko: string; en: string; es: string }) =>
    [v.ko, v.en, v.es].some((s) => s.normalize("NFC").toLocaleLowerCase().includes(needle));
  return articles.filter((a) => has(a.title) || has(a.subhead)).sort(latestFirst);
}

/** 카드 그림 — 기사 사진, 없으면 본문 그림(피치와 같은 순서 · 대표 2026-12-10). 둘 다 없으면 null(화면이 왕관 마크 칸을 그린다 — 빈 상자 금지). */
export function articleThumb(a: HomeArticle): string | null {
  return pickCardThumb(a.photoThumb, a.thumb);
}

/** 카드의 분야 글자(영어 대문자 · Record Room 칩과 같은 표기) — 연결된 대회의 분야, 없으면 기사의 분야 칸. */
export function articleArea(
  a: { tournamentId?: string | null; category?: string | null },
  categoryOf: Readonly<Record<string, string>>,
  categories: readonly { id: string; name: { en: string } }[],
): string | null {
  const id = (a.tournamentId && categoryOf[a.tournamentId]) || categories.find((c) => sameCategory(a.category, c.id))?.id;
  if (id) return (categories.find((c) => c.id === id)?.name.en || id).toUpperCase();
  return a.category ? a.category.toUpperCase() : null;
}

export function latestCharts(rows: readonly ChartPickRow[], cat: string | null, n = LATEST_CHART_COUNT): ChartPickRow[] {
  const shown = rows.filter((r) => r.runsTotal >= MIN_RUNS_FOR_CHART && r.top.length > 0);
  return filterByCategory(shown, cat)
    .sort((a, b) => b.generatedAtMs - a.generatedAtMs || a.id.localeCompare(b.id))
    .slice(0, n);
}

export function popularTournaments<T extends { id: string; category?: string; createdAtMs?: number | null }>(
  open: readonly T[],
  runsTotalById: Readonly<Record<string, number | undefined>>,
  cat: string | null,
  n = POPULAR_TOURNAMENT_COUNT,
): T[] {
  const runs = (t: T) => runsTotalById[t.id] ?? 0;
  return filterByCategory(open, cat)
    .sort((a, b) => runs(b) - runs(a) || (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0) || a.id.localeCompare(b.id))
    .slice(0, n);
}

/** 주소의 `?cat=` · `?q=` — 모르는 분야는 전체. */
export function readNewsroomParams(search: string, categoryIds: readonly string[]): { cat: string | null; q: string } {
  const p = new URLSearchParams(search);
  return { cat: categoryFromParam(p.get("cat"), categoryIds), q: (p.get("q") ?? "").trim() };
}

/** 뉴스룸 홈 주소 — 전체 탭 · 빈 검색은 주소에서 뺀다. 화면 언어(`?lang=`)는 남긴다. */
export function newsroomHref(o: { cat: string | null; q: string; lang?: string | null }): string {
  const parts: string[] = [];
  if (o.cat) parts.push(`cat=${encodeURIComponent(categoryParam(o.cat))}`);
  if (o.q.trim()) parts.push(`q=${encodeURIComponent(o.q.trim())}`);
  if (o.lang) parts.push(`lang=${encodeURIComponent(o.lang)}`);
  return parts.length ? `/news?${parts.join("&")}` : "/news";
}
