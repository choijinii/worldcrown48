/**
 * LANDING-1 PR B — 2번 "영화관 스크린" 자리 계산 (지시서 §4-6 · §11 유닛: 이웃 스크린 사이 틈).
 * 틈 20 = 대표 2026-12-30(원장 D-188 — 2026-12-05 "끝이 이어지게"가 일부 바뀜).
 * 값 = 클로드 디자인 확정 시안 Cinema.dc.html 의 renderVals · onMove · componentDidMount.
 */
import { describe, expect, it } from "vitest";
import {
  CINEMA,
  dragOffsetDelta,
  easeSpeed,
  flowNeedsFrames,
  screenCount,
  screenEdges,
  screenPose,
  settleSpeed,
  screenTransform,
  speedFromPointer,
} from "@/lib/landing/cinemaGeometry";

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe("CINEMA — 시안 값", () => {
  it("스크린 580×326 · 46° · 원근 1100 은 시안 그대로 · 틈 20 → 반지름 약 709", () => {
    expect(CINEMA).toMatchObject({ w: 580, h: 326, stepDeg: 46, gap: 20, perspective: 1100 });
    expect(CINEMA.radius).toBeCloseTo(708.8, 1);
    expect(CINEMA.idleSpeed).toBe(0.07);
  });
});

describe("screenCount — 스크린 수 = 대표 매치 수 × 2(추가 지시 1 B-2)", () => {
  it("4개 → 8장 · 5개 → 10장", () => {
    expect(screenCount(4)).toBe(8);
    expect(screenCount(5)).toBe(10);
  });
});

describe("screenPose", () => {
  it("o=0 에서 0번 스크린은 정면 한가운데", () => {
    const p = screenPose(0, 0, 8);
    expect(p.u).toBe(0);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.z).toBeCloseTo(0, 6);
    expect(p.rotY).toBeCloseTo(0, 6);
    expect(p.opacity).toBe(1);
    expect(p.zIndex).toBe(100);
    expect(p.brightness).toBe(1);
  });

  it("오른쪽 이웃은 +46° 자리 · 화면 쪽으로 다가오고 · 안쪽을 본다(rotateY -46°)", () => {
    const p = screenPose(1, 0, 8);
    expect(p.u).toBe(1);
    expect(p.x).toBeCloseTo(CINEMA.radius * Math.sin((46 * Math.PI) / 180), 6);
    expect(p.z).toBeCloseTo(CINEMA.radius * (1 - Math.cos((46 * Math.PI) / 180)), 6);
    expect(p.rotY).toBeCloseTo(-46, 6);
    expect(p.zIndex).toBe(110);
    expect(p.brightness).toBeCloseTo(0.82, 6);
  });

  it("u 는 언제나 -4 이상 4 미만 — 한 바퀴(8) 돌면 제자리", () => {
    for (const o of [0, 0.3, 3.99, 4, 7.5, 8, 123.45, -0.2, -9.7]) {
      for (let i = 0; i < 8; i++) {
        const { u } = screenPose(i, o, 8);
        expect(u).toBeGreaterThanOrEqual(-4);
        expect(u).toBeLessThan(4);
      }
    }
    expect(screenPose(3, 8.25, 8).x).toBeCloseTo(screenPose(3, 0.25, 8).x, 6);
    expect(screenPose(3, -7.75, 8).x).toBeCloseTo(screenPose(3, 0.25, 8).x, 6);
  });

  it("10장이면 u 는 -5 이상 5 미만 — 10 돌면 제자리", () => {
    for (const o of [0, 0.3, 4.99, 5, 9.5, 123.45, -0.2]) {
      for (let i = 0; i < 10; i++) {
        const { u } = screenPose(i, o, 10);
        expect(u).toBeGreaterThanOrEqual(-5);
        expect(u).toBeLessThan(5);
      }
    }
    expect(screenPose(3, 10.25, 10).x).toBeCloseTo(screenPose(3, 0.25, 10).x, 6);
  });

  it("보이는 자리(가운데 ±2.3칸)의 모양은 8장이든 10장이든 같다", () => {
    for (const o of [0, 0.4, 1.7]) {
      for (let i = 0; i < 3; i++) {
        const a = screenPose(i, o, 8);
        const b = screenPose(i, o, 10);
        if (Math.abs(a.u) < 2.3) expect(screenTransform(b)).toBe(screenTransform(a));
      }
    }
  });

  it("가운데에서 2칸까지는 또렷 · 2.3칸부터는 안 보임 · 밝기는 0.6 아래로 안 내려감", () => {
    expect(screenPose(2, 0, 8).opacity).toBe(1);
    expect(screenPose(0, -2.15, 8).opacity).toBeCloseTo(0.5, 6);
    expect(screenPose(0, -2.3, 8).opacity).toBeCloseTo(0, 6);
    expect(screenPose(3, 0, 8).opacity).toBe(0);
    expect(screenPose(4, 0, 8).opacity).toBe(0);
    expect(screenPose(3, 0, 8).brightness).toBe(0.6);
  });

  // 보이는 폭(가운데 ±2칸 남짓)은 장수와 상관없이 같다 — 4개면 늘 4개가 다 보이고, 5개면 늘 서로 다른 4개 이상이 보인다.
  it.each([4, 5])("매치 %i개 — 보이는 스크린에 서로 다른 매치가 4개 이상 · 스크린마다 매치가 두 번 놓인다", (m) => {
    const n = screenCount(m);
    for (const o of [0, 0.25, 0.5, 0.75, 1.5, 6.9]) {
      const shown = Array.from({ length: n }, (_, i) => i).filter((i) => screenPose(i, o, n).opacity > 0.5);
      expect(shown.length).toBeGreaterThanOrEqual(4);
      expect(new Set(shown.map((i) => i % m)).size).toBeGreaterThanOrEqual(4);
    }
    const perMatch = Array.from({ length: m }, (_, k) => Array.from({ length: n }, (_, i) => i).filter((i) => i % m === k).length);
    expect(perMatch).toEqual(Array(m).fill(2));
  });
});

describe("이웃 스크린 — 사이가 20px 벌어진다(± 1px · 겹치면 불합격)", () => {
  it.each([
    [8, 0], [8, 0.2], [8, 0.5], [8, 0.77], [8, 3.3], [8, -1.4],
    [4, 0], [4, 0.2], [4, 0.5], [4, 0.77], [4, 3.3], [4, -1.4],
    [10, 0], [10, 0.2], [10, 0.5], [10, 0.77], [10, 3.3], [10, -1.4],
  ])("%i장 · o=%f", (n, o) => {
    // 보이는 스크린(가운데 ±2.3칸) 이웃끼리만 본다 — 뒤쪽에서 한 바퀴가 넘어가는 자리는 가려져 있다.
    const poses = Array.from({ length: n }, (_, i) => screenPose(i, o, n))
      .filter((p) => Math.abs(p.u) < 2.3 + 1)
      .sort((a, b) => a.u - b.u);
    expect(poses.length).toBeGreaterThanOrEqual(Math.min(n, 5));
    for (let k = 0; k < poses.length - 1; k++) {
      const gap = dist(screenEdges(poses[k]).right, screenEdges(poses[k + 1]).left);
      expect(Math.abs(gap - 20)).toBeLessThanOrEqual(1);
      // 겹침이 아니라 벌어짐 — 오른쪽 이웃의 왼쪽 끝이 더 바깥 각도에 있다.
      const ang = (e: { x: number; z: number }) => Math.atan2(e.x, CINEMA.radius - e.z);
      if (Math.abs(poses[k].u) < 1.5) expect(ang(screenEdges(poses[k + 1]).left)).toBeGreaterThan(ang(screenEdges(poses[k]).right));
    }
  });

  it.each([1440, 1920])("화면(%i 폭)에 보이는 틈도 정면에서 20 ± 1px", () => {
    const e = screenEdges(screenPose(1, 0, 10)).left;
    const shownX = (e.x * CINEMA.perspective) / (CINEMA.perspective - e.z);
    expect(Math.abs(shownX - CINEMA.w / 2 - 20)).toBeLessThanOrEqual(1);
  });

  // 매치 2개(4장) · 5개(10장) — 한 바퀴가 넘어가는 자리는 화면(가장 넓을 때 1920) 밖이라 이음매가 보이지 않는다.
  it.each([4, 10])("%i장 — 한 바퀴(장수만큼) 돌면 제자리 · 보이는 폭 1920 이 늘 스크린으로 이어진다", (n) => {
    for (const o of [0, 0.25, 0.5, 0.99, 1.5]) {
      for (let i = 0; i < n; i++) expect(screenTransform(screenPose(i, o + n, n))).toBe(screenTransform(screenPose(i, o, n)));
      const shown = Array.from({ length: n }, (_, i) => screenPose(i, o, n)).filter((p) => p.opacity > 0);
      const xAt = (e: { x: number; z: number }) => (e.x * CINEMA.perspective) / (CINEMA.perspective - e.z);
      const right = shown.reduce((a, b) => (b.u > a.u ? b : a));
      const left = shown.reduce((a, b) => (b.u < a.u ? b : a));
      // 가장 바깥 스크린의 안쪽 끝 또는 바깥 끝이 화면 밖(±960)이면 빈 곳이 보이지 않는다.
      const out = (e: { x: number; z: number }) => e.z >= CINEMA.perspective || Math.abs(xAt(e)) >= 960;
      expect(out(screenEdges(right).right), `오른쪽 o=${o}`).toBe(true);
      expect(out(screenEdges(left).left), `왼쪽 o=${o}`).toBe(true);
    }
  });
});

describe("screenTransform — 시안의 글자 그대로", () => {
  it("translate3d(x,0,z) rotateY(deg)", () => {
    expect(screenTransform(screenPose(0, 0, 8))).toBe("translate3d(0.0px,0,0.0px) rotateY(0.00deg)");
    expect(screenTransform(screenPose(1, 0, 8))).toBe("translate3d(509.9px,0,216.4px) rotateY(-46.00deg)");
  });
});

describe("speedFromPointer — 커서 자리(−0.5 ~ 0.5)로 도는 빠르기", () => {
  it("가운데 ±10% 는 멈춤", () => {
    for (const p of [0, 0.05, -0.05, 0.099, -0.099]) expect(speedFromPointer(p)).toBe(0);
  });
  it("바깥으로 갈수록 빨라진다 · 왼쪽은 반대로", () => {
    expect(speedFromPointer(0.5)).toBeCloseTo(1.28, 6);
    expect(speedFromPointer(-0.5)).toBeCloseTo(-1.28, 6);
    expect(speedFromPointer(0.3)).toBeCloseTo(0.64, 6);
    expect(speedFromPointer(0.3)).toBeLessThan(speedFromPointer(0.4));
  });
});

describe("easeSpeed — 지금 빠르기가 목표 빠르기를 따라간다", () => {
  it("한 걸음에 (목표 − 지금) × dt × 4 만큼 · dt×4 가 1 을 넘으면 바로 목표", () => {
    expect(easeSpeed(0, 1, 0.05)).toBeCloseTo(0.2, 6);
    expect(easeSpeed(0.07, 0.07, 0.016)).toBeCloseTo(0.07, 6);
    expect(easeSpeed(0, 1, 0.5)).toBe(1);
  });
});

describe("settleSpeed — 아주 작은 빠르기는 0 으로 못 박는다(추가 지시 1 B-1)", () => {
  it("목표가 0 이고 0.0005 칸/초 아래로 내려앉으면 0", () => {
    expect(settleSpeed(0.0004, 0, 0.016)).toBe(0);
    expect(settleSpeed(-0.0004, 0, 0.016)).toBe(0);
  });
  it("그 밖에는 easeSpeed 와 같다 · 천천히 흐름(0.07)은 0 이 되지 않는다", () => {
    expect(settleSpeed(0, 1, 0.05)).toBeCloseTo(0.2, 6);
    expect(settleSpeed(0.07, 0.07, 0.016)).toBeCloseTo(0.07, 6);
    expect(settleSpeed(0.0004, 0.07, 0.016)).toBeGreaterThan(0);
  });
  it("가운데에 머물면 언젠가 정확히 0 이 된다(프레임 60개 · 1초 안)", () => {
    let v = 1.28;
    for (let k = 0; k < 200 && v !== 0; k++) v = settleSpeed(v, 0, 1 / 60);
    expect(v).toBe(0);
  });
});

describe("flowNeedsFrames — 프레임 반복을 돌릴 때", () => {
  const base = { cur: 0.07, target: 0.07, dragging: false, visible: true };
  it("흐르는 중이면 돈다 · 목표로 가는 중이면 돈다", () => {
    expect(flowNeedsFrames(base)).toBe(true);
    expect(flowNeedsFrames({ ...base, cur: 0, target: 0.5 })).toBe(true);
  });
  it("빠르기 0 · 목표 0 이면 멈춘다(커서 가운데 · 움직임 줄이기 · 키보드 초점)", () => {
    expect(flowNeedsFrames({ ...base, cur: 0, target: 0 })).toBe(false);
  });
  it("끄는 중이면 반복이 필요 없다(손가락이 직접 그린다) · 장면이 안 보이면 멈춘다", () => {
    expect(flowNeedsFrames({ ...base, dragging: true })).toBe(false);
    expect(flowNeedsFrames({ ...base, visible: false })).toBe(false);
  });
});

describe("dragOffsetDelta — 휴대폰 끌기", () => {
  it("화면에 보이는 스크린 한 장 너비만큼 끌면 한 칸 · 왼쪽으로 끌면 다음 스크린이 온다", () => {
    expect(dragOffsetDelta(-580, 1)).toBeCloseTo(1, 6);
    expect(dragOffsetDelta(290, 1)).toBeCloseTo(-0.5, 6);
    expect(dragOffsetDelta(-290, 0.5)).toBeCloseTo(1, 6);
  });
});
