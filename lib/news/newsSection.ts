/**
 * 뉴스 분류 7개 — 이 파일 하나에서만 계산한다 (NEWS-4 PR 1 · 결정 A).
 *
 * 분류는 새 저장 칸이 아니다. 기사의 기존 칸(template · origin)에서 나온다:
 *   개막 open = template open · 차트 chart = result(마감과 최종 크라운) · 주간 차트 weekly = weekly ·
 *   이슈 issue = streak(장기 1위) + runaway(1위 독주) · 사설 editorial · 기획 feature ·
 *   외신 world = origin cron_press(지금 template 은 column 으로 저장된다 — 저장 이름은 바꾸지 않는다).
 * 외신이 아닌 column(옛 손 생성 "자유 칼럼")은 어느 분류도 아니다(null).
 *
 * 뉴스데스크 초안 대기함 · 서랍(☰) Newsroom 하위 · 뉴스룸 지면 · 사이트맵이 모두 이 함수를 쓴다.
 * 이름: 지면 `news.section.{key}` · 대기함 `newsdesk.section.{key}`(ko 만 긴 이름 — 결정 B).
 */
import { isPressArticle } from "./articleCrumb";

export const NEWS_SECTIONS = ["open", "chart", "weekly", "issue", "editorial", "feature", "world"] as const;
export type NewsSection = (typeof NEWS_SECTIONS)[number];

/**
 * 분류 목록 페이지(`/news/section/{key}`)가 있는가. 페이지는 NEWS-4 PR 3에서 생긴다 —
 * 그때 true 로 바꾸면 사이트맵에 주소가 실린다(없는 주소를 먼저 내보내지 않는다).
 * 서랍의 분류 줄 링크는 이 스위치와 상관없다(lib/layout/navMap.ts 의 NEWSROOM_SUB_LINKS_LIVE).
 */
export const NEWS_SECTION_PAGES_LIVE = false;

const BY_TEMPLATE: Readonly<Record<string, NewsSection>> = {
  open: "open",
  result: "chart",
  weekly: "weekly",
  streak: "issue",
  runaway: "issue",
  editorial: "editorial",
  feature: "feature",
};

export function sectionOf(a: { template?: string | null; origin?: string | null }): NewsSection | null {
  if (isPressArticle(a)) return "world";
  return (a.template && BY_TEMPLATE[a.template]) || null;
}

export function isNewsSection(v: unknown): v is NewsSection {
  return typeof v === "string" && (NEWS_SECTIONS as readonly string[]).includes(v);
}

export function sectionHref(key: NewsSection): string {
  return `/news/section/${key}`;
}

/** 기사가 하나라도 있는 분류 — 분류 순서대로. */
export function sectionsWithArticles(articles: readonly { template?: string | null; origin?: string | null }[]): NewsSection[] {
  const has = new Set(articles.map(sectionOf));
  return NEWS_SECTIONS.filter((s) => has.has(s));
}
