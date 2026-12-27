/**
 * STAGE-BLUR-LAB (대표 2026-12-27) — 관리자 전용 흐린 배경 비교 시험 페이지 /admin/lab/stage-blur (에뮬레이터).
 *
 * 실서비스 엔트리 셋과 같은 문서 번호 · 같은 원본 크기(세로 720×1280 · 가로 1600×1068 · 1280×1600)로 시험 그림을 심는다.
 *   ① 관리자: 사진 셋 × 12 칸 = 36 칸 · 칸 크기 544 / 177 · 뒤 그림 필터(밝기 4 · 흐림 고정 9px / 칸 비례 2.9px) · 값 글자
 *   ② 로그인 안 한 사람: 칸을 못 본다(관리자 문)
 *   ③ 실서비스 무대 흐림 CSS = 대표가 고른 값(9px 고정 · 밝기 0.85 · 2026-12-27)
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

const EVIDENCE = join(__dirname, "..", "..", "outputs", "stage-blur-lab-evidence");
mkdirSync(EVIDENCE, { recursive: true });
const shot = (name: string) => join(EVIDENCE, name);

const requireFn = createRequire(join(__dirname, "..", "..", "functions", "package.json"));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createCanvas } = requireFn("canvas");

const SIZES: Record<string, [number, number]> = { portrait: [720, 1280], landscape: [1600, 1068], nearSquare: [1280, 1600] };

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
}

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
