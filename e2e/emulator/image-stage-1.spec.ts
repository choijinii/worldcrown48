/**
 * IMAGE-STAGE-1 (대표 2026-12-21) — 이미지 대회 무대 = 같은 크기 정사각형 칸 · 사진 통째로 · 확대 없음 (에뮬레이터).
 *
 * 시험 그림을 시험 때 만든다: 짝수 엔트리 = 세로 사진(600×900 · 위 빨강 띠 · 아래 파랑 띠),
 * 홀수 엔트리 = 가로 사진(900×600 · 왼쪽 초록 띠 · 오른쪽 자홍 띠). 띠는 각 끝 6% 다. 예전처럼 칸에 꽉 채워 자르면
 * (cover) 세로 사진은 위아래 띠가, 가로 사진은 좌우 띠가 칸 밖으로 잘려 나간다 — 칸 캡처에 네 끝 띠가 모두 보여야 통과.
 * 흐린 배경은 밝기 0.85(대표 2026-12-27)라 가장 밝아도 채널 216 — 띠 색 기준(채널 230 넘음)에 걸리지 않는다.
 * 칸마다 흐린 배경 필터가 blur(9px) brightness(0.85) 인지도 본다(결승 세 칸 포함).
 *
 * STAGE-EDGE-FADE (대표 2026-12-29) — 사진 끝을 부드럽게 6%: 흐린 배경과 맞닿는 두 끝(세로 사진 = 좌우 · 가로 사진 = 위아래)만
 * 칸 너비의 6% 에 걸쳐 투명해진다. 같은 띠 그림으로 잰다 — 세로 사진의 빨강 띠(맞닿지 않는 위 끝)는 가운데에선 빨강 그대로,
 * 맞닿는 왼쪽·오른쪽 끝 바로 안쪽에선 흐린 배경이 비쳐 빨강이 아니다. 가로 사진의 초록 띠(왼쪽 끝)는 가운데 높이에선 초록,
 * 맞닿는 위·아래 끝 바로 안쪽에선 초록이 아니다. 앞 사진 크기는 통째로(contain) 크기와 같다.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  adminApp,
  collectConsoleErrors,
  db,
  expectNoConsoleErrors,
  expectNoForbiddenWords,
  resetEmulators,
  seedCategories,
  seedImageTournament,
  seedVideoTournament,
  stubYouTubeImages,
} from "./helpers";

const EVIDENCE = join(__dirname, "..", "..", "outputs", "image-stage-1-evidence");
mkdirSync(EVIDENCE, { recursive: true });
const shot = (name: string) => join(EVIDENCE, name);

const requireFn = createRequire(join(__dirname, "..", "..", "functions", "package.json"));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createCanvas, loadImage } = requireFn("canvas");

const BAND = 0.06;
function bandImage(portrait: boolean): Buffer {
  const w = portrait ? 600 : 900;
  const h = portrait ? 900 : 600;
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgb(128,128,128)";
  ctx.fillRect(0, 0, w, h);
  if (portrait) {
    ctx.fillStyle = "rgb(255,0,0)";
    ctx.fillRect(0, 0, w, Math.round(h * BAND));
    ctx.fillStyle = "rgb(0,0,255)";
    ctx.fillRect(0, h - Math.round(h * BAND), w, Math.round(h * BAND));
  } else {
    ctx.fillStyle = "rgb(0,255,0)";
    ctx.fillRect(0, 0, Math.round(w * BAND), h);
    ctx.fillStyle = "rgb(255,0,255)";
    ctx.fillRect(w - Math.round(w * BAND), 0, Math.round(w * BAND), h);
  }
  return c.toBuffer("image/jpeg", { quality: 0.95 });
}

/** 이미지 대회를 심고 그림 파일을 세로 · 가로 띠 그림으로 바꾼다. `mediaKind` 는 대회 종류(원장 D-90). */
async function seedBandTournament(id: string, mediaKind?: "image"): Promise<void> {
  await seedImageTournament(id);
  const bucket = adminApp().storage().bucket();
  for (let i = 0; i < 48; i++) {
    const body = bandImage(i % 2 === 0);
    const path = `entry-images/tournaments/${id}/${i}.jpg`;
    await bucket.file(path).save(body, { contentType: "image/jpeg", resumable: false });
    await bucket.file(path.replace(/\.jpg$/, "_600.jpg")).save(body, { contentType: "image/jpeg", resumable: false });
  }
  if (mediaKind) await db().collection("tournaments").doc(id).update({ mediaKind });
}

type Rgb = [number, number, number];
const isRed = ([r, g, b]: Rgb) => r > 230 && g < 70 && b < 70;
const isBlue = ([r, g, b]: Rgb) => r < 70 && g < 70 && b > 230;
const isGreen = ([r, g, b]: Rgb) => r < 70 && g > 230 && b < 70;
const isMagenta = ([r, g, b]: Rgb) => r > 230 && g < 70 && b > 230;

/** 칸 캡처에서 띠 색이 보이는 픽셀 수. */
async function bandsIn(box: Locator): Promise<{ red: number; blue: number; green: number; magenta: number }> {
  const png = await box.screenshot({ animations: "disabled" });
  const img = await loadImage(png);
  const c = createCanvas(img.width, img.height);
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data as Uint8ClampedArray;
  const out = { red: 0, blue: 0, green: 0, magenta: 0 };
  for (let p = 0; p < data.length; p += 4) {
    const px: Rgb = [data[p], data[p + 1], data[p + 2]];
    if (isRed(px)) out.red++;
    else if (isBlue(px)) out.blue++;
    else if (isGreen(px)) out.green++;
    else if (isMagenta(px)) out.magenta++;
  }
  return out;
}

/** 칸의 그림이 세로 사진(짝수 엔트리)인가 — 그림 주소의 파일 번호로 본다. */
async function isPortraitEntry(box: Locator): Promise<boolean> {
  const src = (await box.getByTestId("stage-still").getAttribute("src")) ?? "";
  const n = Number(decodeURIComponent(src).match(/\/(\d+)\.jpg/)?.[1] ?? "-1");
  expect(n, src).toBeGreaterThanOrEqual(0);
  return n % 2 === 0;
}

/** 세로 사진은 위 빨강 · 아래 파랑 띠, 가로 사진은 왼쪽 초록 · 오른쪽 자홍 띠가 칸 안에 모두 보인다(안 잘림). */
async function expectWholePhoto(box: Locator): Promise<void> {
  await expect(box.getByTestId("stage-still")).toBeVisible();
  await expect
    .poll(async () => box.getByTestId("stage-still").evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0))
    .toBe(true);
  expect(await box.getByTestId("stage-still-blur").evaluate((el) => getComputedStyle(el).filter)).toBe("blur(9px) brightness(0.85)");
  await expectEdgeFade(box);
  const bands = await bandsIn(box);
  if (await isPortraitEntry(box)) {
    expect(bands.red, JSON.stringify(bands)).toBeGreaterThan(50);
    expect(bands.blue, JSON.stringify(bands)).toBeGreaterThan(50);
  } else {
    expect(bands.green, JSON.stringify(bands)).toBeGreaterThan(50);
    expect(bands.magenta, JSON.stringify(bands)).toBeGreaterThan(50);
  }
}

/** 사진 끝을 부드럽게 6% — 맞닿는 두 끝만 투명 · 앞 사진 = 통째로 크기 · 맞닿지 않는 끝의 띠는 그대로. */
async function expectEdgeFade(box: Locator): Promise<void> {
  const portrait = await isPortraitEntry(box);
  const still = box.getByTestId("stage-still");
  await expect(still).toHaveAttribute("data-fade", portrait ? "x" : "y");
  const boxR = await rect(box);
  const img = await rect(still);
  // 그림 600×900 / 900×600 → 정사각형 칸 안 통째로 = 긴 쪽이 칸에 맞고 짧은 쪽은 2/3.
  const longSide = Math.min(boxR.width, boxR.height);
  const [ew, eh] = portrait ? [longSide * (2 / 3), longSide] : [longSide, longSide * (2 / 3)];
  expect(Math.abs(img.width - ew), `앞 사진 너비 ${img.width} ≠ ${ew}`).toBeLessThanOrEqual(1.5);
  expect(Math.abs(img.height - eh), `앞 사진 높이 ${img.height} ≠ ${eh}`).toBeLessThanOrEqual(1.5);
  expect(Math.abs(img.x + img.width / 2 - (boxR.x + boxR.width / 2))).toBeLessThanOrEqual(1.5);
  expect(Math.abs(img.y + img.height / 2 - (boxR.y + boxR.height / 2))).toBeLessThanOrEqual(1.5);
  const mask = await still.evaluate((el) => {
    const cs = getComputedStyle(el);
    return cs.maskImage || cs.webkitMaskImage || "";
  });
  // 브라우저는 방향을 "90deg"(왼→오) 로 적고, 기본 방향(위→아래)은 빼고 적는다. 6cqw 는 칸 너비의 6% px 로 바뀐다.
  expect(mask).toMatch(/^linear-gradient\(/);
  if (portrait) expect(mask).toMatch(/^linear-gradient\((to right|90deg), /);
  else expect(mask).not.toMatch(/to right|90deg/);
  const fadePx = Number(mask.match(/rgb\(0, 0, 0\) ([\d.]+)px/)?.[1] ?? "NaN");
  expect(Math.abs(fadePx - boxR.width * 0.06), `부드럽게 너비 ${fadePx}px ≠ 칸 ${boxR.width} × 6%`).toBeLessThanOrEqual(0.5);

  const png = await box.screenshot({ animations: "disabled" });
  const shotImg = await loadImage(png);
  const c = createCanvas(shotImg.width, shotImg.height);
  const ctx = c.getContext("2d");
  ctx.drawImage(shotImg, 0, 0);
  const sx = shotImg.width / boxR.width;
  const at = (x: number, y: number): Rgb => {
    const d = ctx.getImageData(Math.round((x - boxR.x) * sx), Math.round((y - boxR.y) * sx), 1, 1).data;
    return [d[0], d[1], d[2]];
  };
  if (portrait) {
    const y = img.y + img.height * BAND * 0.5; // 위 빨강 띠 가운데 높이
    expect(isRed(at(img.x + img.width / 2, y)), `가운데 ${at(img.x + img.width / 2, y)}`).toBe(true);
    expect(isRed(at(img.x + 1, y)), `왼쪽 끝 ${at(img.x + 1, y)}`).toBe(false);
    expect(isRed(at(img.x + img.width - 2, y)), `오른쪽 끝 ${at(img.x + img.width - 2, y)}`).toBe(false);
  } else {
    const x = img.x + img.width * BAND * 0.5; // 왼쪽 초록 띠 가운데
    expect(isGreen(at(x, img.y + img.height / 2)), `가운데 ${at(x, img.y + img.height / 2)}`).toBe(true);
    expect(isGreen(at(x, img.y + 1)), `위 끝 ${at(x, img.y + 1)}`).toBe(false);
    expect(isGreen(at(x, img.y + img.height - 2)), `아래 끝 ${at(x, img.y + img.height - 2)}`).toBe(false);
  }
}

async function rect(l: Locator) {
  const b = await l.boundingBox();
  expect(b).not.toBeNull();
  return b!;
}

async function openStage(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(page.getByTestId("stage-still").first()).toBeVisible({ timeout: 30_000 });
  const intro = page.getByTestId("arena-intro");
  if (await intro.isVisible()) await page.getByTestId("arena-intro-start").click();
  await expect(intro).toHaveCount(0);
  // [시작]을 누른 마우스가 칸 위에 남으면 그 칸이 '보는 중'이 되고 옆 칸은 채도가 낮아진다(의도된 표시) —
  // 띠 색을 재기 전에 마우스를 무대 밖으로 옮겨 두 칸 모두 원래 색으로 둔다.
  await page.mouse.move(2, 2);
  await expect(page.locator('[data-testid^="stage-box-"][data-dimmed="true"]')).toHaveCount(0);
}

/** 두 칸 = 같은 크기 정사각형. */
async function expectSquarePair(page: Page): Promise<{ w: number }> {
  // 메뉴가 숨거나(휴대폰 가로) 글꼴이 늦게 오면 무대를 다시 재고, 칸은 새 크기로 0.3초 움직인다 — 멈춘 뒤 잰다.
  let last = "";
  await expect
    .poll(async () => {
      const now = JSON.stringify(await Promise.all(["L", "R"].map((s) => rect(page.getByTestId(`stage-box-${s}`)))));
      const stable = now === last;
      last = now;
      return stable;
    }, { intervals: [350], timeout: 10_000 })
    .toBe(true);
  const l = await rect(page.getByTestId("stage-box-L"));
  const r = await rect(page.getByTestId("stage-box-R"));
  expect(Math.abs(l.width - l.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(l.width - r.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(l.height - r.height)).toBeLessThanOrEqual(1);
  return { w: Math.round(l.width) };
}

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

test("① 컴퓨터 1440×900 — 정사각형 두 칸 · 사진 통째로 · 마우스를 올려도 크기 그대로", async ({ page }) => {
  await seedBandTournament("imgSq1", "image");
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = collectConsoleErrors(page);
  await openStage(page, "/arena/imgSq1?lang=ko");
  await expect(page.getByTestId("split-stage")).toHaveAttribute("data-stage-shape", "square");
  const before = await expectSquarePair(page);
  expect(before.w).toBeGreaterThan(400);
  await expectWholePhoto(page.getByTestId("stage-box-L"));
  await expectWholePhoto(page.getByTestId("stage-box-R"));
  await page.screenshot({ path: shot("stage-1440x900.png") });

  // 마우스를 올려도 커지지 않는다(이미지 대회 · 대표 2026-12-21). 옆 칸 채도 낮춤은 그대로.
  await page.getByTestId("stage-box-L").hover();
  await page.waitForTimeout(500);
  const after = await expectSquarePair(page);
  expect(after.w).toBe(before.w);
  await expect(page.getByTestId("stage-box-R")).toHaveAttribute("data-dimmed", "true");
  await expect(page.getByTestId("stage-player")).toHaveCount(0);
  await page.screenshot({ path: shot("stage-1440x900-hover.png") });
  await expectNoForbiddenWords(page);
  await expectNoConsoleErrors(errors);
});

test("② 휴대폰 390×844 — A안(좌우 나란히 · 이름 버튼 바로 아래) · B안(?imgStage=stack) · 가로 844×390", async ({ page }) => {
  await seedBandTournament("imgSq2"); // 대회 종류 칸이 없는 옛 이미지 대회 — 엔트리로 판단
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = collectConsoleErrors(page);
  await openStage(page, "/arena/imgSq2?lang=ko");
  const stage = page.getByTestId("split-stage");
  await expect(stage).toHaveAttribute("data-stage-shape", "square");
  await expect(stage).toHaveAttribute("data-stage-arrange", "side");
  const a = await expectSquarePair(page);
  expect(a.w).toBe(177);
  const boxL = await rect(page.getByTestId("stage-box-L"));
  const boxR = await rect(page.getByTestId("stage-box-R"));
  expect(Math.abs(boxL.y - boxR.y)).toBeLessThanOrEqual(1); // 나란히
  for (const [box, side] of [[boxL, "left"], [boxR, "right"]] as const) {
    const btn = await rect(page.getByTestId(`vote-${side}`));
    expect(Math.abs(btn.x - box.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(btn.width - box.width)).toBeLessThanOrEqual(1);
    expect(btn.y).toBeGreaterThanOrEqual(box.y + box.height);
    expect(btn.y - (box.y + box.height)).toBeLessThanOrEqual(20); // 사진 바로 아래
  }
  await expectWholePhoto(page.getByTestId("stage-box-L"));
  await expectWholePhoto(page.getByTestId("stage-box-R"));
  await expect(page.getByTestId("stage-rotate-hint")).toBeVisible();
  // 탭해도 커지지 않는다
  await page.getByTestId("stage-box-L").click();
  await page.waitForTimeout(500);
  expect((await expectSquarePair(page)).w).toBe(177);
  await page.screenshot({ path: shot("stage-390x844-A.png") });

  // B안 — 위아래
  await openStage(page, "/arena/imgSq2?lang=ko&imgStage=stack");
  await expect(stage).toHaveAttribute("data-stage-arrange", "stack");
  // 처음부터 B안으로 그린다 — A안 크기(177)를 거치지 않는다.
  const b = await expectSquarePair(page);
  expect(b.w).toBeGreaterThan(177);
  const top = await rect(page.getByTestId("stage-box-L"));
  const bottom = await rect(page.getByTestId("stage-box-R"));
  expect(bottom.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
  expect(b.w).toBeGreaterThanOrEqual(120);
  await expectWholePhoto(page.getByTestId("stage-box-L"));
  await page.screenshot({ path: shot("stage-390x844-B.png") });

  // 휴대폰 가로 — 두 칸 나란히 정사각형
  await page.setViewportSize({ width: 844, height: 390 });
  await openStage(page, "/arena/imgSq2?lang=ko");
  await expect(page.getByTestId("split-stage")).toHaveAttribute("data-stage-mode", "landscape");
  await expectSquarePair(page);
  for (const [side, btnId] of [["L", "vote-left"], ["R", "vote-right"]] as const) {
    const box = await rect(page.getByTestId(`stage-box-${side}`));
    const btn = await rect(page.getByTestId(btnId));
    expect(Math.abs(btn.x - box.x), `가로 ${side} 이름 버튼이 칸 바로 아래`).toBeLessThanOrEqual(1);
    expect(Math.abs(btn.width - box.width)).toBeLessThanOrEqual(1);
  }
  await expectWholePhoto(page.getByTestId("stage-box-R"));
  await page.screenshot({ path: shot("stage-844x390.png") });
  await expectNoForbiddenWords(page);
  await expectNoConsoleErrors(errors);
});

test("③ 결승 세 칸 — 1440 정사각형 맞붙임 · 390 A안 위 두 칸 + 아래 한 칸 · 사진 통째로", async ({ page }) => {
  test.setTimeout(300_000);
  await seedBandTournament("imgSq3", "image");
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStage(page, "/arena/imgSq3?lang=ko");
  // 결승까지 고른다 (24 + 12 + 6 + 3 = 45번). 라운드 전환 안내는 닫는다.
  const transition = page.getByTestId("round-transition");
  for (let pick = 0; pick < 45; pick++) {
    await expect(page.getByTestId("vote-left")).toBeVisible({ timeout: 60_000 });
    if (await transition.isVisible()) {
      const advance = page.getByTestId("round-advance");
      if (await advance.isVisible()) await advance.click().catch(() => undefined);
      await expect(transition).toHaveCount(0, { timeout: 15_000 });
    }
    if ((await page.getByTestId("vote-mid").count()) > 0) break;
    const before = await page.getByTestId("vote-left").innerText();
    await page.waitForTimeout(1600);
    await page.getByTestId("vote-left").click();
    await expect
      .poll(async () => (await transition.isVisible()) || (await page.getByTestId("vote-mid").count()) > 0 || (await page.getByTestId("vote-left").innerText().catch(() => before)) !== before, { timeout: 60_000 })
      .toBe(true);
  }
  if (await transition.isVisible()) {
    const advance = page.getByTestId("round-advance");
    if (await advance.isVisible()) await advance.click().catch(() => undefined);
    await expect(transition).toHaveCount(0, { timeout: 15_000 });
  }
  const final = page.getByTestId("final-stage");
  await expect(final).toBeVisible({ timeout: 60_000 });
  await expect(final).toHaveAttribute("data-stage-shape", "square");
  const sides = ["L", "M", "R"] as const;
  const boxes = await Promise.all(sides.map((s) => rect(page.getByTestId(`stage-box-${s}`))));
  for (const b of boxes) {
    expect(Math.abs(b.width - b.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(b.width - boxes[0].width)).toBeLessThanOrEqual(1);
  }
  for (const s of sides) await expectWholePhoto(page.getByTestId(`stage-box-${s}`));
  await page.getByTestId("stage-box-M").hover();
  await page.waitForTimeout(500);
  expect(Math.round((await rect(page.getByTestId("stage-box-M"))).width)).toBe(Math.round(boxes[1].width));
  await page.screenshot({ path: shot("final-1440x900.png") });

  // 같은 결승을 휴대폰 세로로 — A안: 위 두 칸 나란히 + 아래 한 칸 가운데, 칸마다 바로 아래 이름 버튼.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(final).toHaveAttribute("data-stage-arrange", "side");
  await expect.poll(async () => Math.round((await rect(page.getByTestId("stage-box-L"))).width)).toBe(177);
  const [l, m, r] = await Promise.all(sides.map((s) => rect(page.getByTestId(`stage-box-${s}`))));
  expect(Math.abs(l.y - m.y)).toBeLessThanOrEqual(1);
  expect(r.y).toBeGreaterThan(l.y + l.height);
  expect(Math.abs(r.x + r.width / 2 - 195)).toBeLessThanOrEqual(2);
  for (const s of sides) await expectWholePhoto(page.getByTestId(`stage-box-${s}`));
  // 이름 버튼 아래 출처 글자가 아래 칸 · 맨 아래 안내 한 줄과 겹치지 않는다(2026-12-21 캡처에서 겹쳤다).
  const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const foot = await rect(final.locator("p").last());
  const others = [...(await Promise.all(sides.map((s) => rect(page.getByTestId(`stage-box-${s}`))))), foot];
  const sources = page.getByTestId("stage-source");
  await expect(sources).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    const src = await rect(sources.nth(i));
    for (const o of others) expect(overlap(src, o), `출처 ${i} 가 겹침`).toBe(false);
  }
  await page.screenshot({ path: shot("final-390x844-A.png"), fullPage: true });
  await expectNoForbiddenWords(page);
});

test("④ 영상 대회 무대는 그대로 — 16:9 · wide", async ({ page }) => {
  await seedVideoTournament("vidSq");
  await stubYouTubeImages(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/arena/vidSq?lang=ko");
  const stage = page.getByTestId("split-stage");
  await expect(stage).toHaveAttribute("data-stage-ready", "true", { timeout: 30_000 });
  await expect(stage).toHaveAttribute("data-stage-shape", "wide");
  const l = await rect(page.getByTestId("stage-box-L"));
  expect(Math.abs(l.width / l.height - 16 / 9)).toBeLessThan(0.02);
  await expect(page.getByTestId("stage-still")).toHaveCount(0);
  // STAGE-EDGE-FADE — 영상 칸에는 사진 끝 부드럽게 표시가 없다(크기 기준 칸 · 투명 끝 모두 그림 칸에만).
  await expect(page.locator("[data-still]")).toHaveCount(0);
  await expect(page.locator("[data-fade]")).toHaveCount(0);
  await page.screenshot({ path: shot("video-stage-1440x900.png") });
});
