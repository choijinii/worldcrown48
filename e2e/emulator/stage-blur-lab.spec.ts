/**
 * STAGE-BLUR-LAB (대표 2026-12-27) — 관리자 전용 흐린 배경 비교 시험 페이지 /admin/lab/stage-blur (에뮬레이터).
 *
 * 실서비스 엔트리 셋과 같은 문서 번호 · 같은 원본 크기(세로 720×1280 · 가로 1600×1068 · 1280×1600)로 시험 그림을 심는다.
 *   ① 관리자: 사진 셋 × 12 칸 = 36 칸 · 칸 크기 544 / 177 · 뒤 그림 필터(밝기 4 · 흐림 고정 9px / 칸 비례 2.9px) · 값 글자
 *   ② 로그인 안 한 사람: 칸을 못 본다(관리자 문)
 *   ③ 실서비스 무대 흐림 CSS = 대표가 고른 값(9px 고정 · 밝기 0.85 · 2026-12-27)
 *   ④ "사진 끝을 부드럽게"(대표 2026-12-29): 사진 넷 × 8 칸 = 32 칸 · 앞 사진 = 차지하는 크기로 가운데 ·
 *      맞닿는 쪽 끝만 투명해짐(픽셀로 잰다 — 시험 그림 네 끝에 흰 띠, 0% 칸은 흰색 · 10% 칸은 흐린 배경색) ·
 *      맞닿지 않는 쪽 끝은 그대로 흰색 · 뒤 흐림 9px · 밝기 0.85
 * 캡처: 컴퓨터 1440×900 · 휴대폰 390×844 → outputs/stage-blur-lab-evidence/
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  adminApp,
  collectConsoleErrors,
  db,
  dismissConsent,
  expectNoConsoleErrors,
  resetEmulators,
  seedCategories,
  signInAsAdmin,
  storageUrl,
} from "./helpers";
import { LAB_PHOTOS } from "../../lib/arena/stageBlurLab";
import { EDGE_FADE_PHOTOS, photoRect } from "../../lib/arena/stageEdgeFadeLab";

const EVIDENCE = join(__dirname, "..", "..", "outputs", "stage-blur-lab-evidence");
mkdirSync(EVIDENCE, { recursive: true });
const shot = (name: string) => join(EVIDENCE, name);

const requireFn = createRequire(join(__dirname, "..", "..", "functions", "package.json"));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createCanvas, loadImage } = requireFn("canvas");

const SIZES: Record<string, [number, number]> = { portrait: [720, 1280], landscape: [1600, 1068], nearSquare: [1280, 1600] };
/** "사진 끝을 부드럽게" 에만 쓰는 두 장(리브 · 이안)과 같은 원본 크기. 나머지 둘은 위 LAB_PHOTOS 와 같은 문서. */
const EDGE_ONLY_SIZES: Record<string, [number, number]> = { liv: [640, 1136], ian: [1200, 1600] };
const EDGE_BAND = 0.05;

/** 가운데에서 바깥으로 색이 바뀌는 그림 — 흐림 · 밝기 차이가 캡처에 보이게. */
function testImage(w: number, h: number, hue: number): Buffer {
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, Math.max(w, h) / 2);
  g.addColorStop(0, `hsl(${hue},80%,70%)`);
  g.addColorStop(1, `hsl(${(hue + 120) % 360},70%,35%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgb(250,250,250)";
  ctx.fillRect(w * 0.4, h * 0.2, w * 0.2, h * 0.2);
  // 네 끝 흰 띠 — 사진 끝이 투명해지는지 픽셀로 재려고(④).
  const bx = Math.round(w * EDGE_BAND);
  const by = Math.round(h * EDGE_BAND);
  ctx.fillRect(0, 0, bx, h);
  ctx.fillRect(w - bx, 0, bx, h);
  ctx.fillRect(0, 0, w, by);
  ctx.fillRect(0, h - by, w, by);
  return c.toBuffer("image/jpeg", { quality: 0.9 });
}

async function seedLabPhotos(): Promise<void> {
  const bucket = adminApp().storage().bucket();
  let hue = 10;
  for (const p of LAB_PHOTOS) {
    const [w, h] = SIZES[p.kind];
    const path = `entry-images/tournaments/labT/${p.kind}.jpg`;
    await bucket.file(path).save(testImage(w, h, hue), { contentType: "image/jpeg", resumable: false });
    hue += 110;
    await db()
      .collection("contestants")
      .doc(p.contestantId)
      .set({
        tournamentId: "labT",
        hostUid: "e2e-admin",
        order: 1,
        name: `시험-${p.kind}`,
        media: { type: "image", image: { url: storageUrl(path), storagePath: path, origin: "url", width: w, height: h, addedAt: 1 } },
      });
  }
  for (const p of EDGE_FADE_PHOTOS.filter((x) => x.key in EDGE_ONLY_SIZES)) {
    const [w, h] = EDGE_ONLY_SIZES[p.key];
    const path = `entry-images/tournaments/labT/${p.key}.jpg`;
    await bucket.file(path).save(testImage(w, h, hue), { contentType: "image/jpeg", resumable: false });
    hue += 70;
    await db()
      .collection("contestants")
      .doc(p.contestantId)
      .set({
        tournamentId: "labT",
        hostUid: "e2e-admin",
        order: 1,
        name: `시험-${p.key}`,
        media: { type: "image", image: { url: storageUrl(path), storagePath: path, origin: "url", width: w, height: h, addedAt: 1 } },
      });
  }
}

const EDGE_SIZES: Record<string, [number, number]> = { ...EDGE_ONLY_SIZES, landscape: SIZES.landscape, nearSquare: SIZES.nearSquare };

async function openLab(page: Page): Promise<void> {
  await page.goto("/admin/lab/stage-blur?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("blur-lab-cell")).toHaveCount(36);
  // 그림 72장(칸마다 두 겹)이 다 읽힐 때까지
  await page.waitForFunction(() => {
    const imgs = Array.from(document.querySelectorAll<HTMLImageElement>("[data-testid=blur-lab] img"));
    return imgs.length === 72 && imgs.every((i) => i.complete && i.naturalWidth > 0);
  });
}

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
  await seedLabPhotos();
});

test("① 관리자: 36 칸 · 칸 크기 544 / 177 · 필터 · 값 글자 · 캡처(컴퓨터 1440×900)", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectConsoleErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLab(page);

  const cells = page.getByTestId("blur-lab-cell");
  const facts = await cells.evaluateAll((els) =>
    els.map((el) => {
      const box = el.querySelector<HTMLElement>("[data-testid=blur-lab-box]")!.getBoundingClientRect();
      const blur = getComputedStyle(el.querySelector("[data-testid=blur-lab-still-blur]")!).filter;
      const fit = getComputedStyle(el.querySelector("[data-testid=blur-lab-still]")!).objectFit;
      return {
        box: el.getAttribute("data-box"),
        mode: el.getAttribute("data-mode"),
        b: el.getAttribute("data-brightness"),
        w: Math.round(box.width),
        h: Math.round(box.height),
        blur,
        fit,
        label: el.querySelector("[data-testid=blur-lab-label]")!.textContent,
      };
    }),
  );
  expect(facts.filter((f) => f.box === "544" && f.w === 544 && f.h === 544)).toHaveLength(12);
  expect(facts.filter((f) => f.box === "177" && f.w === 177 && f.h === 177)).toHaveLength(24);
  expect(facts.every((f) => f.fit === "contain")).toBe(true);
  for (const f of facts) {
    const px = f.mode === "proportional" ? "2.9px" : "9px";
    expect(f.blur).toBe(`blur(${px}) brightness(${f.b})`);
    expect(f.label).toContain(`흐림 ${px}`);
  }
  expect(new Set(facts.map((f) => f.b))).toEqual(new Set(["0.85", "0.9", "0.95", "1"]));

  await page.screenshot({ path: shot("컴퓨터1440x900_첫화면.png") });
  for (const kind of ["portrait", "landscape", "nearSquare"]) {
    await page.locator(`section[data-kind=${kind}]`).screenshot({ path: shot(`컴퓨터1440_${kind}_전체.png`) });
  }
  await expectNoConsoleErrors(errors);
});

test("① 휴대폰 390×844 — 177 칸 두 개씩 나란히 · 캡처", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await openLab(page);
  const row = page.locator("section[data-kind=portrait] [data-box-row='177']");
  await row.scrollIntoViewIfNeeded();
  const rects = await row
    .getByTestId("blur-lab-box")
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ w: Math.round(r.width), top: Math.round(r.top), right: r.right })));
  expect(rects.every((r) => r.w === 177)).toBe(true);
  // 두 칸씩 나란히(같은 줄) · 화면 밖으로 넘치지 않음
  expect(rects[1].top).toBe(rects[0].top);
  expect(rects[1].right).toBeLessThanOrEqual(390);
  await page.screenshot({ path: shot("휴대폰390x844_세로사진_177칸.png") });
  for (const kind of ["portrait", "landscape", "nearSquare"]) {
    await page.locator(`section[data-kind=${kind}] [data-box-row='177']`).screenshot({ path: shot(`휴대폰390_${kind}_177칸.png`) });
  }
});

test("② 로그인 안 한 사람은 칸을 못 본다", async ({ page }) => {
  await page.goto("/admin/lab/stage-blur?lang=ko");
  await page.waitForTimeout(3000);
  await expect(page.getByTestId("blur-lab-cell")).toHaveCount(0);
});

test("③ 실서비스 무대 흐림 CSS = 대표가 고른 값(9px 고정 · 밝기 0.85)", async () => {
  const cssText = readFileSync(join(__dirname, "..", "..", "components", "arena", "stage.module.css"), "utf8");
  expect(cssText).toContain("filter: blur(var(--arena-still-blur, 9px)) brightness(0.85);");
});

type Px = [number, number, number];
/** 칸 캡처의 (x, y) 픽셀. */
async function pixelsOf(page: Page, photo: string, box: number, pct: number, points: [number, number][]): Promise<Px[]> {
  const el = page.locator(`[data-testid=edge-lab-cell][data-photo=${photo}][data-box='${box}'][data-pct='${pct}'] [data-testid=edge-lab-box]`);
  await el.scrollIntoViewIfNeeded();
  const img = await loadImage(await el.screenshot({ animations: "disabled" }));
  const c = createCanvas(img.width, img.height);
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const k = img.width / box;
  return points.map(([x, y]) => {
    const d = ctx.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data as Uint8ClampedArray;
    return [d[0], d[1], d[2]] as Px;
  });
}
const isWhite = ([r, g, b]: Px) => r > 230 && g > 230 && b > 230;

test("④ 사진 끝을 부드럽게 — 32 칸 · 앞 사진 자리 · 맞닿는 쪽만 투명 · 캡처", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectConsoleErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLab(page);
  await expect(page.getByTestId("edge-lab-cell")).toHaveCount(32);
  await page.waitForFunction(() => {
    const imgs = Array.from(document.querySelectorAll<HTMLImageElement>("[data-testid=edge-lab] img"));
    return imgs.length === 64 && imgs.every((i) => i.complete && i.naturalWidth > 0);
  });

  const facts = await page.getByTestId("edge-lab-cell").evaluateAll((els) =>
    els.map((el) => {
      const box = el.querySelector<HTMLElement>("[data-testid=edge-lab-box]")!.getBoundingClientRect();
      const front = el.querySelector<HTMLElement>("[data-testid=edge-lab-still]")!;
      const fr = front.getBoundingClientRect();
      const st = getComputedStyle(front);
      return {
        photo: el.getAttribute("data-photo")!,
        box: Number(el.getAttribute("data-box")),
        pct: Number(el.getAttribute("data-pct")),
        bw: box.width,
        fx: fr.left - box.left,
        fy: fr.top - box.top,
        fw: fr.width,
        fh: fr.height,
        mask: st.maskImage || st.webkitMaskImage,
        blur: getComputedStyle(el.querySelector("[data-testid=edge-lab-still-blur]")!).filter,
        label: el.querySelector("[data-testid=edge-lab-label]")!.textContent,
      };
    }),
  );
  for (const f of facts) {
    expect(Math.round(f.bw)).toBe(f.box);
    const [w, h] = EDGE_SIZES[f.photo];
    const r = photoRect(f.box, w, h);
    expect(Math.abs(f.fw - r.width), `${f.photo} ${f.box} 너비`).toBeLessThanOrEqual(0.6);
    expect(Math.abs(f.fh - r.height)).toBeLessThanOrEqual(0.6);
    expect(Math.abs(f.fx - (f.box - r.width) / 2)).toBeLessThanOrEqual(0.6);
    expect(Math.abs(f.fy - (f.box - r.height) / 2)).toBeLessThanOrEqual(0.6);
    expect(f.blur).toBe("blur(9px) brightness(0.85)");
    expect(f.label).toContain("밝기 0.85 · 흐림 9px");
    if (f.pct === 0) expect(f.mask).toBe("none");
    // 브라우저는 기본 방향 "to bottom"(위→아래)을 계산값에서 뺀다 — 가로 사진은 방향 글자 없음 · 나머지는 "to right".
    else if (f.photo === "landscape") expect(f.mask).toMatch(/^linear-gradient\(rgba\(0, 0, 0, 0\) 0px/);
    else expect(f.mask).toMatch(/^linear-gradient\(to right, /);
  }

  // 세로 사진(리브 · 544): 왼쪽 끝 안쪽 2px — 0% 는 흰 띠 · 10% 는 흐린 배경색 · 맞닿지 않는 위 끝은 10% 에서도 흰 띠.
  const liv = photoRect(544, ...EDGE_ONLY_SIZES.liv);
  const livLeft: [number, number] = [(544 - liv.width) / 2 + 2, 272];
  const livTop: [number, number] = [272 - 60, 3];
  const [l0] = await pixelsOf(page, "liv", 544, 0, [livLeft]);
  const [l10, t10] = await pixelsOf(page, "liv", 544, 10, [livLeft, livTop]);
  expect(isWhite(l0), JSON.stringify(l0)).toBe(true);
  expect(isWhite(l10), JSON.stringify(l10)).toBe(false);
  expect(isWhite(t10), JSON.stringify(t10)).toBe(true);

  // 가로 사진(544): 위 끝 안쪽 2px 이 투명해지고 · 맞닿지 않는 왼쪽 끝은 그대로 흰 띠.
  const land = photoRect(544, ...SIZES.landscape);
  const landTop: [number, number] = [272 + 60, (544 - land.height) / 2 + 2];
  const landLeft: [number, number] = [3, 272];
  const [g0] = await pixelsOf(page, "landscape", 544, 0, [landTop]);
  const [g10, s10] = await pixelsOf(page, "landscape", 544, 10, [landTop, landLeft]);
  expect(isWhite(g0), JSON.stringify(g0)).toBe(true);
  expect(isWhite(g10), JSON.stringify(g10)).toBe(false);
  expect(isWhite(s10), JSON.stringify(s10)).toBe(true);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: shot("사진끝_컴퓨터1440x900_첫화면.png") });
  for (const f of EDGE_FADE_PHOTOS) {
    await page.locator(`[data-testid=edge-lab] section[data-photo=${f.key}]`).screenshot({ path: shot(`사진끝_컴퓨터1440_${f.key}.png`) });
  }

  // 휴대폰 390: 177 칸 두 개씩 나란히 · 화면 밖으로 넘치지 않음.
  await page.setViewportSize({ width: 390, height: 844 });
  const row = page.locator("[data-testid=edge-lab] section[data-photo=liv] [data-box-row='177']");
  await row.scrollIntoViewIfNeeded();
  const rects = await row
    .getByTestId("edge-lab-box")
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ w: Math.round(r.width), top: Math.round(r.top), right: r.right })));
  expect(rects).toHaveLength(4);
  expect(rects.every((r) => r.w === 177)).toBe(true);
  expect(rects[1].top).toBe(rects[0].top);
  expect(rects[1].right).toBeLessThanOrEqual(390);
  for (const f of EDGE_FADE_PHOTOS) {
    await page.locator(`[data-testid=edge-lab] section[data-photo=${f.key}] [data-box-row='177']`).screenshot({ path: shot(`사진끝_휴대폰390_${f.key}_177칸.png`) });
  }
  await expectNoConsoleErrors(errors);
});
