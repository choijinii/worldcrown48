/**
 * LANDING-1 PR B — 2번 "영화관 스크린" 자리 계산 (지시서 §4-6 · §11 유닛: 이웃 스크린 사이 틈 0 ± 1px).
 * 값 = 클로드 디자인 확정 시안 Cinema.dc.html 의 renderVals · onMove · componentDidMount.
 */
import { describe, expect, it } from "vitest";
import {
  CINEMA,
  dragOffsetDelta,
  easeSpeed,
  screenEdges,
  screenPose,
  screenTransform,
  speedFromPointer,
} from "@/lib/landing/cinemaGeometry";

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe("CINEMA — 시안 값", () => {
  it("스크린 580×326 · 8장 · 46° · 반지름 683 · 원근 1100", () => {
    expect(CINEMA).toMatchObject({ count: 8, w: 580, h: 326, stepDeg: 46, radius: 683, perspective: 1100 });
    expect(CINEMA.idleSpeed).toBe(0.07);
  });
});

describe("screenPose", () => {
  it("o=0 에서 0번 스크린은 정면 한가운데", () => {
    const p = screenPose(0, 0);
    expect(p.u).toBe(0);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.z).toBeCloseTo(0, 6);
    expect(p.rotY).toBeCloseTo(0, 6);
    expect(p.opacity).toBe(1);
    expect(p.zIndex).toBe(100);
    expect(p.brightness).toBe(1);
  });

  it("오른쪽 이웃은 +46° 자리 · 화면 쪽으로 다가오고 · 안쪽을 본다(rotateY -46°)", () => {
    const p = screenPose(1, 0);
    expect(p.u).toBe(1);
    expect(p.x).toBeCloseTo(683 * Math.sin((46 * Math.PI) / 180), 6);
    expect(p.z).toBeCloseTo(683 * (1 - Math.cos((46 * Math.PI) / 180)), 6);
    expect(p.rotY).toBeCloseTo(-46, 6);
    expect(p.zIndex).toBe(110);
    expect(p.brightness).toBeCloseTo(0.82, 6);
  });

  it("u 는 언제나 -4 이상 4 미만 — 한 바퀴(8) 돌면 제자리", () => {
    for (const o of [0, 0.3, 3.99, 4, 7.5, 8, 123.45, -0.2, -9.7]) {
      for (let i = 0; i < CINEMA.count; i++) {
        const { u } = screenPose(i, o);
        expect(u).toBeGreaterThanOrEqual(-4);
        expect(u).toBeLessThan(4);
      }
    }
    expect(screenPose(3, 8.25).x).toBeCloseTo(screenPose(3, 0.25).x, 6);
    expect(screenPose(3, -7.75).x).toBeCloseTo(screenPose(3, 0.25).x, 6);
  });

  it("가운데에서 2칸까지는 또렷 · 2.3칸부터는 안 보임 · 밝기는 0.6 아래로 안 내려감", () => {
    expect(screenPose(2, 0).opacity).toBe(1);
    expect(screenPose(0, -2.15).opacity).toBeCloseTo(0.5, 6);
    expect(screenPose(0, -2.3).opacity).toBeCloseTo(0, 6);
    expect(screenPose(3, 0).opacity).toBe(0);
    expect(screenPose(4, 0).opacity).toBe(0);
    expect(screenPose(3, 0).brightness).toBe(0.6);
  });

  it("어느 때든 대표 매치 4개가 모두 보인다(보이는 스크린 ≥ 4 · 서로 다른 매치 4개)", () => {
    for (const o of [0, 0.25, 0.5, 0.75, 1.5, 6.9]) {
      const orders = new Set<number>();
      for (let i = 0; i < CINEMA.count; i++) if (screenPose(i, o).opacity > 0.5) orders.add(i % 4);
      expect(orders.size).toBe(4);
    }
  });
});

describe("이웃 스크린 — 끝과 끝이 맞닿는다(틈 0 ± 1px · 겹치면 불합격)", () => {
  it.each([0, 0.2, 0.5, 0.77, 3.3, -1.4])("o=%f", (o) => {
    const poses = Array.from({ length: CINEMA.count }, (_, i) => screenPose(i, o)).sort((a, b) => a.u - b.u);
    for (let k = 0; k < poses.length - 1; k++) {
      const gap = dist(screenEdges(poses[k]).right, screenEdges(poses[k + 1]).left);
      expect(gap).toBeLessThanOrEqual(1);
    }
  });

  it("스크린 너비 = 원기둥 접선 길이 2·R·tan(23°) ± 1px", () => {
    expect(Math.abs(2 * CINEMA.radius * Math.tan((23 * Math.PI) / 180) - CINEMA.w)).toBeLessThanOrEqual(1);
  });
});

describe("screenTransform — 시안의 글자 그대로", () => {
  it("translate3d(x,0,z) rotateY(deg)", () => {
    expect(screenTransform(screenPose(0, 0))).toBe("translate3d(0.0px,0,0.0px) rotateY(0.00deg)");
    expect(screenTransform(screenPose(1, 0))).toBe("translate3d(491.3px,0,208.5px) rotateY(-46.00deg)");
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

describe("dragOffsetDelta — 휴대폰 끌기", () => {
  it("화면에 보이는 스크린 한 장 너비만큼 끌면 한 칸 · 왼쪽으로 끌면 다음 스크린이 온다", () => {
    expect(dragOffsetDelta(-580, 1)).toBeCloseTo(1, 6);
    expect(dragOffsetDelta(290, 1)).toBeCloseTo(-0.5, 6);
    expect(dragOffsetDelta(-290, 0.5)).toBeCloseTo(1, 6);
  });
});
