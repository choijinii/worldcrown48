/**
 * STAGE-EDGE-FADE-LAB (대표 2026-12-29) — "사진 끝을 부드럽게" 비교 줄(관리자 전용 비교 시험 페이지 /admin/lab/stage-blur).
 *
 * 의도: 사진과 흐린 배경 사이의 곧은 선이 눈에 띄지 않게 한다. 사진이 흐린 배경과 맞닿는 쪽 끝
 * (세로 사진 = 왼쪽·오른쪽, 가로 사진 = 위·아래)만 끝으로 갈수록 서서히 투명해지게 하고, 맞닿지 않는 쪽은 그대로 둔다.
 * 숫자: 부드럽게 하는 너비 = 칸 너비의 0%(지금) · 3% · 6% · 10% · 흐린 배경은 밝기 0.85 · 흐림 9px 고정(2026-12-27 고른 값).
 * 이 파일이 정하지 않는 것: 실서비스 무대 값 — 대표가 6% 를 골라 무대에 넣었다(2026-12-29 · lib/arena/stageEdgeFade.ts · components/arena/stage.module.css).
 */

export const EDGE_FADE_PCTS = [0, 3, 6, 10] as const;
export const EDGE_LAB_BRIGHTNESS = 0.85;
export const EDGE_LAB_BLUR_PX = 9;
export const EDGE_LAB_BOXES = [544, 177] as const;

/** 라이징 스타 대회(wnOUAYRlSph66q9ihguH) 엔트리 — 리브 640×1136 · 이안 1200×1600 · 미나미 1600×1068 · 이한결 1280×1600. */
export const EDGE_FADE_PHOTOS: readonly { key: string; contestantId: string; title: string }[] = [
  { key: "liv", contestantId: "ePfZcwTnBhJdITlt9lni", title: "리브(리센느)" },
  { key: "ian", contestantId: "BCunoMNPkKAi7c7LgWom", title: "이안(하츠투하츠)" },
  { key: "landscape", contestantId: "HQdP0Ehh5trD0iEFWoD3", title: "가로 사진" },
  { key: "nearSquare", contestantId: "PgcEWrDtgGxgYmkB0Ks9", title: "정사각형에 가까운 사진" },
];

export type FadeSides = "x" | "y" | "none";

const round1 = (n: number) => Math.round(n * 10) / 10;

/** 사진이 흐린 배경과 맞닿는 쪽: 세로 사진 = 왼쪽·오른쪽(x) · 가로 사진 = 위·아래(y) · 딱 정사각형 = 없음. */
export function fadeSides(width: number, height: number): FadeSides {
  if (width < height) return "x";
  if (width > height) return "y";
  return "none";
}

/** 정사각형 칸 안에서 사진이 차지하는 크기(통째로 · 자르지 않음 = object-fit contain 과 같음). */
export function photoRect(box: number, width: number, height: number): { width: number; height: number } {
  const s = Math.min(box / width, box / height);
  return { width: round1(width * s), height: round1(height * s) };
}

/** 부드럽게 하는 너비(px) = 칸 너비의 pct %. */
export function edgeFadePx(box: number, pct: number): number {
  return round1((box * pct) / 100);
}

/** 앞 사진에 씌울 마스크 — 맞닿는 쪽 두 끝만 투명해진다. 0% · 맞닿는 쪽 없음 = 마스크 없음. */
export function edgeFadeMask(box: number, pct: number, sides: FadeSides): string | undefined {
  const px = edgeFadePx(box, pct);
  if (px <= 0 || sides === "none") return undefined;
  const dir = sides === "x" ? "to right" : "to bottom";
  return `linear-gradient(${dir}, transparent 0px, black ${px}px, black calc(100% - ${px}px), transparent 100%)`;
}

export type EdgeFadeCell = { box: number; pct: number; label: string };

/** 사진 한 장에 그릴 칸: 컴퓨터 544 · 휴대폰 177 칸마다 값 넷. */
export function edgeFadeCells(): EdgeFadeCell[] {
  const tail = `밝기 ${EDGE_LAB_BRIGHTNESS} · 흐림 ${EDGE_LAB_BLUR_PX}px`;
  return EDGE_LAB_BOXES.flatMap((box) =>
    EDGE_FADE_PCTS.map((pct) => ({
      box,
      pct,
      label: pct === 0 ? `부드럽게 하지 않음 (지금) · ${tail}` : `사진 끝 부드럽게 ${pct}% (${edgeFadePx(box, pct)}px) · ${tail}`,
    })),
  );
}
