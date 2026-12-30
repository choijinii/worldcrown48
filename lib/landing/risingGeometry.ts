/**
 * 1번 "떠오르는 매치" 무대의 자리 값 (LANDING-1 §4-5) — 클로드 디자인 확정 시안 `Main.dc.html` 의 숫자.
 * 단위 px, 무대(1440×800) 기준. 키프레임(한 매치 8초 기준) · 겹 순서는 components/landing/RisingMatch.module.css.
 */
import type { LandingGeo } from "@/lib/landing/matches";

export const STAGE = {
  w: 1440,
  h: 800,
  /** 배경 틀 — 엔트리 겹도 같은 틀을 기준으로 놓인다. */
  panel: { l: 80, t: 230, w: 1280, h: 430 },
  /** 배경 반쪽 창 너비. 두 창이 가운데 160 겹친다(오른쪽 창이 왼쪽 22% 를 스며들게 가림). */
  half: 720,
  rightHalfLeft: 560,
  /** 엔트리 창(틀 기준). 틀 위로 올라오도록 top 이 음수다. */
  entry: { w: 800, h: 690, top: -260, leftA: -80, leftB: 560 },
  /** 한 매치 8초(들어오기 약 2초 · 멈춤 · 사라지기 약 0.8초). 한 바퀴는 cycleS(매치 수). */
  perMatchS: 8,
  /** 작은 그림 150×84 · 위 612 · 간격 10 · 줄의 오른쪽 끝 1312(추가 지시 1 B-4). */
  thumb: { w: 150, h: 84, top: 612, gap: 10, right: 1312 },
  /** [참가하기] 버튼 320×56. 자리는 pickBottom() — 아랫변이 작은 그림 줄 아랫변과 같다(원장 D-188). */
  pick: { left: 128, w: 320, h: 56 },
  /** 제목 아래 끝과 버튼 위 사이 — 자리를 내리기 전 한 줄 제목의 간격 그대로(D-188). */
  captionGap: 69,
} as const;

/** 한 바퀴 길이(초) = 매치 수 × 8 (LANDING-PERF-1 — 4개 32초 · 5개 40초). */
export function cycleS(matchCount: number): number {
  return matchCount * STAGE.perMatchS;
}

export interface ImagePos {
  left: number;
  top: number;
  width: number;
}

/** [참가하기] 의 CSS bottom(무대 아래에서부터) — 버튼 아랫변 = 작은 그림 줄 아랫변(대표 2026-12-30 · D-188). */
export function pickBottom(): number {
  return STAGE.h - (STAGE.thumb.top + STAGE.thumb.h);
}

/** 번호 · 제목 묶음의 CSS bottom — 버튼 위로 늘 같은 간격. 아래를 기준으로 놓아 제목 줄이 늘면 위로 자란다(D-188). */
export function captionBottom(): number {
  return pickBottom() + STAGE.pick.h + STAGE.captionGap;
}

/** 배경 그림 — 반쪽 창 안에서 geo 값 그대로. */
export function backdropImagePos(geo: LandingGeo): ImagePos {
  return { left: geo.l, top: geo.t, width: geo.w };
}

/** 엔트리 그림 — 엔트리 창이 반쪽 창보다 왼쪽 80(A) · 위 260 만큼 넓으므로 그만큼 밀어 배경과 같은 자리에 겹친다. */
export function entryImagePos(geo: LandingGeo, side: "A" | "B"): ImagePos {
  return {
    left: geo.l + (side === "A" ? -STAGE.entry.leftA : 0),
    top: geo.t - STAGE.entry.top,
    width: geo.w,
  };
}

/** 작은 그림 index번째(0부터 · 모두 count장)의 left — 크기 · 간격은 그대로, 오른쪽 끝 1312 를 지키고
 *  장수가 늘면 줄이 왼쪽으로 길어진다(4장 682 부터 · 5장 522 부터 · 대표 2026-12-13). */
export function thumbLeft(index: number, count: number): number {
  const { w, gap, right } = STAGE.thumb;
  return right - (count * w + (count - 1) * gap) + index * (w + gap);
}
