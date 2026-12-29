import { describe, expect, it, vi } from "vitest";

vi.mock("@anthropic-ai/sdk", () => ({ default: vi.fn() }));
vi.mock("firebase-functions/v2/https", () => ({
  onCall: (_o: unknown, h: unknown) => h,
  HttpsError: class extends Error {
    constructor(public code: string, message: string) {
      super(message);
    }
  },
}));
vi.mock("firebase-functions/params", () => ({ defineSecret: () => ({ value: () => "test-key" }) }));
vi.mock("firebase-functions", () => ({ logger: { info: vi.fn(), error: vi.fn() } }));
vi.mock("../aiQuota", () => ({ consumeAiDailyQuota: vi.fn(async () => {}) }));
vi.mock("../admin", () => ({ adminDb: {} }));

import { parseLookupEntries } from "../lookupOfficialNames";

// ENTRY-NAME-2 — 콜러블이 받는 칸 목록 읽기.
describe("parseLookupEntries", () => {
  it("1~48칸만 받는다", () => {
    expect(() => parseLookupEntries([])).toThrow(/1~48/);
    expect(() => parseLookupEntries(Array.from({ length: 49 }, () => ({ name: "a" })))).toThrow(/1~48/);
    expect(() => parseLookupEntries("x")).toThrow(/1~48/);
  });

  it("이름 출처를 모르면 덮지 않는 쪽(manual)으로 본다 · 글자 길이를 자른다", () => {
    const [a, b] = parseLookupEntries([
      { name: "장리인", nameSource: "ai", affiliation: "IVE", imageSearchKeyword: "IVE Leeseo" },
      { name: "x".repeat(300), nameSource: "hacker" },
    ]);
    expect(a).toEqual({ name: "장리인", affiliation: "IVE", imageSearchKeyword: "IVE Leeseo", videoTitle: "", nameSource: "ai", currentEn: "" });
    expect(b.nameSource).toBe("manual");
    expect(b.name).toHaveLength(100);
  });
});

// 진행 숫자 고침(대표 2026-12-29 · '가') — 편집기가 12칸씩 4번 보낸다. 1분 10번이면 연달아 두 번 채워도(8번) 걸리지 않는다.
import { LOOKUP_RATE_LIMIT, checkLookupRateLimit } from "../lookupOfficialNames";
import { AI_DAILY_LIMIT_BY_KIND } from "../core/aiDailyLimit";

describe("1분 호출 제한 10번", () => {
  it("10번까지 받고 11번째는 거절 · 1분이 지나면 다시 받는다", () => {
    expect(LOOKUP_RATE_LIMIT).toBe(10);
    const t0 = 1_000_000;
    for (let i = 0; i < 10; i++) expect(checkLookupRateLimit("rl-a", t0 + i)).toBe(true);
    expect(checkLookupRateLimit("rl-a", t0 + 10)).toBe(false);
    expect(checkLookupRateLimit("rl-a", t0 + 60_000)).toBe(true);
  });

  it("두 번 채우기(4번 × 2) 는 1분 안에 모두 통과 · 사람마다 따로 센다", () => {
    const t0 = 5_000_000;
    for (let i = 0; i < 8; i++) expect(checkLookupRateLimit("rl-b", t0 + i)).toBe(true);
    expect(checkLookupRateLimit("rl-c", t0)).toBe(true);
  });
});

describe("하루 호출 한도 — 채우기 한 번 = 4번", () => {
  it("lookupOfficialNames 는 하루 200번(= 채우기 50번 · 전과 같은 횟수)", () => {
    expect(AI_DAILY_LIMIT_BY_KIND.lookupOfficialNames).toBe(200);
  });
});
