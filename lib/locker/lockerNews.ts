/**
 * lockerNews — 라커룸 3칸 "관심 카테고리 뉴스" 고르기(순수 · LOCKER-1 PR C · 지시서 §4-9).
 *
 * 관심 카테고리를 고르지 않았으면 전체 최신 3개. 골랐으면 그 카테고리 기사 최신 3개.
 * 골랐는데 맞는 기사가 하나도 없으면 전체 최신 3개를 대신 보인다(제목 그대로 · 대표 2026-12-03 '가').
 * 기사 카테고리 = 대회 기사는 그 대회 카테고리 · 외신 기사(PRESS)는 기사에 적힌 카테고리(kpop → KPOP).
 */
import type { ArenaArticle } from "@/lib/arenaHome/arenaPicks";

export const LOCKER_NEWS_COUNT = 3;

export interface LockerArticle extends ArenaArticle {
  /** 외신 기사(PRESS)에 적힌 카테고리(kpop · creator). 대회 기사는 null. */
  category: string | null;
}

export function articleCategory(a: LockerArticle, categoryOf: Readonly<Record<string, string>>): string | null {
  if (a.tournamentId) return categoryOf[a.tournamentId] ?? null;
  return a.category ? a.category.toUpperCase() : null;
}

export function pickLockerNews<A extends LockerArticle>(
  articles: readonly A[],
  categoryOf: Readonly<Record<string, string>>,
  favorites: readonly string[],
  n: number = LOCKER_NEWS_COUNT,
): A[] {
  const newest = [...articles].sort((x, y) => (y.publishedAtMs ?? 0) - (x.publishedAtMs ?? 0));
  if (favorites.length === 0) return newest.slice(0, n);
  const fav = new Set(favorites.map((f) => f.toUpperCase()));
  const mine = newest.filter((a) => {
    const c = articleCategory(a, categoryOf);
    return c !== null && fav.has(c);
  });
  return (mine.length > 0 ? mine : newest).slice(0, n);
}
