/**
 * 2번 "영화관 스크린" 자리 계산 (LANDING-1 §4-6 · PR B) — 클로드 디자인 확정 시안 `Cinema.dc.html` 의 숫자.
 *
 * 스크린이 원기둥 안쪽 벽에 46° 간격으로 붙어 있다. 이웃 스크린 사이는 20px 띄운다(대표 2026-12-30 · 원장 D-188 —
 * 2026-12-05 "끝이 이어지게"가 일부 바뀜 · 겹치면 불합격은 그대로). 각도 · 크기 · 원근은 두고 반지름만 틈에서 구한다
 * (틈 0 이면 시안 값 683) — 정면 스크린의 자리와 크기는 그대로다. 휴대폰은 장면을 통째로 줄여 틈도 같은 비율. 흐름 값 `o` 가 1 늘면 한 칸 돈다.
 * 스크린 수 = 대표 매치 수 × 2 — 매치마다 두 번 놓인다(`i % 매치 수` · 4개 8장 · 5개 10장 · LANDING-PERF-1).
 * 8 × 46° = 368° 라 지금도 한 바퀴가 딱 맞지 않고 가려진 뒤쪽에서 넘어간다 — 장수를 늘려도 보이는 모양은 같다.
 */
const RAD = Math.PI / 180;
const W = 580;
const STEP_DEG = 46;
const GAP = 20;
const HALF = (STEP_DEG / 2) * RAD;

export const CINEMA = {
  w: W,
  h: 326,
  stepDeg: STEP_DEG,
  /** 이웃 스크린 끝과 끝 사이(px). */
  gap: GAP,
  /** 2 · (R·tan23° − w/2) · cos23° = gap 을 R 로 푼 값(약 709). */
  radius: (W / 2 + GAP / 2 / Math.cos(HALF)) / Math.tan(HALF),
  perspective: 1100,
  /** 커서가 없을 때 천천히 흐르는 빠르기(칸/초). */
  idleSpeed: 0.07,
  /** 커서가 가운데에서 이만큼(전체 너비의 비율) 안쪽이면 멈춘다. */
  deadZone: 0.1,
  speedGain: 3.2,
  /** 가운데에서 이 칸 수까지 또렷하고, 그 뒤 fadeSpan 칸에 걸쳐 사라진다. */
  fadeFrom: 2.0,
  fadeSpan: 0.3,
  /** 빠르기가 이 값(칸/초) 아래로 내려앉고 목표가 0 이면 0 으로 못 박는다 — 프레임 반복이 실제로 멈추게(추가 지시 1 B-1). */
  restSpeed: 0.0005,
} as const;

/** 스크린 수 = 대표 매치 수 × 2. */
export function screenCount(matchCount: number): number {
  return matchCount * 2;
}

export interface ScreenPose {
  /** 가운데에서 몇 칸 떨어졌나(−n/2 이상 n/2 미만 · 오른쪽이 +). */
  u: number;
  x: number;
  z: number;
  /** rotateY 각도(도). */
  rotY: number;
  opacity: number;
  zIndex: number;
  brightness: number;
}

/** 모두 n장 중 i번째(0부터) 스크린의 자리. 시안 renderVals 그대로(시안은 n = 8). */
export function screenPose(i: number, o: number, n: number): ScreenPose {
  const u = ((((i - o) % n) + n + n / 2) % n) - n / 2;
  const a = Math.abs(u);
  const phi = u * CINEMA.stepDeg * RAD;
  return {
    u,
    x: CINEMA.radius * Math.sin(phi),
    z: CINEMA.radius * (1 - Math.cos(phi)),
    rotY: -u * CINEMA.stepDeg,
    opacity: a < CINEMA.fadeFrom ? 1 : Math.max(0, 1 - (a - CINEMA.fadeFrom) / CINEMA.fadeSpan),
    zIndex: 100 + Math.round(a * 10),
    brightness: Math.max(0.6, 1 - 0.18 * a),
  };
}

/** CSS transform 글자 — 시안과 같은 자릿수. */
export function screenTransform(p: ScreenPose): string {
  return `translate3d(${p.x.toFixed(1)}px,0,${p.z.toFixed(1)}px) rotateY(${p.rotY.toFixed(2)}deg)`;
}

/** 스크린 왼쪽 · 오른쪽 끝이 놓이는 자리(위에서 내려다본 x · z). 이웃과의 틈을 시험이 본다. */
export function screenEdges(p: ScreenPose): { left: { x: number; z: number }; right: { x: number; z: number } } {
  const a = p.rotY * RAD;
  const dx = (CINEMA.w / 2) * Math.cos(a);
  const dz = -(CINEMA.w / 2) * Math.sin(a);
  return { left: { x: p.x - dx, z: p.z - dz }, right: { x: p.x + dx, z: p.z + dz } };
}

/** 커서 자리 p(가운데 0 · 왼쪽 끝 −0.5 · 오른쪽 끝 0.5) → 목표 빠르기(칸/초). 시안 onMove 그대로. */
export function speedFromPointer(p: number): number {
  const d = Math.abs(p);
  if (d < CINEMA.deadZone) return 0;
  return (p < 0 ? -1 : 1) * (d - CINEMA.deadZone) * CINEMA.speedGain;
}

/** 지금 빠르기가 목표를 부드럽게 따라간다. 시안 tick 그대로. */
export function easeSpeed(current: number, target: number, dtS: number): number {
  return current + (target - current) * Math.min(1, dtS * 4);
}

/** easeSpeed + 목표가 0 이고 아주 작아지면 0 — easeSpeed 는 0 에 끝없이 가까워지기만 하므로. */
export function settleSpeed(current: number, target: number, dtS: number): number {
  const next = easeSpeed(current, target, dtS);
  return target === 0 && Math.abs(next) < CINEMA.restSpeed ? 0 : next;
}

/** 프레임 반복이 필요한가 — 실제로 움직이거나 움직일 참일 때만. 끄는 동안은 손가락 이벤트가 직접 그린다. */
export function flowNeedsFrames(s: { cur: number; target: number; dragging: boolean; visible: boolean }): boolean {
  if (!s.visible || s.dragging) return false;
  return s.cur !== 0 || s.target !== 0;
}

/** 손가락으로 dxPx 만큼 끌었을 때 흐름 값이 바뀌는 양 — 화면에 보이는 스크린 한 장 너비(580 × 배율) = 한 칸. */
export function dragOffsetDelta(dxPx: number, scale: number): number {
  return -dxPx / (CINEMA.w * scale);
}
