/**
 * STAGE-BLUR-LAB (대표 2026-12-27) — 이미지 대회 무대 흐린 배경 수치를 눈으로 고르는 관리자 전용 비교 시험 페이지.
 *
 * 의도: 흐린 배경은 사진이 안 덮는 빈 곳을 메우는 것이다. 목표는 원본 사진과 배경의 경계가 눈에 띄지 않게,
 * 원본과 이어진 배경처럼 보이는 것(경계를 뚜렷하게 하려는 게 아니다).
 * 숫자: 밝기 0.85 · 0.9 · 0.95 · 1.0 · 흐림 = 고정 9px, 또는 칸 크기에 비례(컴퓨터 544 칸 9px → 휴대폰 177 칸 약 3px).
 * 이 파일이 정하지 않는 것: 실서비스 무대 값 — 무대(components/arena/stage.module.css)는 대표가 고른 뒤 따로 바꾼다.
 */

export const LAB_BRIGHTNESS = [0.85, 0.9, 0.95, 1.0] as const;
export const LAB_DESKTOP_BOX = 544;
export const LAB_PHONE_BOX = 177;
export const LAB_BASE_BLUR_PX = 9;

export type LabPhotoKind = "portrait" | "landscape" | "nearSquare";

/** 라이징 스타 대회(wnOUAYRlSph66q9ihguH) 엔트리 — 세로 720×1280 · 가로 1600×1068 · 정사각형에 가까운 1280×1600. */
export const LAB_PHOTOS: readonly { kind: LabPhotoKind; contestantId: string; title: string }[] = [
  { kind: "portrait", contestantId: "P51O2bTlPSsULODCxLZ3", title: "세로 사진" },
  { kind: "landscape", contestantId: "HQdP0Ehh5trD0iEFWoD3", title: "가로 사진" },
  { kind: "nearSquare", contestantId: "PgcEWrDtgGxgYmkB0Ks9", title: "정사각형에 가까운 사진" },
];

/** 컴퓨터 칸 9px 를 기준으로 칸 크기에 비례한 흐림(소수 한 자리). */
export function proportionalBlurPx(box: number): number {
  return Math.round(((LAB_BASE_BLUR_PX * box) / LAB_DESKTOP_BOX) * 10) / 10;
}

/** 무대 .poster img.stillBlur 와 같은 순서의 필터 글자. */
export function labFilter(blurPx: number, brightness: number): string {
  return `blur(${blurPx}px) brightness(${brightness})`;
}

export type LabCell = {
  box: number;
  mode: "same" | "fixed" | "proportional";
  blurPx: number;
  brightness: number;
  label: string;
};

const fmtBrightness = (b: number) => (Number.isInteger(b) ? b.toFixed(1) : String(b));

/** 사진 한 장에 그릴 칸: 컴퓨터 칸 밝기마다 1(고정 = 비례) · 휴대폰 칸 밝기마다 고정 · 비례 2. */
export function labCells(): LabCell[] {
  const cells: LabCell[] = [];
  for (const b of LAB_BRIGHTNESS) {
    cells.push({
      box: LAB_DESKTOP_BOX,
      mode: "same",
      blurPx: LAB_BASE_BLUR_PX,
      brightness: b,
      label: `밝기 ${fmtBrightness(b)} · 흐림 ${LAB_BASE_BLUR_PX}px (고정 = 칸 비례)`,
    });
  }
  const prop = proportionalBlurPx(LAB_PHONE_BOX);
  for (const mode of ["fixed", "proportional"] as const) {
    for (const b of LAB_BRIGHTNESS) {
      const blurPx = mode === "fixed" ? LAB_BASE_BLUR_PX : prop;
      cells.push({
        box: LAB_PHONE_BOX,
        mode,
        blurPx,
        brightness: b,
        label: `밝기 ${fmtBrightness(b)} · 흐림 ${blurPx}px (${mode === "fixed" ? "고정" : "칸 비례"})`,
      });
    }
  }
  return cells;
}
