/**
 * LANDING-1 §4-5 — 1번 "떠오르는 매치" 무대의 자리 값. 확정 시안(Main.dc.html)의 숫자와 같아야 한다.
 */
import { describe, expect, it } from "vitest";
import { STAGE, backdropImagePos, entryImagePos, matchDelayS, thumbLeft } from "@/lib/landing/risingGeometry";
import { LANDING_MATCHES } from "@/lib/landing/matches";

describe("무대 값", () => {
  it("1440×800 · 배경 틀 1280×430(left 80 · top 230) · 반쪽 창 720 · 오른쪽 반쪽 left 560(가운데 160 겹침)", () => {
    expect(STAGE).toMatchObject({ w: 1440, h: 800, panel: { l: 80, t: 230, w: 1280, h: 430 }, half: 720, rightHalfLeft: 560 });
    expect(STAGE.half * 2 - STAGE.panel.w).toBe(160);
  });

  it("한 매치 8초 · 네 매치 한 바퀴 32초 · 매치마다 8초씩 늦게", () => {
    expect(STAGE.perMatchS).toBe(8);
    expect(STAGE.cycleS).toBe(32);
    expect([1, 2, 3, 4].map(matchDelayS)).toEqual([0, 8, 16, 24]);
  });

  it("엔트리 창은 틀 위로 올라온다 — 창 800×690 · top -260", () => {
    expect(STAGE.entry).toEqual({ w: 800, h: 690, top: -260, leftA: -80, leftB: 560 });
  });
});

describe("그림 자리 — geo(l · t · w)에서", () => {
  const [m1, m2] = LANDING_MATCHES;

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

  it("작은 그림 4장 — 150 폭 · 160 간격 · 682 부터", () => {
    expect([0, 1, 2, 3].map(thumbLeft)).toEqual([682, 842, 1002, 1162]);
  });
});
