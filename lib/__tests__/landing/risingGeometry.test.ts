/**
 * LANDING-1 §4-5 — 1번 "떠오르는 매치" 무대의 자리 값. 확정 시안(Main.dc.html)의 숫자와 같아야 한다.
 */
import { describe, expect, it } from "vitest";
import { STAGE, backdropImagePos, captionBottom, cycleS, entryImagePos, pickBottom, thumbLeft } from "@/lib/landing/risingGeometry";
import { LANDING_MATCHES } from "@/lib/landing/matches";

describe("무대 값", () => {
  it("1440×800 · 배경 틀 1280×430(left 80 · top 230) · 반쪽 창 720 · 오른쪽 반쪽 left 560(가운데 160 겹침)", () => {
    expect(STAGE).toMatchObject({ w: 1440, h: 800, panel: { l: 80, t: 230, w: 1280, h: 430 }, half: 720, rightHalfLeft: 560 });
    expect(STAGE.half * 2 - STAGE.panel.w).toBe(160);
  });

  it("한 매치 8초 · 한 바퀴 = 매치 수 × 8초(4개 32초 · 5개 40초) — LANDING-PERF-1", () => {
    expect(STAGE.perMatchS).toBe(8);
    expect(cycleS(4)).toBe(32);
    expect(cycleS(5)).toBe(40);
    expect(cycleS(LANDING_MATCHES.length)).toBe(LANDING_MATCHES.length * 8);
  });

  it("엔트리 창은 틀 위로 올라온다 — 창 800×690 · top -260", () => {
    expect(STAGE.entry).toEqual({ w: 800, h: 690, top: -260, leftA: -80, leftB: 560 });
  });
});

describe("[참가하기] · 제목 자리 — 작은 그림 줄 아랫변에 맞춘다(대표 2026-12-30 · 원장 D-188)", () => {
  const thumbBottom = STAGE.thumb.top + STAGE.thumb.h;
  const pickBottomY = STAGE.h - pickBottom();
  const pickTopY = pickBottomY - STAGE.pick.h;

  it("버튼 아랫변 = 작은 그림 줄 아랫변(696) · 버튼 크기 320×56 그대로", () => {
    expect(thumbBottom).toBe(696);
    expect(pickBottomY).toBe(thumbBottom);
    expect(STAGE.pick).toMatchObject({ w: 320, h: 56 });
  });

  it("버튼과 작은 그림 줄은 옆으로 겹치지 않는다(5장일 때 줄이 가장 왼쪽까지 온다)", () => {
    expect(STAGE.pick.left + STAGE.pick.w).toBeLessThan(thumbLeft(0, 5));
  });

  it.each([1, 2, 3])("제목 %i줄 — 제목 아래 끝과 버튼 위 사이는 늘 69 · 위로 자라고 VS 아래에 머문다", (lines) => {
    const bottomY = STAGE.h - captionBottom();
    expect(pickTopY - bottomY).toBe(69);
    // 번호 줄 약 24 + 여백 8 + 제목 줄 31.2 — VS 상자(위 290 · 높이 150)의 아랫변 440 아래.
    expect(bottomY - (32 + lines * 31.2)).toBeGreaterThan(440);
  });
});

describe("그림 자리 — geo(l · t · w)에서", () => {
  // 시안 2번 매치 = 지금 순서 4번. 시안 1번 매치(전설 무대)는 목록에서 빠져 숫자만 둔다(LANDING-ARREST-1).
  const [m7, m6, m5, m2] = LANDING_MATCHES;
  const m1 = { geo: { A: { w: 948, l: -97, t: -210 }, B: { w: 894, l: -92, t: -167 } } };

  it("배경 그림은 geo 값 그대로", () => {
    expect(backdropImagePos(m1.geo.A)).toEqual({ left: -97, top: -210, width: 948 });
    expect(backdropImagePos(m1.geo.B)).toEqual({ left: -92, top: -167, width: 894 });
  });

  it("엔트리 그림 — 왼쪽은 left +80, 둘 다 top +260 (시안 1번 · 2번 매치의 숫자)", () => {
    expect(entryImagePos(m1.geo.A, "A")).toEqual({ left: -17, top: 50, width: 948 });
    expect(entryImagePos(m1.geo.B, "B")).toEqual({ left: -92, top: 93, width: 894 });
    expect(entryImagePos(m2.geo.A, "A")).toEqual({ left: 80, top: 166, width: 720 });
    expect(entryImagePos(m2.geo.B, "B")).toEqual({ left: 0, top: 150, width: 720 });
  });

  it("베스티 커버 — 엔트리 그림 880 이 엔트리 창(800×690) 왼쪽 위에 딱 맞는다: A 는 창 안 0,0 · B 는 -80,0 (추가 지시 2 §2-1)", () => {
    expect(entryImagePos(m5.geo.A, "A")).toEqual({ left: 0, top: 0, width: 880 });
    expect(entryImagePos(m5.geo.B, "B")).toEqual({ left: -80, top: 0, width: 880 });
    expect(backdropImagePos(m5.geo.A)).toEqual({ left: -80, top: -260, width: 880 });
    expect(m6.geo).toEqual(m5.geo); // 라이징 스타도 같은 자리
    expect(m7.geo).toEqual(m5.geo); // '체포하겠어' 커버도 같은 자리
  });

  it("작은 그림 4장 — 150 폭 · 160 간격 · 682 부터(지금과 같음)", () => {
    expect([0, 1, 2, 3].map((i) => thumbLeft(i, 4))).toEqual([682, 842, 1002, 1162]);
  });

  it("작은 그림 5장 — 크기 · 간격 그대로, 오른쪽 끝 1312 를 지키고 왼쪽으로 한 장만큼 길어진다(추가 지시 1 B-4)", () => {
    expect([0, 1, 2, 3, 4].map((i) => thumbLeft(i, 5))).toEqual([522, 682, 842, 1002, 1162]);
    for (const n of [4, 5]) expect(thumbLeft(n - 1, n) + 150).toBe(1312);
  });
});
