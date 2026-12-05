/**
 * lockerNews — 라커룸 3칸 "관심 카테고리 뉴스" 고르기(순수 · LOCKER-1 PR C · 고침 2026-12-04 대표 눈검사).
 *
 * 배치(대표 승인 2026-11-27) = 기사 3개 → 300×250 → 그 아래 기사(아레나 홈 오른쪽 뉴스 칸과 같은 장수).
 * 관심 카테고리 기사가 먼저(최신 순), 모자라면 전체 최신 기사로 채운다. 고르지 않았으면 전체 최신.
 * 기사 카테고리 = 대회 기사는 그 대회 카테고리 · 외신 기사(PRESS)는 기사에 적힌 카테고리(kpop → KPOP).
 */
import { NEWS_BOX_SIZE, type ArenaArticle } from "@/lib/arenaHome/arenaPicks";

/** 배너 위 기사 수. */
export const LOCKER_NEWS_TOP = 3;
/** 배너 아래 기사 수 — 아레나 홈 오른쪽 뉴스 칸 장수와 같다. */
export const LOCKER_NEWS_BELOW = NEWS_BOX_SIZE;
export const LOCKER_NEWS_COUNT = LOCKER_NEWS_TOP + LOCKER_NEWS_BELOW;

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
  const isMine = (a: A) => {
    const c = articleCategory(a, categoryOf);
    return c !== null && fav.has(c);
  };
  return [...newest.filter(isMine), ...newest.filter((a) => !isMine(a))].slice(0, n);
}

/** 고른 기사를 배너 위(앞 3개) · 배너 아래(나머지)로 나눈다. */
export function splitLockerNews<T>(picked: readonly T[]): { top: T[]; below: T[] } {
  return { top: picked.slice(0, LOCKER_NEWS_TOP), below: picked.slice(LOCKER_NEWS_TOP) };
}
