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
