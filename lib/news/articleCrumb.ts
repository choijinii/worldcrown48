/**
 * articleCrumb — 기사 분류 표시 글자와 분야 비교(PRESS-1 PR 2a · 결정 A · §5).
 *
 * 외신 기사(origin `cron_press` + 분야 칸) = "{분야 이름} · WORLD PRESS". 분야 이름은 카테고리 데이터
 * (`categories` · TX-0)의 영어 이름 대문자 — 홈 분야 탭과 같은 글자 · 3언어 공통(카테고리 이름의 ko · es 는 쓰지 않는다).
 * 카테고리를 못 읽었거나 목록에 없는 분야면 "WORLD PRESS" 만.
 * 다른 기사 종류(개막 · 결과 · 주간 · 손 칼럼)의 표시는 바꾸지 않는다.
 *
 * 기사의 분야 칸은 소문자(`kpop`), 카테고리 문서 id 는 대문자(`KPOP`) — `sameCategory` 가 대소문자 무시로 맞춘다.
 * 기사에 적힌 값은 바꾸지 않는다(이미 발행된 외신 기사 그대로).
 */
import type { Lang } from "./articleDoc";

/** 외신 분류 표시의 뒤 글자 — 3언어 공통(§5 승인 문구). */
export const WORLD_PRESS_CRUMB = "WORLD PRESS";

const TEMPLATE_CRUMB: Readonly<Record<string, string>> = {
  open: "TOURNAMENT OPEN",
  result: "RESULT",
  weekly: "WEEKLY CHART",
  column: "COLUMN",
};

export interface CrumbCategory {
  id: string;
  name: { ko: string; en: string; es: string };
}

export function sameCategory(articleCategory: string | null | undefined, categoryId: string | null | undefined): boolean {
  if (!articleCategory || !categoryId) return false;
  return articleCategory.toUpperCase() === categoryId.toUpperCase();
}

export function isPressArticle(a: { origin?: string | null }): boolean {
  return a.origin === "cron_press";
}

export function articleCrumb(
  a: { template: string; origin?: string | null; category?: string | null },
  categories: readonly CrumbCategory[] | null,
  /** 지금은 쓰지 않는다(분류 글자는 3언어 공통) — 부르는 곳을 바꾸지 않으려고 남긴다. */
  _lang: Lang,
): string {
  if (isPressArticle(a) && a.category) {
    const cat = categories?.find((c) => sameCategory(a.category, c.id));
    // 홈 분야 탭(components/arenaHome/CategoryTabs.tsx)과 같은 글자 — 영어 이름 대문자 · 3언어 공통(지시서 §3 PR 2a-3).
    const name = cat ? (cat.name.en || cat.id).toUpperCase() : "";
    return name ? `${name} · ${WORLD_PRESS_CRUMB}` : WORLD_PRESS_CRUMB;
  }
  return TEMPLATE_CRUMB[a.template] ?? "NEWS";
}
