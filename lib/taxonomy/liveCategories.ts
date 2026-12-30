/**
 * 공개(live) 카테고리 목록 — 서랍(☰) The Arena 아래 CELEB 줄을 보일지 정하는 작은 목록 (CELEB-1A · 대표 2026-12-27).
 *
 * 뉴스 분류 줄(lib/news/liveSections)과 같은 길: 서버 경로 `GET /api/categories/live` 가 돌려주고 CDN 이 짧게
 * 캐시한다 — 서랍을 여는 사람이 아무리 많아도 Firestore 읽기는 캐시 시간에 한 번뿐이다.
 *
 * 캐시 30초 — 의도는 "공개로 바꾸면 서랍을 새로 열었을 때 1분 안에 보인다". 분류 줄과 같은 값.
 * *이 수치가 정하지 않는 것*: 아레나 홈 · 피치 카테고리 탭의 갱신 시간.
 */
import { categoryIds, selectCategories, type CategoryDoc } from "./category";

export const LIVE_CATEGORIES_PATH = "/api/categories/live";
export const LIVE_CATEGORIES_CACHE_SECONDS = 30;

export function liveCategoryIds(cats: readonly CategoryDoc[]): string[] {
  return categoryIds(selectCategories(cats, ["live"]));
}

/** 브라우저는 캐시하지 않는다 · CDN 만 캐시 · 지난 답을 더 끌지 않는다. */
export function liveCategoriesCacheControl(): string {
  return `public, max-age=0, s-maxage=${LIVE_CATEGORIES_CACHE_SECONDS}`;
}

/** 서랍이 열릴 때 목록을 받는다. 오류 응답 · 연결 실패 · 깨진 응답은 모두 빈 목록 = CELEB 줄 없음. */
export async function fetchLiveCategories(fetchImpl: typeof fetch = fetch): Promise<string[]> {
  try {
    const res = await fetchImpl(LIVE_CATEGORIES_PATH, { cache: "no-store" });
    return res.ok ? parseLiveCategories(await res.json()) : [];
  } catch {
    return [];
  }
}

export function parseLiveCategories(json: unknown): string[] {
  const list = (json as { live?: unknown } | null | undefined)?.live;
  return Array.isArray(list) ? list.filter((v): v is string => typeof v === "string") : [];
}
