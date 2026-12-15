/**
 * NEWS-9 — 기사 첫 사진의 자리(원장 · 지시서 §1 · 대표 2026-12-15 11:18 자동 기본 = 오른쪽).
 */
import { describe, expect, it } from "vitest";
import { carryPlacement, isPortrait, parsePlacement, photoPlacement } from "@/lib/news/articlePhoto";
import type { ArticlePhoto } from "@/lib/news/articleDoc";

const p = (over: Partial<ArticlePhoto> = {}): ArticlePhoto => ({
  url: "https://example.com/a.jpg",
  author: "",
  licenseName: "",
  licenseUrl: "",
  sourcePageUrl: "",
  isDefault: false,
  ...over,
});

describe("photoPlacement", () => {
  it("대표가 고른 값이 먼저다", () => {
    expect(photoPlacement(p({ placement: "left", width: 800, height: 1200 }))).toBe("left");
    expect(photoPlacement(p({ placement: "center", width: 800, height: 1200 }))).toBe("center");
    expect(photoPlacement(p({ placement: "right", width: 1600, height: 900 }))).toBe("right");
  });
  it("고르지 않았으면 세로 = 오른쪽 · 가로 · 정사각 = 가운데", () => {
    expect(photoPlacement(p({ width: 1080, height: 1350 }))).toBe("right");
    expect(photoPlacement(p({ width: 1600, height: 900 }))).toBe("center");
    expect(photoPlacement(p({ width: 1000, height: 1000 }))).toBe("center");
  });
  it("저장된 폭 · 높이가 없으면 브라우저가 잰 값 · 그것도 없으면 가운데", () => {
    expect(photoPlacement(p(), { width: 600, height: 900 })).toBe("right");
    expect(photoPlacement(p())).toBe("center");
    expect(photoPlacement(p({ width: 0, height: 900 }))).toBe("center");
  });
  it("사진이 없으면 가운데(그리지 않음)", () => {
    expect(photoPlacement(null)).toBe("center");
  });
  it("틀린 고른 값은 없는 것으로 본다", () => {
    expect(photoPlacement(p({ placement: "top" as never, width: 600, height: 900 }))).toBe("right");
  });
});

describe("isPortrait · parsePlacement", () => {
  it("높이가 폭보다 길면 세로", () => {
    expect(isPortrait({ width: 3, height: 4 })).toBe(true);
    expect(isPortrait({ width: 4, height: 4 })).toBe(false);
    expect(isPortrait(null)).toBe(false);
  });
  it("세 값만 받는다", () => {
    expect(parsePlacement("left")).toBe("left");
    expect(parsePlacement("right")).toBe("right");
    expect(parsePlacement("center")).toBe("center");
    expect(parsePlacement("middle")).toBeNull();
    expect(parsePlacement(undefined)).toBeNull();
  });
});

describe("carryPlacement — 사진이 바뀌어도 대표가 고른 자리는 남는다", () => {
  it("옛 사진에 고른 자리가 있으면 새 사진에 옮긴다", () => {
    expect(carryPlacement(p({ placement: "left" }), p({ url: "https://example.com/b.jpg", width: 1600, height: 900 })).placement).toBe("left");
  });
  it("고른 적이 없으면 새 사진 모양으로 다시 정한다(자리 칸을 만들지 않는다)", () => {
    const next = carryPlacement(p({ width: 1600, height: 900 }), p({ url: "https://example.com/b.jpg", width: 600, height: 900 }));
    expect(next).not.toHaveProperty("placement");
    expect(photoPlacement(next)).toBe("right");
    expect(carryPlacement(null, p()).placement).toBeUndefined();
  });
});
