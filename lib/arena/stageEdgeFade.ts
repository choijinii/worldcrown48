/**
 * STAGE-EDGE-FADE (대표 2026-12-29) — 이미지 대회 무대 "사진 끝을 부드럽게".
 *
 * 의도: 사진과 흐린 배경 사이의 곧은 선이 눈에 띄지 않게 한다. 사진이 흐린 배경과 맞닿는 쪽 끝
 * (세로 사진 = 왼쪽·오른쪽, 가로 사진 = 위·아래)만 끝으로 갈수록 서서히 투명해지고, 맞닿지 않는 쪽은 그대로 둔다.
 * 숫자: 부드럽게 하는 너비 = 칸 너비의 6% (비교 시험 페이지 /admin/lab/stage-blur 에서 고름 · 매치 두 칸 · 결승 세 칸 같음).
 * 실제 그리기는 components/arena/stage.module.css (.poster img.stillFit[data-fade]) — 6% 는 거기 6cqw 와 같은 값이다.
 * 이 파일이 정하지 않는 것: 흐린 배경 값(밝기 0.85 · 흐림 9px — stage.module.css) · 영상 대회 무대(손대지 않음).
 */

export const STAGE_EDGE_FADE_PCT = 6;

export type FadeSides = "x" | "y" | "none";

/** 사진이 흐린 배경과 맞닿는 쪽: 세로 사진 = 왼쪽·오른쪽(x) · 가로 사진 = 위·아래(y) · 딱 정사각형 · 크기 모름 = 없음. */
export function stillFadeSides(width: number, height: number): FadeSides {
  if (!(width > 0) || !(height > 0)) return "none";
  if (width < height) return "x";
  if (width > height) return "y";
  return "none";
}
