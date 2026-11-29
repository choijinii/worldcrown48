/**
 * 유튜브 심사 전용 열쇠 (REVIEW-PASS-1 · 대표 결정 2026-11-28 "②로 하자").
 *
 * 유튜브 API 심사원이 로그인 없이 `/review?k=<열쇠>` 를 한 번 누르면 middleware 가 열쇠를 확인하고
 * 쿠키 `wc48_review` 를 심는다. 그 뒤로 그 브라우저는 런칭 전 커튼을 지난다. 로그인한 사람이 없으니
 * uid 없이 만료 시각만 서명한다:
 *
 *   열쇠 = `<만료 ms>.<HMAC-SHA256("<만료 ms>", REVIEW_PASS_SECRET) base64url>`
 *
 * 비밀은 BETA_PASS_SECRET 과 다른 값이다 — 심사 링크를 끌 때(비밀 교체 + 재배포) 베타 통과증이 같이
 * 죽으면 안 된다. 열쇠는 사람이 scripts/make-review-key.mjs 로 만든다(node:crypto · 같은 글자).
 */
import { hmac, sameText } from "@/lib/launch/betaPass";

export const REVIEW_COOKIE = "wc48_review";
export const REVIEW_PASS_DEFAULT_DAYS = 21;

const KEY_RE = /^(\d{1,16})\.([A-Za-z0-9_-]{43})$/;

export async function signReviewKey(expMs: number, secret: string): Promise<string> {
  if (!secret) throw new Error("REVIEW_PASS_SECRET is empty");
  return `${expMs}.${await hmac(String(expMs), secret)}`;
}

/** 열쇠 앞 조각의 만료 ms. 모양이 틀리면 null(서명은 보지 않는다 — verifyReviewKey 뒤에만 쓴다). */
export function reviewKeyExpiryMs(key: string): number | null {
  const m = KEY_RE.exec(key);
  if (!m) return null;
  const expMs = Number(m[1]);
  return Number.isSafeInteger(expMs) ? expMs : null;
}

/** 서명이 맞고 만료 전이면 true. 비밀이 비어 있으면 어떤 값도 false. 던지지 않는다. */
export async function verifyReviewKey(key: string | undefined, secret: string | undefined, nowMs: number): Promise<boolean> {
  if (!key || !secret) return false;
  const m = KEY_RE.exec(key);
  if (!m) return false;
  const expMs = Number(m[1]);
  if (!Number.isSafeInteger(expMs) || nowMs >= expMs) return false;
  try {
    return sameText(m[2], await hmac(String(expMs), secret));
  } catch {
    return false;
  }
}

/**
 * middleware 가 Set-Cookie 로 보내는 글자. Max-Age = 만료까지 남은 초(내림).
 * HttpOnly — 이 쿠키는 middleware 만 읽는다(화면 스크립트가 읽을 일이 없다 · 대표 승인 2026-11-29).
 */
export function reviewCookieString(key: string, expMs: number, nowMs: number): string {
  const maxAge = Math.max(0, Math.floor((expMs - nowMs) / 1000));
  return `${REVIEW_COOKIE}=${key}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure; HttpOnly`;
}
