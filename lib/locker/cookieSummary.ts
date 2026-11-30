/**
 * 계정 설정의 쿠키 4줄 값 (LOCKER-1 PR A · 시안 2g).
 * 동의를 저장한 적이 없으면(lastSavedAt 없음) 필수 말고는 꺼짐 — 동의 창의 처음 값을 "지금 값"으로 보이지 않는다.
 */
import type { ConsentPreferences } from "@/lib/cookieConsent";

export type CookieRowValue = "alwaysOn" | "on" | "off";

export function cookieSummary(
  prefs: ConsentPreferences,
  lastSavedAt: Date | null,
): Record<"essential" | "functional" | "analytics" | "marketing", CookieRowValue> {
  const saved = lastSavedAt != null;
  const v = (on: boolean): CookieRowValue => (saved && on ? "on" : "off");
  return { essential: "alwaysOn", functional: v(prefs.functional), analytics: v(prefs.analytics), marketing: v(prefs.marketing) };
}
