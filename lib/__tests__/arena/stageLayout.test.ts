/**
 * YT-FIX-1 — 무대 상자 크기 (원장 D-76 · 시안 Arena Match Stage v5).
 *
 * 숫자는 시안 값이다. 상자는 16:9 고, 재생 200×200 · 포스터 120×70 하한은 정책(III.C.1)이다.
 */
import { describe, expect, it } from "vitest";
import {
  computeFinalLayout,
  computeStageLayout,
  pickViewportHeight,
  stageMode,
  stageBoxSize, bannerPush
} from "@/lib/arena/stageLayout";

describe("stageMode — 태블릿 기준 폭 1024 (D-17 ④)", () => {
  it("1024 이상 = 데스크톱", () => {
    expect(stageMode(1024, 700)).toBe("desktop");
    expect(stageMode(1440, 900)).toBe("desktop");
  });
  it("1024 미만 세로 = portrait (상하 2분할)", () => {
    expect(stageMode(390, 844)).toBe("portrait");
  });
  it("1024 미만 가로 = landscape (좌우 50:50, 메뉴 없음)", () => {
    expect(stageMode(844, 390)).toBe("landscape");
  });
});

describe("pickViewportHeight — 주소창이 가린 높이 (D-17 칸 규칙의 입력)", () => {
  it("visualViewport 가 있으면 그 높이를 쓴다 — 크롬 안드로이드의 innerHeight 는 주소창을 반영하지 않는다", () => {
    expect(pickViewportHeight(844, 731)).toBe(731);
  });

  it("visualViewport 가 없으면(아이폰 옛 사파리 등) innerHeight", () => {
    expect(pickViewportHeight(844, undefined)).toBe(844);
    expect(pickViewportHeight(844, null)).toBe(844);
  });

  it("말이 안 되는 값(0·음수·NaN)은 무시하고 innerHeight", () => {
    for (const bad of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(pickViewportHeight(844, bad)).toBe(844);
    }
  });

  it("전체화면으로 주소창이 사라지면 두 값이 같아진다", () => {
    expect(pickViewportHeight(844, 844)).toBe(844);
  });
});

// ── ARENA-1 PR 2b — 결승 3분할 (디자인 정본 19·22·23 · 원장 D-06 · D-29) ──
const DESK = { width: 1440, height: 900, top: 211 };
const PORT = { width: 390, height: 844, top: 216 };
const LAND = { width: 844, height: 390, top: 62 };

const wh = (b: { w: number; h: number }) => `${b.w}×${b.h}`;

describe("computeStageLayout — 시안 v5 값 (D-76)", () => {
  it("데스크톱 1440 — 640×360 두 칸 · 포커스 768×432 + 512×288 · 프레임 1320", () => {
    const l = computeStageLayout(DESK);
    expect([wh(l.base), wh(l.big), wh(l.small)]).toEqual(["640×360", "768×432", "512×288"]);
    expect(l.frameW).toBe(1320);
    expect(l.rowH).toBe(432);
  });

  it("휴대폰 세로 390 — 320×180 위아래 · 재생 364×205 · 옆 칸 그대로", () => {
    const l = computeStageLayout(PORT);
    expect(l.direction).toBe("column");
    expect([wh(l.base), wh(l.big), wh(l.small)]).toEqual(["320×180", "364×205", "320×180"]);
  });

  it("휴대폰 가로 844 — 330×186 · 재생 366×206", () => {
    const l = computeStageLayout(LAND);
    expect([wh(l.base), wh(l.big)]).toEqual(["330×186", "366×206"]);
  });

  it("데스크톱이 낮으면 첫 화면에 들어가게 줄어든다", () => {
    const l = computeStageLayout({ width: 1440, height: 760, top: 211 });
    expect(l.big.h).toBeLessThan(432);
    expect(l.big.w / l.big.h).toBeCloseTo(16 / 9, 1);
  });
});

describe("computeFinalLayout — 시안 v5 값 (D-76)", () => {
  it("데스크톱 1440 — 426×240 세 칸 · 호버 1.12배", () => {
    const l = computeFinalLayout(DESK);
    expect(wh(l.base)).toBe("426×240");
    expect(l.big.w).toBe(478);
    expect(l.big.w + 2 * l.small.w).toBeLessThanOrEqual(1281);
  });

  it("휴대폰 세로 — 320×180 세 칸 · 재생 364×205", () => {
    const l = computeFinalLayout(PORT);
    expect([wh(l.base), wh(l.big)]).toEqual(["320×180", "364×205"]);
  });

  it("휴대폰 가로 — 240×135 · 재생 366×206 · 옆 183×103", () => {
    const l = computeFinalLayout(LAND);
    expect([wh(l.base), wh(l.big), wh(l.small)]).toEqual(["240×135", "366×206", "183×103"]);
  });
});

describe("정책 하한 — 재생 200×200 · 포스터 120×70 (III.C.1)", () => {
  const screens = [
    [1024, 600], [1024, 768], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440],
    [320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [768, 1024],
    [568, 320], [640, 360], [667, 375], [844, 390], [915, 412], [1000, 500],
  ] as const;

  it.each(screens)("%i×%i", (width, height) => {
    for (const compute of [computeStageLayout, computeFinalLayout]) {
      const l = compute({ width, height, top: 200 });
      expect(l.big.w).toBeGreaterThanOrEqual(200);
      expect(l.big.h).toBeGreaterThanOrEqual(200);
      for (const b of [l.base, l.small]) {
        expect(b.w).toBeGreaterThanOrEqual(120);
        expect(b.h).toBeGreaterThanOrEqual(70);
      }
    }
  });

  it("상자는 언제나 16:9", () => {
    for (const [width, height] of screens) {
      const l = computeStageLayout({ width, height, top: 200 });
      for (const b of [l.base, l.big, l.small]) expect(Math.abs(b.h - (b.w * 9) / 16)).toBeLessThanOrEqual(0.5);
    }
  });
});

// ── STAGE-FIX-1 — 배너는 첫 화면 밖으로 내려가도 된다 (대표 2026-12-11) ──
describe("STAGE-FIX-1 — 높이 계산에서 배너 몫을 뺀다", () => {
  const TOP = 211;
  const at = (width: number, height: number) => ({ width, height, top: TOP });

  it.each([
    [1710, 860],
    [1440, 790],
    [1920, 950],
  ])("%i×%i — 평소 칸이 가장 큰 크기 640×360", (w, h) => {
    expect(wh(computeStageLayout(at(w, h)).base)).toBe("640×360");
  });

  it("1536×730 · 1366×630 — 옛 값(388 · 297)보다 커진다", () => {
    expect(wh(computeStageLayout(at(1536, 730)).base)).toBe("554×312");
    expect(wh(computeStageLayout(at(1366, 630)).base)).toBe("406×228");
  });

  it.each([
    [1710, 860],
    [1440, 790],
    [1536, 730],
    [1366, 630],
    [1920, 950],
  ])("%i×%i — 이름 버튼까지 첫 화면 안(매치 · 결승)", (w, h) => {
    for (const compute of [computeStageLayout, computeFinalLayout]) {
      const l = compute(at(w, h));
      expect(TOP + l.slotH).toBeLessThanOrEqual(h);
    }
  });

  it("결승 1536×730 — 426×240 · 무대 자리 높이는 같은 화면의 매치와 같거나 크다", () => {
    const f = computeFinalLayout(at(1536, 730));
    expect(wh(f.base)).toBe("426×240");
    expect(f.slotH).toBeGreaterThanOrEqual(computeStageLayout(at(1536, 730)).slotH);
  });

  it("무대 자리 높이에 배너 몫이 없다 — 프레임 + 이름 버튼뿐", () => {
    const l = computeStageLayout(at(1710, 860));
    expect(l.slotH).toBe(42 + l.rowH + 16 + 72);
  });
});

describe("stageBoxSize", () => {
  const l = computeStageLayout(DESK);
  it("아무도 없으면 base · 포커스 칸 big · 옆 칸 small", () => {
    expect(stageBoxSize(l, false, false)).toEqual(l.base);
    expect(stageBoxSize(l, true, true)).toEqual(l.big);
    expect(stageBoxSize(l, false, true)).toEqual(l.small);
  });
});

describe("bannerPush — 버튼 아래 한 줄이 배너를 덮지 않게 배너를 민다 (D-76)", () => {
  it("겹치지 않으면 밀지 않는다 (데스크톱 실패 줄 790 · 배너 794)", () => {
    expect(bannerPush({ noteBottom: 790.3, bannerTop: 794.5, currentPush: 0 })).toBe(0);
  });
  it("휴대폰 세로 — 겹친 만큼 + 6 띄움 (실패 줄 720 · 배너 706 → 20)", () => {
    expect(bannerPush({ noteBottom: 720, bannerTop: 706, currentPush: 0 })).toBe(20);
  });
  it("이미 민 상태에서 다시 재도 같은 값 — 원래 자리 기준", () => {
    expect(bannerPush({ noteBottom: 720, bannerTop: 726, currentPush: 20 })).toBe(20);
  });
  it("두 줄이면 더 민다 · 줄이 사라지면 0", () => {
    expect(bannerPush({ noteBottom: 736.7, bannerTop: 706, currentPush: 0 })).toBe(37);
    expect(bannerPush({ noteBottom: null, bannerTop: 726, currentPush: 20 })).toBe(0);
  });
});

// ── IMAGE-STAGE-1 (대표 2026-12-21) — 이미지 대회 = 같은 크기 정사각형 칸 · 확대 없음 ───────────
describe("이미지 대회 정사각형 칸 (IMAGE-STAGE-1)", () => {
  const sq = { shape: "square" as const };
  const same = (l: ReturnType<typeof computeStageLayout>) => {
    expect(l.shape).toBe("square");
    expect(l.base.w).toBe(l.base.h);
    expect(l.big).toEqual(l.base);
    expect(l.small).toEqual(l.base);
  };

  it("데스크톱 1440×900 — 두 칸 맞붙임 · 첫 화면 높이에 맞춘 565 정사각형", () => {
    const l = computeStageLayout({ width: 1440, height: 900, top: 190 }, sq);
    same(l);
    expect(l.base.w).toBe(565);
    expect(l.frameW).toBe(2 * 565 + 40);
    expect(l.rowH).toBe(565);
    expect(l.slotH).toBe(565 + 130);
  });

  it("데스크톱 넓고 높으면 폭 몫(640)이 한도", () => {
    expect(computeStageLayout({ width: 1440, height: 1400, top: 190 }, sq).base.w).toBe(640);
  });

  it("휴대폰 세로 기본 = 좌우 나란히(side) — 390 폭에서 177 · 틈 10 · 프레임 테두리 2 포함 366", () => {
    const l = computeStageLayout({ width: 390, height: 844, top: 210 }, sq);
    same(l);
    expect(l.arrange).toBe("side");
    expect(l.direction).toBe("row");
    expect(l.base.w).toBe(177);
    expect(l.frameW).toBe(366);
    expect(l.rowH).toBe(177);
  });

  it("휴대폰 세로 stack(B안) — 위아래 · 남은 높이를 둘로 나눈 크기", () => {
    const l = computeStageLayout({ width: 390, height: 844, top: 210 }, { shape: "square", arrange: "stack" });
    same(l);
    expect(l.arrange).toBe("stack");
    expect(l.direction).toBe("column");
    expect(l.base.w).toBe(255);
    expect(l.rowH).toBe(510);
  });

  it("휴대폰 가로 844×390 — 두 칸 나란히 · 높이에 맞춤", () => {
    const l = computeStageLayout({ width: 844, height: 390, top: 50 }, sq);
    same(l);
    expect(l.base.w).toBe(274);
    expect(l.frameW).toBe(2 * 274 + 42);
  });

  it("아주 작은 화면에서도 한 변 120 아래로 줄지 않는다", () => {
    expect(computeStageLayout({ width: 1024, height: 400, top: 190 }, sq).base.w).toBe(120);
    expect(computeStageLayout({ width: 260, height: 500, top: 210 }, sq).base.w).toBe(120);
    expect(computeStageLayout({ width: 390, height: 500, top: 210 }, { shape: "square", arrange: "stack" }).base.w).toBe(120);
  });

  it("결승 데스크톱 — 세 칸 정사각형 · 매치 무대 자리 높이와 맞춤", () => {
    const l = computeFinalLayout({ width: 1440, height: 900, top: 190 }, sq);
    same(l);
    expect(l.base.w).toBe(426);
    expect(l.frameW).toBe(3 * 426 + 40);
    expect(l.slotH).toBe(565 + 130);
  });

  it("결승 휴대폰 세로 side — 위 두 칸 + 아래 한 칸, 매치와 같은 177", () => {
    const l = computeFinalLayout({ width: 390, height: 844, top: 160 }, sq);
    same(l);
    expect(l.arrange).toBe("side");
    expect(l.base.w).toBe(177);
    expect(l.frameW).toBe(366);
    // 칸마다 이름 버튼 48 + 출처 글자 한 줄 22(겹치지 않게 · 2026-12-21 캡처).
    expect(l.slotH).toBe(2 * (177 + 70) + 38);
  });

  it("결승 휴대폰 세로 stack — 세 칸 위아래 · 높이에 맞춤", () => {
    const l = computeFinalLayout({ width: 390, height: 844, top: 160 }, { shape: "square", arrange: "stack" });
    same(l);
    expect(l.base.w).toBe(145);
  });

  it("결승 휴대폰 가로 — 세 칸 맞붙임", () => {
    const l = computeFinalLayout({ width: 844, height: 390, top: 50 }, sq);
    same(l);
    expect(l.base.w).toBe(273);
    expect(l.frameW).toBe(3 * 273);
  });

  it("영상 대회(wide · 옵션 없음)는 예전과 똑같다", () => {
    for (const input of [
      { width: 1440, height: 900, top: 190 },
      { width: 390, height: 844, top: 210 },
      { width: 844, height: 390, top: 50 },
    ]) {
      const { shape, arrange, ...plain } = computeStageLayout(input);
      const { shape: s2, arrange: a2, ...wide } = computeStageLayout(input, { shape: "wide" });
      expect(shape).toBe("wide");
      expect(s2).toBe("wide");
      expect(arrange).toBeUndefined();
      expect(a2).toBeUndefined();
      expect(wide).toEqual(plain);
      expect(plain.base.w).not.toBe(plain.base.h);
      expect(computeFinalLayout(input, { shape: "wide" })).toEqual(computeFinalLayout(input));
    }
  });
});
