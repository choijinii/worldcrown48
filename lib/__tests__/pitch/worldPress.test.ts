/**
 * PITCH-2 PR A · 추가 지시 ① — WORLD PRESS 열은 loadWorldPress 하나로만 읽는다.
 * PRESS-1 PR 3 부터 발행된 외신 기사를 읽는다(고르는 규칙 시험 = lib/__tests__/pitch.worldPress.test.ts) — 읽지 못하면 빈 목록.
 * TIOZ.AI 띠는 상수로 켠다(TIOZ-BAND-ON · 대표 2026-11-24 — 글자만 · 링크는 소개 페이지 뒤).
 *
 * 이 시험은 실제 Firestore 에 닿지 않는다 — 읽는 함수(getDocs)를 흉내로 바꿔 둔다.
 * (2026-12-09 · 옛 시험은 "여기는 Firestore 없음"에 기대어, Firebase 설정값이 들어 있는 자동 검사에서는
 *  실서비스의 발행 기사를 읽어 와 실패했다.)
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getDocs = vi.hoisted(() => vi.fn());

vi.mock("@/lib/firebase", () => ({ getDb: () => ({}) }));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(() => ({})),
  query: vi.fn(() => ({})),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  getDocs,
}));

import { loadWorldPress, WORLD_PRESS_MEDIA_NAME } from "@/lib/pitch/worldPress";
import { TIOZ_BAND_ENABLED } from "@/lib/pitch/tiozBand";

const doc = (id: string, category: string) => ({
  id,
  data: () => ({
    status: "published",
    origin: "cron_press",
    slug: id,
    category,
    title: { ko: "제목", en: "Title", es: "Título" },
    subhead: { ko: "", en: "", es: "" },
    publishedAt: 1_000,
    photo: { url: "https://example.com/full.jpg", thumbUrl: "https://example.com/thumb.jpg" },
  }),
});

describe("loadWorldPress", () => {
  beforeEach(() => {
    getDocs.mockReset();
  });

  it.each([null, "KPOP", "CREATOR"])("탭 %s → 읽지 못하면 오류 없이 빈 목록", async (cat) => {
    getDocs.mockRejectedValue(new Error("unavailable"));
    await expect(loadWorldPress(cat)).resolves.toEqual([]);
    expect(getDocs).toHaveBeenCalledTimes(1);
  });

  it("발행된 외신 기사가 없으면 빈 목록", async () => {
    getDocs.mockResolvedValue({ docs: [] });
    await expect(loadWorldPress(null)).resolves.toEqual([]);
  });

  it("읽어 온 외신 기사를 카드로 돌려준다 — 분야 탭으로 거르고 작은 사진 먼저", async () => {
    getDocs.mockResolvedValue({ docs: [doc("a", "kpop"), doc("b", "creator")] });
    const all = await loadWorldPress(null);
    expect(all.map((a) => a.slug)).toEqual(["a", "b"]);
    expect(all[0]).toMatchObject({ isPress: true, thumb: "https://example.com/thumb.jpg", tournamentId: null });
    const creator = await loadWorldPress("CREATOR");
    expect(creator.map((a) => a.slug)).toEqual(["b"]);
  });

  it("매체 이름 = TIOZ(대표 11/18 · 3언어 공통)", () => {
    expect(WORLD_PRESS_MEDIA_NAME).toBe("TIOZ");
  });
});

describe("TIOZ.AI 띠", () => {
  it("켜짐(상수 · 환경변수 아님 · 대표 2026-11-24)", () => {
    expect(TIOZ_BAND_ENABLED).toBe(true);
  });
});
