/**
 * 발행 기사가 있는 뉴스 분류 — 서랍(☰) 분류 줄을 링크로 켤지 정하는 작은 목록 (DRAWER-FIX-1 · 대표 2026-12-12 · 원장 D-151).
 *
 * 계산은 `sectionsWithArticles`(발행 기사만) 하나 — 사이트맵 · 뉴스룸과 같은 답을 낸다.
 * 서버 경로 `GET /api/news/sections` 가 이 목록을 돌려주고 CDN 이 짧게 캐시한다:
 * 서랍을 여는 사람이 아무리 많아도 Firestore 읽기는 캐시 시간에 한 번뿐이다.
 *
 * 캐시 30초 — 의도는 "기사가 생기면 서랍을 새로 열었을 때 늦어도 1분 안에 링크"(대표). 30초는 그 절반으로 잡은 값.
 * *이 수치가 정하지 않는 것*: 뉴스룸 · 사이트맵의 갱신 시간.
 */
import { isPublishedArticle, type SitemapArticle } from "@/lib/seo/sitemapEntries";
import { isNewsSection, sectionsWithArticles, type NewsSection } from "./newsSection";

export const LIVE_SECTIONS_PATH = "/api/news/sections";
export const LIVE_SECTIONS_CACHE_SECONDS = 30;

export function liveSectionsFrom(articles: readonly SitemapArticle[]): NewsSection[] {
  return sectionsWithArticles(articles.filter(isPublishedArticle));
}

/** 브라우저는 캐시하지 않는다(서랍을 열 때마다 묻는다) · CDN 만 캐시 · 지난 답을 더 끌지 않는다. */
export function liveSectionsCacheControl(): string {
  return `public, max-age=0, s-maxage=${LIVE_SECTIONS_CACHE_SECONDS}`;
}

/**
 * 서랍이 열릴 때 목록을 받는다. 오류 응답 · 연결 실패 · 깨진 응답은 모두 빈 목록 —
 * 깨진 링크 대신 흐린 줄로 둔다. 브라우저 캐시는 쓰지 않는다(CDN 캐시가 읽기를 줄인다).
 */
export async function fetchLiveSections(fetchImpl: typeof fetch = fetch): Promise<NewsSection[]> {
  try {
    const res = await fetchImpl(LIVE_SECTIONS_PATH, { cache: "no-store" });
    return res.ok ? parseLiveSections(await res.json()) : [];
  } catch {
    return [];
  }
}

/** 응답 읽기 — 모양이 다르면 빈 목록(분류 7줄 모두 흐림). */
export function parseLiveSections(json: unknown): NewsSection[] {
  const list = (json as { sections?: unknown } | null | undefined)?.sections;
  return Array.isArray(list) ? list.filter(isNewsSection) : [];
}
