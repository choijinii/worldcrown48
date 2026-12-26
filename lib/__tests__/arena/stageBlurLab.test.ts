/**
 * STAGE-BLUR-LAB (대표 2026-12-27) — 이미지 대회 무대 흐린 배경 수치 비교 시험 페이지의 칸 목록.
 * 의도: 흐린 배경은 빈 곳을 메우는 것 — 원본 사진과 경계가 눈에 띄지 않게 이어져 보이는 값을 대표가 눈으로 고른다.
 */
import { describe, expect, it } from "vitest";
import {
  LAB_BRIGHTNESS,
  LAB_DESKTOP_BOX,
  LAB_PHONE_BOX,
  LAB_PHOTOS,
  labCells,
  labFilter,
  proportionalBlurPx,
} from "@/lib/arena/stageBlurLab";

describe("stageBlurLab", () => {
  it("밝기 네 가지 · 칸 크기 둘 · 사진 셋(세로 · 가로 · 정사각형에 가까운)", () => {
    expect(LAB_BRIGHTNESS).toEqual([0.85, 0.9, 0.95, 1.0]);
    expect(LAB_DESKTOP_BOX).toBe(544);
    expect(LAB_PHONE_BOX).toBe(177);
    expect(LAB_PHOTOS.map((p) => p.kind)).toEqual(["portrait", "landscape", "nearSquare"]);
  });

  it("칸 비례 흐림 = 컴퓨터 544 칸에서 9px · 휴대폰 177 칸에서 약 3px(2.9)", () => {
    expect(proportionalBlurPx(544)).toBe(9);
    expect(proportionalBlurPx(177)).toBe(2.9);
  });

  it("필터 글자는 무대와 같은 모양(blur → brightness)", () => {
    expect(labFilter(9, 0.85)).toBe("blur(9px) brightness(0.85)");
    expect(labFilter(2.9, 1)).toBe("blur(2.9px) brightness(1)");
  });

  it("컴퓨터 칸은 밝기마다 하나(고정 9px = 칸 비례 9px) · 휴대폰 칸은 밝기마다 고정 · 비례 둘", () => {
    const cells = labCells();
    const desk = cells.filter((c) => c.box === 544);
    const phone = cells.filter((c) => c.box === 177);
    expect(desk).toHaveLength(4);
    expect(desk.every((c) => c.blurPx === 9 && c.mode === "same")).toBe(true);
    expect(phone).toHaveLength(8);
    expect(phone.filter((c) => c.mode === "fixed").every((c) => c.blurPx === 9)).toBe(true);
    expect(phone.filter((c) => c.mode === "proportional").every((c) => c.blurPx === 2.9)).toBe(true);
  });

  it("칸마다 밝기 · 흐림 값 글자", () => {
    const cells = labCells();
    expect(cells.find((c) => c.box === 544 && c.brightness === 0.85)?.label).toBe("밝기 0.85 · 흐림 9px (고정 = 칸 비례)");
    expect(cells.find((c) => c.box === 177 && c.mode === "fixed" && c.brightness === 1)?.label).toBe("밝기 1.0 · 흐림 9px (고정)");
    expect(cells.find((c) => c.box === 177 && c.mode === "proportional" && c.brightness === 0.9)?.label).toBe(
      "밝기 0.9 · 흐림 2.9px (칸 비례)",
    );
  });
});
