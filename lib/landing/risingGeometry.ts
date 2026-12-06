/**
 * 1번 "떠오르는 매치" 무대의 자리 값 (LANDING-1 §4-5) — 클로드 디자인 확정 시안 `Main.dc.html` 의 숫자.
 * 단위 px, 무대(1440×800) 기준. 키프레임 · 겹 순서는 components/landing/RisingMatch.module.css.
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
  perMatchS: 8,
  cycleS: 32,
} as const;

export interface ImagePos {
  left: number;
  top: number;
  width: number;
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

/** n번째(1부터) 매치가 등장하는 시각(초). */
export function matchDelayS(order: number): number {
  return (order - 1) * STAGE.perMatchS;
}

/** 작은 그림 4장의 left — 150 폭, 10 간격. */
export function thumbLeft(index: number): number {
  return 682 + index * 160;
}
