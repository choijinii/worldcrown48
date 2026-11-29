/**
 * REVIEW-PASS-1 — scripts/make-review-key.mjs 가 찍는 주소의 열쇠를 middleware 쪽 검증(reviewPass.ts)이 받는다.
 */
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { reviewKeyExpiryMs, verifyReviewKey } from "@/lib/launch/reviewPass";

const SECRET = "script-test-secret";
const DAY = 86_400_000;

function run(args: string[], secret: string | undefined = SECRET): string {
  const env = { ...process.env, REVIEW_PASS_SECRET: secret ?? "" };
  return execFileSync("node", ["scripts/make-review-key.mjs", ...args], { env, encoding: "utf8" }).trim();
}

describe("make-review-key.mjs", () => {
  it("기본 = 실서비스 주소 한 줄 · 21일 · 검증 통과", async () => {
    const before = Date.now();
    const out = run([]);
    expect(out.split("\n")).toHaveLength(1);
    const url = new URL(out);
    expect(`${url.origin}${url.pathname}`).toBe("https://www.worldcrown48.com/review");
    const k = url.searchParams.get("k") ?? "";
    expect(await verifyReviewKey(k, SECRET, Date.now())).toBe(true);
    const exp = reviewKeyExpiryMs(k) ?? 0;
    expect(exp - before).toBeGreaterThanOrEqual(21 * DAY - 5_000);
    expect(exp - before).toBeLessThanOrEqual(21 * DAY + 5_000);
  });

  it("일수 · 다른 주소(미리보기) 를 받는다", () => {
    const out = run(["3", "--base", "https://preview.example.com"]);
    const url = new URL(out);
    expect(url.origin).toBe("https://preview.example.com");
    const exp = reviewKeyExpiryMs(url.searchParams.get("k") ?? "") ?? 0;
    expect(Math.round((exp - Date.now()) / DAY)).toBe(3);
  });

  it("비밀이 비어 있거나 일수가 이상하면 멈춘다(열쇠를 찍지 않는다)", () => {
    expect(() => run([], "")).toThrow();
    expect(() => run(["0"])).toThrow();
    expect(() => run(["abc"])).toThrow();
  });
});
