// STAGE-EDGE-FADE-LAB (대표 2026-12-29) — 사진 끝을 부드럽게: 값 계산.
import { describe, expect, it } from "vitest";
import {
  EDGE_FADE_PCTS,
  EDGE_FADE_PHOTOS,
  EDGE_LAB_BLUR_PX,
  EDGE_LAB_BRIGHTNESS,
  edgeFadeCells,
  edgeFadeMask,
  edgeFadePx,
  fadeSides,
  photoRect,
} from "@/lib/arena/stageEdgeFadeLab";

describe("사진 끝을 부드럽게 — 값", () => {
  it("값 = 안 함 · 3% · 6% · 10% · 흐린 배경은 밝기 0.85 · 흐림 9px 고정", () => {
    expect(EDGE_FADE_PCTS).toEqual([0, 3, 6, 10]);
    expect(EDGE_LAB_BRIGHTNESS).toBe(0.85);
    expect(EDGE_LAB_BLUR_PX).toBe(9);
  });

  it("사진 = 리브 · 이안 · 가로 사진(미나미) · 정사각형에 가까운 사진(이한결)", () => {
    expect(EDGE_FADE_PHOTOS.map((p) => p.contestantId)).toEqual([
      "ePfZcwTnBhJdITlt9lni",
      "BCunoMNPkKAi7c7LgWom",
      "HQdP0Ehh5trD0iEFWoD3",
      "PgcEWrDtgGxgYmkB0Ks9",
    ]);
  });

  it("맞닿는 쪽: 세로 사진 = 왼쪽·오른쪽 · 가로 사진 = 위·아래 · 딱 정사각형 = 없음", () => {
    expect(fadeSides(640, 1136)).toBe("x");
    expect(fadeSides(1280, 1600)).toBe("x");
    expect(fadeSides(1600, 1068)).toBe("y");
    expect(fadeSides(777, 777)).toBe("none");
  });

  it("칸 안에 사진이 차지하는 크기(자르지 않음)", () => {
    expect(photoRect(544, 640, 1136)).toEqual({ width: 306.5, height: 544 });
    expect(photoRect(544, 1600, 1068)).toEqual({ width: 544, height: 363.1 });
    expect(photoRect(177, 777, 777)).toEqual({ width: 177, height: 177 });
  });

  it("부드럽게 하는 너비 = 칸 너비의 % (소수 한 자리)", () => {
    expect(edgeFadePx(544, 3)).toBe(16.3);
    expect(edgeFadePx(544, 10)).toBe(54.4);
    expect(edgeFadePx(177, 6)).toBe(10.6);
    expect(edgeFadePx(177, 0)).toBe(0);
  });

  it("마스크 = 맞닿는 쪽 두 끝만 투명해지는 줄무늬 · 0% 와 맞닿는 쪽 없음은 마스크 없음", () => {
    expect(edgeFadeMask(544, 3, "x")).toBe(
      "linear-gradient(to right, transparent 0px, black 16.3px, black calc(100% - 16.3px), transparent 100%)",
    );
    expect(edgeFadeMask(177, 10, "y")).toBe(
      "linear-gradient(to bottom, transparent 0px, black 17.7px, black calc(100% - 17.7px), transparent 100%)",
    );
    expect(edgeFadeMask(544, 0, "x")).toBeUndefined();
    expect(edgeFadeMask(544, 6, "none")).toBeUndefined();
  });

  it("사진 한 장 = 컴퓨터 544 칸 4 + 휴대폰 177 칸 4 · 값 글자", () => {
    const cells = edgeFadeCells();
    expect(cells).toHaveLength(8);
    expect(cells.filter((c) => c.box === 544).map((c) => c.pct)).toEqual([0, 3, 6, 10]);
    expect(cells.filter((c) => c.box === 177).map((c) => c.pct)).toEqual([0, 3, 6, 10]);
    expect(cells[0].label).toBe("부드럽게 하지 않음 (지금) · 밝기 0.85 · 흐림 9px");
    expect(cells[1].label).toBe("사진 끝 부드럽게 3% (16.3px) · 밝기 0.85 · 흐림 9px");
    expect(cells[7].label).toBe("사진 끝 부드럽게 10% (17.7px) · 밝기 0.85 · 흐림 9px");
  });
});
