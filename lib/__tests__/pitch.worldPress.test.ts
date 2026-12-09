/**
 * PRESS-1 PR 3 — 홈 WORLD PRESS 열 자료 고르기(lib/pitch/worldPress.ts selectWorldPress · 지시서 3-11 · 결정 D).
 * 발행된 외신 종합 기사 최신 3장 · 분야 탭으로 거름 · 카드 그림 = 기사 사진(작은 사본 먼저).
 */
import { describe, expect, it } from "vitest";
import { WORLD_PRESS_LIMIT, selectWorldPress } from "@/lib/pitch/worldPress";

const ts = (ms: number) => ({ toMillis: () => ms });
const row = (id: string, category: string, ms: number, over: Record<string, unknown> = {}) => ({
  id,
  data: {
    slug: id,
    status: "published",
    origin: "cron_press",
    category,
    title: { ko: `${id} 제목`, en: `${id} title`, es: `${id} título` },
    subhead: { ko: "", en: "", es: "" },
    publishedAt: ts(ms),
    photo: { url: `https://img.test/${id}.jpg`, thumbUrl: `https://img.test/${id}_t.jpg`, author: "A", licenseName: "CC BY 2.0", licenseUrl: "", sourcePageUrl: "", isDefault: true },
    ...over,
  },
});

// loadWorldPress 가 읽어 온 순서 그대로(최신 먼저).
const ROWS = [row("k4", "kpop", 400), row("c3", "creator", 300), row("k2", "kpop", 200), row("k1", "kpop", 100), row("k0", "kpop", 50)];

describe("selectWorldPress", () => {
  it("한 열에 3장", () => {
    expect(WORLD_PRESS_LIMIT).toBe(3);
  });
  it("전체 탭 = 모든 분야의 최신 3장", () => {
    expect(selectWorldPress(ROWS, null).map((a) => a.slug)).toEqual(["k4", "c3", "k2"]);
  });
  it("분야 탭으로 거른다 — 카테고리 id 는 대문자, 기사 칸은 소문자", () => {
    expect(selectWorldPress(ROWS, "KPOP").map((a) => a.slug)).toEqual(["k4", "k2", "k1"]);
    expect(selectWorldPress(ROWS, "CREATOR").map((a) => a.slug)).toEqual(["c3"]);
    expect(selectWorldPress(ROWS, "KDRAMA")).toEqual([]);
  });
  it("카드 그림 = 작은 사본 → 없으면 지면용 → 사진 없으면 null", () => {
    const rows = [
      row("a", "kpop", 3),
      row("b", "kpop", 2, { photo: { url: "https://img.test/b.jpg", author: "", licenseName: "CC0", licenseUrl: "", sourcePageUrl: "", isDefault: true } }),
      row("c", "kpop", 1, { photo: undefined }),
    ];
    expect(selectWorldPress(rows, null).map((a) => a.thumb)).toEqual(["https://img.test/a_t.jpg", "https://img.test/b.jpg", null]);
  });
  it("홈 기사 모양 — 제목 3언어 · 발행 시각 · 외신 표지", () => {
    expect(selectWorldPress([ROWS[0]], null)[0]).toMatchObject({
      slug: "k4",
      title: { ko: "k4 제목", en: "k4 title", es: "k4 título" },
      publishedAtMs: 400,
      tournamentId: null,
      category: "kpop",
      isPress: true,
    });
  });
  it("외신이 아닌 기사 · 발행 전 기사가 섞여 와도 뺀다", () => {
    const rows = [row("w", "kpop", 9, { origin: "cron_weekly" }), row("d", "kpop", 8, { status: "draft" }), row("ok", "kpop", 7)];
    expect(selectWorldPress(rows, null).map((a) => a.slug)).toEqual(["ok"]);
  });
});
