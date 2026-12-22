/**
 * stageLayout — 매치 무대의 영상 상자 크기 (YT-FIX-1 · 원장 D-76 · 시안 Arena Match Stage v5).
 *
 * 상자는 언제나 16:9 다. 유튜브 플레이어를 자르지 않고, 위에 아무것도 겹치지 않는다.
 *   · 데스크톱 1440 — 640×360 두 칸 맞붙임. 포커스 = 768×432 + 512×288(위로만 커진다).
 *   · 결승 데스크톱 — 426×240 세 칸 맞붙임 · 호버 1.12배.
 *   · 휴대폰 세로 — 320×180 위아래, 재생 칸만 364×205.
 *   · 휴대폰 가로 — 330×186 두 칸, 재생 칸만 366×206. 결승 240×135 → 366×206 · 나머지 183×103.
 *
 * 기기별 숫자는 시안 기준값이고, 화면이 다르면 같은 비율로 늘고 준다. 두 하한은 정책이다:
 * 재생 상자는 어디서든 200×200 이상(III.C.1), 포스터는 120×70 이상(III.C.1).
 *
 * STAGE-FIX-1(2026-12-11): 데스크톱 칸은 "메뉴 · 제목 · 설명 · 무대 · 이름 버튼"이 첫 화면에 들어가는 만큼까지
 * 커진다. 배너는 높이 계산에 넣지 않는다(첫 화면 밖으로 내려가도 된다).
 *
 * `top` 은 화면 맨 위에서 무대 자리 윗변까지의 실제 거리다(메뉴·안내 문구 층을 화면이 재서 넘긴다).
 */

export type StageMode = "desktop" | "portrait" | "landscape";

/** D-17 ④ — 태블릿 구분 기준은 화면 폭 1024. */
export const STAGE_DESKTOP_MIN_WIDTH = 1024;

/** 데스크톱 상자들의 합 — 1320 프레임 − 패딩 20×2. */
const DESKTOP_ROW = 1280;
const DESKTOP_SIDE = 60;
const FRAME_PAD = 20;
/** 프레임 테두리 — 위아래 합. */
const FRAME_BORDER = 2;
/** 재생 상자 하한 — 세로 200 을 지키는 16:9 폭(정책 III.C.1). */
const MIN_PLAYING_W = 356;
/** 포스터 하한 — 세로 70 을 지키는 16:9 폭(120 도 함께 넘는다 · 정책 III.C.1). */
const MIN_POSTER_W = 125;

const NAME_GAP = 16;
const NAME_H = 72;
/**
 * 이름 버튼 아래 — 첫 화면 경계까지 남기는 여백 (STAGE-FIX-1 · 대표 2026-12-11).
 * 예전에는 배너 간격 22 + 배너 90 + 경계 15 = 127 을 높이 계산에서 뺐다. 그래서 노트북에서 칸이 작았다.
 * 이제 배너 몫은 빼지 않는다 — 배너는 무대 아래 그 자리에 있고, 화면이 낮으면 스크롤해야 보인다.
 */
const FOLD_GAP = 15;
/** 결승 프레임 안 맨 아래 한 줄(간격 14 + 글자 20). */
const FINAL_FOOT = 34;

/** 휴대폰 가로 두 칸 사이 틈 (D-76 · 2026-11-02). */
export const LANDSCAPE_GAP = 42;

export const MATCH_FOCUS_SCALE = 1.2;
export const FINAL_FOCUS_SCALE = 1.12;

export interface StageBox {
  w: number;
  h: number;
}

const box = (w: number): StageBox => ({ w, h: Math.round((w * 9) / 16) });

/** IMAGE-STAGE-1 — 칸 모양. 영상 대회 = wide(16:9) · 이미지 대회 = square(같은 크기 정사각형 · 확대 없음). */
export type StageShape = "wide" | "square";
/** 이미지 대회 휴대폰 세로 배치 — side = A안(좌우 나란히) · stack = B안(위아래). */
export type PortraitArrange = "side" | "stack";
/**
 * 이미지 대회 휴대폰 세로의 기본 배치 (대표 2026-12-21: 우선 A안). B안으로 바꾸려면 이 한 줄을 "stack" 으로.
 * 미리 보기에서 비교할 때는 주소 뒤 `?imgStage=stack` · `?imgStage=side` (lib/arena/stageShape).
 */
export const IMAGE_PORTRAIT_ARRANGE: PortraitArrange = "side";

export interface StageLayoutOptions {
  shape?: StageShape;
  arrange?: PortraitArrange;
}

export interface StageLayout {
  cells: 2 | 3;
  shape: StageShape;
  /** 이미지 대회 휴대폰 세로에서만 있다. */
  arrange?: PortraitArrange;
  mode: StageMode;
  direction: "row" | "column";
  /** 아무도 포커스되지 않은 상자. */
  base: StageBox;
  /** 포커스된(재생 중인) 상자. */
  big: StageBox;
  /** 포커스된 상자의 옆 상자. */
  small: StageBox;
  /** 상자 줄의 자리(세로 px) — 포커스돼도 아래 선이 움직이지 않게 미리 잡는다. */
  rowH: number;
  /** 프레임 바깥 폭. */
  frameW: number;
  /** 프레임이 가장 커졌을 때 높이 — 무대 자리의 높이. */
  slotH: number;
}

/**
 * 무대가 실제로 쓸 수 있는 높이 (ARENA-1 PR 2a).
 *
 * 크롬 안드로이드의 `window.innerHeight` 는 주소창이 접히고 펴져도 그대로라(레이아웃 뷰포트),
 * 그 값으로 칸을 계산하면 주소창이 펴진 동안 무대가 화면 밖으로 밀린다(09-20 눈검사).
 * 지금 눈에 보이는 높이는 `visualViewport.height` 다 — 있으면 그쪽을 쓴다.
 * 전체화면에 들어가면 둘이 같아진다.
 */
export function pickViewportHeight(
  innerHeight: number,
  visualViewportHeight: number | null | undefined,
): number {
  return typeof visualViewportHeight === "number" &&
    Number.isFinite(visualViewportHeight) &&
    visualViewportHeight > 0
    ? visualViewportHeight
    : innerHeight;
}

export function stageMode(width: number, height: number): StageMode {
  if (width >= STAGE_DESKTOP_MIN_WIDTH) return "desktop";
  return width > height ? "landscape" : "portrait";
}

function desktopRow(input: { width: number; height: number; top: number }, chrome: number, scale: number, cells: 2 | 3): number {
  const byWidth = Math.min(DESKTOP_ROW, input.width - 2 * DESKTOP_SIDE - 2 * FRAME_PAD);
  // 포커스된 상자까지 첫 화면에 들어가는 폭. 하한은 재생 200×200 이 깨지지 않는 값.
  const availH = input.height - input.top - chrome;
  const byHeight = Math.floor((((availH * 16) / 9) / scale) * cells + 0.01);
  const floor = Math.ceil((MIN_PLAYING_W / scale) * cells);
  return Math.max(Math.min(byWidth, byHeight), Math.min(byWidth, floor));
}

function frameSlotH(rowH: number, extra = 0): number {
  return 2 * FRAME_PAD + FRAME_BORDER + rowH + NAME_GAP + NAME_H + extra;
}

export function computeStageLayout(
  input: { width: number; height: number; top: number },
  opts: StageLayoutOptions = {},
): StageLayout {
  if (opts.shape === "square") return squareLayout(input, 2, opts.arrange ?? IMAGE_PORTRAIT_ARRANGE);
  return { shape: "wide", ...wideStageLayout(input) };
}

function wideStageLayout(input: { width: number; height: number; top: number }): Omit<StageLayout, "shape"> {
  const mode = stageMode(input.width, input.height);
  if (mode === "desktop") {
    const chrome = 2 * FRAME_PAD + FRAME_BORDER + NAME_GAP + NAME_H + FOLD_GAP;
    const row = desktopRow(input, chrome, MATCH_FOCUS_SCALE, 2);
    const big = box(Math.round((row / 2) * MATCH_FOCUS_SCALE));
    const rowH = big.h;
    return {
      cells: 2,
      mode,
      direction: "row",
      base: box(Math.round(row / 2)),
      big,
      small: box(row - big.w),
      rowH,
      frameW: row + 2 * FRAME_PAD,
      slotH: frameSlotH(rowH),
    };
  }
  if (mode === "portrait") {
    const bigW = Math.max(MIN_PLAYING_W, Math.min(input.width - 26, 640));
    const big = box(bigW);
    const base = box(Math.round((bigW * 320) / 364));
    return {
      cells: 2,
      mode,
      direction: "column",
      base,
      big,
      small: base,
      rowH: 2 * big.h,
      frameW: bigW + 2,
      slotH: 2 * big.h + 88 + 2,
    };
  }
  return landscape(input, 2);
}

function landscape(input: { width: number; height: number }, cells: 2 | 3): Omit<StageLayout, "shape"> {
  const scale = input.width / 844;
  const bigW = Math.max(MIN_PLAYING_W, Math.round(366 * scale));
  const big = box(bigW);
  const rest = input.width - 24 - bigW - (cells === 2 ? LANDSCAPE_GAP : 0);
  const base = box(
    cells === 2
      ? Math.max(MIN_POSTER_W, Math.min(Math.round(330 * scale), rest))
      : Math.max(MIN_POSTER_W, Math.min(Math.round(240 * scale), Math.floor((input.width - 24) / 3))),
  );
  const small = cells === 2 ? base : box(Math.max(MIN_POSTER_W, Math.min(Math.round(183 * scale), Math.floor(rest / 2))));
  return {
    cells,
    mode: "landscape",
    direction: "row",
    base,
    big,
    small,
    rowH: big.h,
    frameW: Math.min(input.width - 24, Math.max(Math.round(732 * scale), big.w + small.w * (cells - 1) + (cells === 2 ? LANDSCAPE_GAP : 0))),
    slotH: big.h + 66,
  };
}

/** THE FINAL — 같은 프레임 폭에 세 칸 (D-06 · D-76). */
export function computeFinalLayout(
  input: { width: number; height: number; top: number },
  opts: StageLayoutOptions = {},
): StageLayout {
  if (opts.shape === "square") return squareLayout(input, 3, opts.arrange ?? IMAGE_PORTRAIT_ARRANGE);
  return { shape: "wide", ...wideFinalLayout(input) };
}

function wideFinalLayout(input: { width: number; height: number; top: number }): Omit<StageLayout, "shape"> {
  const mode = stageMode(input.width, input.height);
  if (mode === "desktop") {
    const chrome = 2 * FRAME_PAD + FRAME_BORDER + NAME_GAP + NAME_H + FINAL_FOOT + FOLD_GAP;
    const row = desktopRow(input, chrome, FINAL_FOCUS_SCALE, 3);
    const unit = Math.floor(row / 3);
    const big = box(Math.max(MIN_PLAYING_W, Math.round((row / 3) * FINAL_FOCUS_SCALE)));
    const small = box(Math.round((row - big.w) / 2));
    return {
      cells: 3,
      mode,
      direction: "row",
      base: box(unit),
      big,
      small,
      rowH: big.h,
      frameW: row + 2 * FRAME_PAD,
      // 배너를 매치와 같은 자리에 둔다(시안) — 같은 화면의 매치 무대 자리 높이에 맞추고, 프레임이 낮은 만큼 위가 빈다.
      slotH: Math.max(frameSlotH(big.h, FINAL_FOOT), wideStageLayout(input).slotH),
    };
  }
  if (mode === "portrait") {
    const bigW = Math.max(MIN_PLAYING_W, Math.min(input.width - 26, 640));
    const big = box(bigW);
    const base = box(Math.round((bigW * 320) / 364));
    return {
      cells: 3,
      mode,
      direction: "column",
      base,
      big,
      small: base,
      rowH: big.h + 2 * base.h,
      frameW: bigW + 2,
      slotH: big.h + 2 * base.h + 3 * 48 + 2 + 36,
    };
  }
  return landscape(input, 3);
}

// ── IMAGE-STAGE-1 (대표 2026-12-21) — 이미지 대회 정사각형 칸 ───────────────────────────────
/** 정사각형 한 변 하한 — 포스터 하한 120(정책 III.C.1). 이미지 대회에는 재생기가 없다. */
const SQUARE_MIN = 120;
/** 휴대폰 세로 A안 — 두 칸 사이 틈 · 무대 양옆 여백(.page padding 12) 합. */
export const SQUARE_SIDE_GAP = 10;
const PORTRAIT_PAGE_PAD = 24;
/** 휴대폰 세로 이름 버튼 줄(위아래 12 + 버튼 64) + 프레임 테두리 2. */
const PORTRAIT_NAMES = 90;
/** 휴대폰 세로 "가로로 돌리면…" 한 줄(위 12 + 글자). */
const PORTRAIT_HINT = 34;
/**
 * 결승 휴대폰 세로 — 칸마다 이름 버튼(40 + 위아래 4) 48 + 출처 글자 한 줄 22(그림 엔트리 · 이름 버튼 아래) ·
 * 맨 아래 한 줄 36 + 테두리 2. 출처 자리가 없으면 출처 글자가 아래 칸 · 맨 아래 한 줄과 겹친다(2026-12-21 캡처).
 * CSS `.page[data-stage-shape="square"] .finalStack` 의 아래 여백 22 와 같은 값.
 */
const FINAL_PORTRAIT_NAME = 48 + 22;
const FINAL_PORTRAIT_FOOT = 38;
/** 휴대폰 가로 이름 버튼 줄. */
const LANDSCAPE_NAMES = 66;

const square = (s: number): StageBox => ({ w: s, h: s });
const clampSquare = (s: number): number => Math.max(SQUARE_MIN, Math.floor(s));

function squareLayout(
  input: { width: number; height: number; top: number },
  cells: 2 | 3,
  arrange: PortraitArrange,
): StageLayout {
  const mode = stageMode(input.width, input.height);
  const base = { cells, shape: "square" as const, mode };
  const fill = (s: number) => ({ base: square(s), big: square(s), small: square(s) });

  if (mode === "desktop") {
    const foot = cells === 3 ? FINAL_FOOT : 0;
    const chrome = 2 * FRAME_PAD + FRAME_BORDER + NAME_GAP + NAME_H + foot + FOLD_GAP;
    const byWidth = Math.min(DESKTOP_ROW, input.width - 2 * DESKTOP_SIDE - 2 * FRAME_PAD) / cells;
    const s = clampSquare(Math.min(byWidth, input.height - input.top - chrome));
    const matchSlot = cells === 3 ? squareLayout(input, 2, arrange).slotH : 0;
    return {
      ...base,
      direction: "row",
      ...fill(s),
      rowH: s,
      frameW: cells * s + 2 * FRAME_PAD,
      slotH: Math.max(frameSlotH(s, foot), matchSlot),
    };
  }

  if (mode === "portrait") {
    // 프레임 테두리(위아래·양옆 1px)도 자리 안에 든다 — 390 폭: (390 − 24 − 2 − 10) / 2 = 177.
    const sideS = clampSquare((input.width - PORTRAIT_PAGE_PAD - FRAME_BORDER - SQUARE_SIDE_GAP) / 2);
    const sideFrameW = 2 * sideS + SQUARE_SIDE_GAP + FRAME_BORDER;
    if (cells === 2) {
      if (arrange === "side") {
        return {
          ...base,
          arrange,
          direction: "row",
          ...fill(sideS),
          rowH: sideS,
          frameW: sideFrameW,
          slotH: sideS + PORTRAIT_NAMES,
        };
      }
      const avail = input.height - input.top - PORTRAIT_NAMES - PORTRAIT_HINT;
      const s = clampSquare(Math.min(input.width - 26, avail / 2));
      return {
        ...base,
        arrange,
        direction: "column",
        ...fill(s),
        rowH: 2 * s,
        frameW: Math.max(s + 2, input.width - PORTRAIT_PAGE_PAD),
        slotH: 2 * s + PORTRAIT_NAMES,
      };
    }
    if (arrange === "side") {
      return {
        ...base,
        arrange,
        direction: "row",
        ...fill(sideS),
        rowH: 2 * (sideS + FINAL_PORTRAIT_NAME),
        frameW: sideFrameW,
        slotH: 2 * (sideS + FINAL_PORTRAIT_NAME) + FINAL_PORTRAIT_FOOT,
      };
    }
    const avail = input.height - input.top - 3 * FINAL_PORTRAIT_NAME - FINAL_PORTRAIT_FOOT;
    const s = clampSquare(Math.min(input.width - 26, avail / 3));
    return {
      ...base,
      arrange,
      direction: "column",
      ...fill(s),
      rowH: 3 * (s + FINAL_PORTRAIT_NAME),
      frameW: Math.max(s + 2, input.width - PORTRAIT_PAGE_PAD),
      slotH: 3 * (s + FINAL_PORTRAIT_NAME) + FINAL_PORTRAIT_FOOT,
    };
  }

  // 휴대폰 가로 — 매치 두 칸 틈 42 · 결승 세 칸 맞붙임.
  const gap = cells === 2 ? LANDSCAPE_GAP : 0;
  const byWidth = (input.width - PORTRAIT_PAGE_PAD - gap) / cells;
  const s = clampSquare(Math.min(byWidth, input.height - input.top - LANDSCAPE_NAMES));
  return {
    ...base,
    direction: "row",
    ...fill(s),
    rowH: s,
    frameW: cells * s + gap,
    slotH: s + LANDSCAPE_NAMES,
  };
}

/**
 * 상자 하나의 지금 크기 — 포커스된 칸 = big · 옆 칸 = small · 아무도 없으면 base.
 * 휴대폰은 small 이 base 라 옆 칸 크기가 그대로다(시안: 재생 칸만 커진다).
 */
export function stageBoxSize(layout: StageLayout, focused: boolean, anyFocused: boolean): StageBox {
  if (!anyFocused) return layout.base;
  return focused ? layout.big : layout.small;
}

/** 버튼 아래 한 줄과 배너 사이에 남기는 틈. */
export const NOTE_BANNER_GAP = 6;

/**
 * 배너를 아래로 미는 양 (D-76 "버튼 아래 한 줄 · 배너 위에 아무것도 없음").
 * "확인 중"·실패 한 줄은 버튼 아래에 뜨는데, 휴대폰 세로는 버튼과 배너 사이가 좁아 그 줄이
 * 배너에 닿는다. 줄이 떠 있는 동안만 겹친 만큼(+틈) 배너를 민다. 이미 민 상태에서 다시 재도
 * 같은 값이 나오도록 원래 자리(bannerTop − currentPush) 기준으로 센다.
 */
export function bannerPush(input: {
  noteBottom: number | null;
  bannerTop: number;
  currentPush: number;
}): number {
  if (input.noteBottom === null) return 0;
  const over = input.noteBottom - (input.bannerTop - input.currentPush);
  return over > 0 ? Math.ceil(over + NOTE_BANNER_GAP) : 0;
}
