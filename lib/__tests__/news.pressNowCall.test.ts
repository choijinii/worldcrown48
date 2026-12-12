/**
 * 원장 D-153 — 외신 손 생성 콜러블 요청에 주제 한 줄이 실리는가(뉴스데스크 → generatePressNow).
 * 서버가 주제를 어떻게 쓰는지는 functions/src/__tests__/pressPrompt · pressDraftCore · pressDeskCore 가 본다.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const sent: unknown[] = [];
vi.mock("firebase/functions", () => ({
  httpsCallable: (_fns: unknown, name: string) => async (data: unknown) => {
    sent.push({ name, data });
    return { data: { outcome: "created", slug: "20261212-abcdef" } };
  },
}));
vi.mock("@/lib/firebase", () => ({ getFunctionsInstance: () => ({}), db: {} }));

import { generatePressNow } from "@/lib/news/newsClient";

beforeEach(() => {
  sent.length = 0;
});

describe("generatePressNow — 요청 모양(D-153)", () => {
  it("분야 + 주제 → { categoryId, topic }(앞뒤 빈칸은 지움) · 서버 답을 그대로", async () => {
    const r = await generatePressNow("kpop", "  블랙핑크 서울 공연 ");
    expect(sent).toEqual([{ name: "generatePressNow", data: { categoryId: "kpop", topic: "블랙핑크 서울 공연" } }]);
    expect(r).toEqual({ outcome: "created", slug: "20261212-abcdef" });
  });
  it("주제가 비면 분야만 보낸다(분야 전체)", async () => {
    await generatePressNow("creator", "   ");
    await generatePressNow("creator");
    expect(sent).toEqual([
      { name: "generatePressNow", data: { categoryId: "creator" } },
      { name: "generatePressNow", data: { categoryId: "creator" } },
    ]);
  });
});
