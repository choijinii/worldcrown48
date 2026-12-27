/**
 * sectionList — 분류 목록 `/news/section/[key]` 의 고르기 규칙 (NEWS-4 PR 3 · 원장 D-136 · 지시서 §3 PR 3). 순수 모듈.
 *
 *   전광판        그 분류의 최신 발행 기사 5장까지(쪽 번호와 상관없음 · 아래 목록에서 빼지 않는다 — NEWS-14)
 *   Latest News   그 분류의 발행 기사 최신순
 *   Most Popular  같은 묶음을 조회(오늘 + 어제) 순으로 — 조회가 없으면 최신순
 *   쪽 나누기      칸마다 10줄, 넘으면 다음 쪽(칸마다 따로 — `?p=` Latest · `?pp=` Most Popular)
 *
 * 분류는 `sectionOf` 하나로 계산한 값(`HomeArticle.section`)만 본다(D-134).
 */
import { categoryFromParam, categoryParam } from "@/lib/arenaHome/arenaHome";
import { byCategory, type HomeArticle } from "@/lib/pitch/home";
import { sortTrending, type ArticleViews } from "./articleViews";
import { sectionHref, type NewsSection } from "./newsSection";

export const SECTION_PAGE_SIZE = 10;
/** 분류 목록 전광판 장 수(NEWS-14). */
export const SECTION_HERO_SIZE = 5;

const latestFirst = (a: HomeArticle, b: HomeArticle) => (b.publishedAtMs ?? 0) - (a.publishedAtMs ?? 0);

export function sectionLatest(
  articles: readonly HomeArticle[],
  section: NewsSection,
  categoryOf: Readonly<Record<string, string>>,
  cat: string | null,
): HomeArticle[] {
  return byCategory(
    articles.filter((a) => a.section === section),
    categoryOf,
    cat,
  ).sort(latestFirst);
}

/** 전광판에 돌릴 기사. `list` = `sectionLatest` 의 결과(최신순). */
export function sectionHero(list: readonly HomeArticle[], n = SECTION_HERO_SIZE): HomeArticle[] {
  return list.slice(0, n);
}

/** `list` = `sectionLatest` 의 결과(같은 묶음). */
export function sectionPopular(
  list: readonly HomeArticle[],
  viewsBySlug: Readonly<Record<string, ArticleViews | undefined>>,
  todayKst: string,
): HomeArticle[] {
  return sortTrending(
    list.map((a) => ({ a, publishedAtMs: a.publishedAtMs, views: viewsBySlug[a.slug] })),
    todayKst,
  ).map((x) => x.a);
}

export function pageOf<T>(items: readonly T[], page: number, size = SECTION_PAGE_SIZE): { items: T[]; page: number; pageCount: number } {
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const p = Number.isFinite(page) ? Math.min(pageCount, Math.max(1, Math.trunc(page))) : 1;
  return { items: items.slice((p - 1) * size, p * size), page: p, pageCount };
}

/** 쪽 번호 줄 — 한 쪽뿐이면 빈 목록(그리지 않는다). 7쪽까지는 전부, 넘으면 처음 · 끝 · 지금 쪽 앞뒤(null = …). */
export function pageNumbers(page: number, pageCount: number): (number | null)[] {
  if (pageCount <= 1) return [];
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const keep = Array.from(new Set([1, page - 1, page, page + 1, pageCount]))
    .filter((n) => n >= 1 && n <= pageCount)
    .sort((a, b) => a - b);
  const out: (number | null)[] = [];
  keep.forEach((n, i) => {
    if (i > 0 && n - keep[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

const pageParam = (v: string | null): number => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? n : 1;
};

export interface SectionParams {
  cat: string | null;
  latestPage: number;
  popularPage: number;
}

export function readSectionParams(search: string, categoryIds: readonly string[]): SectionParams {
  const p = new URLSearchParams(search);
  return { cat: categoryFromParam(p.get("cat"), categoryIds), latestPage: pageParam(p.get("p")), popularPage: pageParam(p.get("pp")) };
}

/** 분류 목록 주소 — 전체 탭 · 1쪽은 주소에서 뺀다. 화면 언어(`?lang=`)는 남긴다. */
export function sectionListHref(section: NewsSection, o: SectionParams & { lang?: string | null }): string {
  const parts: string[] = [];
  if (o.cat) parts.push(`cat=${encodeURIComponent(categoryParam(o.cat))}`);
  if (o.latestPage > 1) parts.push(`p=${o.latestPage}`);
  if (o.popularPage > 1) parts.push(`pp=${o.popularPage}`);
  if (o.lang) parts.push(`lang=${encodeURIComponent(o.lang)}`);
  return parts.length ? `${sectionHref(section)}?${parts.join("&")}` : sectionHref(section);
}
