/**
 * REVIEW-PASS-1 — 유튜브 심사 전용 열쇠(지시서 §3 · §11 유닛).
 *
 * 열쇠 = `<만료 ms>.<HMAC-SHA256("<만료 ms>", REVIEW_PASS_SECRET) base64url>`.
 * 서명이 틀리거나 · 잘렸거나 · 점이 없거나 · 만료됐거나 · 비밀이 비어 있으면 열쇠 없음과 같다.
 */
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  REVIEW_COOKIE,
  REVIEW_PASS_DEFAULT_DAYS,
  reviewCookieString,
  reviewKeyExpiryMs,
  signReviewKey,
  verifyReviewKey,
} from "@/lib/launch/reviewPass";
import { signBetaPass } from "@/lib/launch/betaPass";

const SECRET = "review-test-secret-0123";
const NOW = Date.parse("2026-11-29T12:00:00+09:00");
const DAY = 86_400_000;

describe("signReviewKey · verifyReviewKey", () => {
  it("맞는 서명 · 만료 전 → 통과", async () => {
    const k = await signReviewKey(NOW + DAY, SECRET);
    expect(k.split(".")).toHaveLength(2);
    expect(await verifyReviewKey(k, SECRET, NOW)).toBe(true);
  });

  it("node:crypto HMAC 과 같은 글자(스크립트가 만든 열쇠와 같은 형식)", async () => {
    const k = await signReviewKey(NOW + DAY, SECRET);
    const mac = createHmac("sha256", SECRET).update(String(NOW + DAY)).digest("base64url");
    expect(k).toBe(`${NOW + DAY}.${mac}`);
  });

  it("다른 비밀로 만든 서명 → 못 통과", async () => {
    expect(await verifyReviewKey(await signReviewKey(NOW + DAY, "other"), SECRET, NOW)).toBe(false);
  });

  it("서명을 한 글자만 고쳐도 → 못 통과", async () => {
    const k = await signReviewKey(NOW + DAY, SECRET);
    const last = k.at(-1) === "A" ? "B" : "A";
    expect(await verifyReviewKey(k.slice(0, -1) + last, SECRET, NOW)).toBe(false);
  });

  it("만료 시각을 고쳐도(서명 그대로) → 못 통과", async () => {
    const k = await signReviewKey(NOW + DAY, SECRET);
    const [, mac] = k.split(".");
    expect(await verifyReviewKey(`${NOW + 100 * DAY}.${mac}`, SECRET, NOW)).toBe(false);
  });

  it("잘린 값 · 점이 없는 값 · 빈 문자열 · undefined → 못 통과", async () => {
    const k = await signReviewKey(NOW + DAY, SECRET);
    for (const v of [k.slice(0, -5), k.replace(".", ""), "", undefined, "1", ".", `${NOW + DAY}.`]) {
      expect(await verifyReviewKey(v, SECRET, NOW)).toBe(false);
    }
  });

  it("만료 지남(같은 ms 포함) → 못 통과 · 미래 만료 → 통과", async () => {
    expect(await verifyReviewKey(await signReviewKey(NOW - 1, SECRET), SECRET, NOW)).toBe(false);
    expect(await verifyReviewKey(await signReviewKey(NOW, SECRET), SECRET, NOW)).toBe(false);
    expect(await verifyReviewKey(await signReviewKey(NOW + 21 * DAY, SECRET), SECRET, NOW)).toBe(true);
  });

  it("비밀이 비어 있으면 어떤 값도 못 통과 · 만들기는 던진다", async () => {
    const k = await signReviewKey(NOW + DAY, SECRET);
    expect(await verifyReviewKey(k, "", NOW)).toBe(false);
    expect(await verifyReviewKey(k, undefined, NOW)).toBe(false);
    await expect(signReviewKey(NOW + DAY, "")).rejects.toThrow();
  });

  it("베타 통과증 모양(uid 가 든 세 조각)은 열쇠로 못 쓴다", async () => {
    const beta = await signBetaPass("uid-1", NOW + DAY, SECRET);
    expect(await verifyReviewKey(beta, SECRET, NOW)).toBe(false);
  });
});

describe("reviewKeyExpiryMs", () => {
  it("열쇠 앞 조각의 만료 ms · 모양이 틀리면 null", async () => {
    expect(reviewKeyExpiryMs(await signReviewKey(NOW + DAY, SECRET))).toBe(NOW + DAY);
    expect(reviewKeyExpiryMs("garbage")).toBeNull();
  });
});

describe("reviewCookieString — Set-Cookie 글자", () => {
  it("Path · Max-Age(만료까지 초, 내림) · SameSite=Lax · Secure · HttpOnly", () => {
    expect(reviewCookieString("K", NOW + DAY + 999, NOW)).toBe(
      `${REVIEW_COOKIE}=K; Path=/; Max-Age=${DAY / 1000}; SameSite=Lax; Secure; HttpOnly`,
    );
  });
  it("쿠키 이름 = wc48_review · 기본 유효 기간 21일", () => {
    expect(REVIEW_COOKIE).toBe("wc48_review");
    expect(REVIEW_PASS_DEFAULT_DAYS).toBe(21);
  });
});
