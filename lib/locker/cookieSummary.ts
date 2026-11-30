/**
 * 계정 설정의 쿠키 4줄 값 (LOCKER-1 PR A · 시안 2g).
 * 동의를 저장한 적이 없으면(lastSavedAt 없음) 필수 말고는 꺼짐 — 동의 창의 처음 값을 "지금 값"으로 보이지 않는다.
 */
import type { ConsentPreferences } from "@/lib/cookieConsent";

export type CookieRowValue = "alwaysOn" | "on" | "off";

/**
 * 쿠키 4줄 이름 — 사이트의 실제 쿠키 창(components/policy/ConsentModal)의 이름과 같게(대표 2026-11-30).
 * 창은 "ESSENTIAL · 필수" · "MARKETING · 광고" · "ANALYTICS · Análisis" 처럼 영어 이름 + 그 언어 낱말이다.
 * 마케팅 한국어는 대표 승인 "마케팅 · 광고". 영어는 창의 영어 이름.
 */
export const COOKIE_ROW_NAMES: Record<"essential" | "functional" | "analytics" | "marketing", Record<"ko" | "en" | "es", string>> = {
  essential: { ko: "필수", en: "Essential", es: "Essential · Esenciales" },
  functional: { ko: "기능", en: "Functional", es: "Functional · Funcionales" },
  analytics: { ko: "분석", en: "Analytics", es: "Analytics · Análisis" },
  marketing: { ko: "마케팅 · 광고", en: "Marketing", es: "Marketing · Publicidad" },
};

export function cookieSummary(
  prefs: ConsentPreferences,
  lastSavedAt: Date | null,
): Record<"essential" | "functional" | "analytics" | "marketing", CookieRowValue> {
  const saved = lastSavedAt != null;
  const v = (on: boolean): CookieRowValue => (saved && on ? "on" : "off");
  return { essential: "alwaysOn", functional: v(prefs.functional), analytics: v(prefs.analytics), marketing: v(prefs.marketing) };
}
