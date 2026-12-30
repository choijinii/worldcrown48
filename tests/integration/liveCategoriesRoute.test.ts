/**
 * CELEB-1A 통합 — GET /api/categories/live (서랍 CELEB 줄의 자료).
 *
 * Firestore 의 getDocs 만 바꿔 끼우고 경로 · 문서 검사 · 거르기 · 머리글은 진짜를 돈다.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getDocs = vi.hoisted(() => vi.fn());
vi.mock("firebase/firestore", () => ({ collection: vi.fn(), getDocs }));
vi.mock("@/lib/firebase", () => ({ getDb: vi.fn() }));

import { GET } from "@/app/api/categories/live/route";

const docs = (celeb: string) => ({
  docs: [
    ["CELEB", { name: { ko: "셀럽", en: "CELEB", es: "CELEB" }, status: celeb, phase: 1, order: 3 }],
    ["KPOP", { name: { ko: "K-POP", en: "K-POP", es: "K-POP" }, status: "live", phase: 1, order: 1 }],
    ["BROKEN", { status: "live" }],
  ].map(([id, data]) => ({ id, data: () => data })),
});

beforeEach(() => {
  getDocs.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("GET /api/categories/live", () => {
  it("공개 카테고리만 · 깨진 문서는 건너뜀 · CDN 이 짧게 캐시(서랍을 열 때마다 Firestore 를 읽지 않는다)", async () => {
    getDocs.mockResolvedValue(docs("scheduled"));
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ live: ["KPOP"] });
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=0, s-maxage=30");
  });

  it("공개로 바꾸면 다음 응답에 들어온다(경로가 답을 붙잡아 두지 않는다)", async () => {
    getDocs.mockResolvedValueOnce(docs("scheduled")).mockResolvedValueOnce(docs("live"));
    expect(await (await GET()).json()).toEqual({ live: ["KPOP"] });
    expect(await (await GET()).json()).toEqual({ live: ["KPOP", "CELEB"] });
  });

  it("읽기 실패 → 503 · 빈 목록 · 캐시하지 않는다", async () => {
    getDocs.mockRejectedValue(new Error("firestore down"));
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ live: [] });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
