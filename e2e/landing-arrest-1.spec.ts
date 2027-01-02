/**
 * LANDING-ARREST-1 E2E — '체포하겠어' 커버(영상 대회)가 랜딩 첫 장면 · 터쿼이즈 빛 · [참가하기] → 그 대회 매치 무대.
 *
 * playwright.landing.config.ts 의 런칭 뒤 서버(3401). 2027-01-02 실서비스처럼 런칭 대회 둘(4 · 5번)을 마감시켜
 * 화면에 매치 3개만 남긴 상태로 본다. 라이징 스타는 실서비스와 같은 이미지 대회로 심는다.
 * 합격 기준 그림과 비교할 캡처(글자 · VS 를 숨긴 무대)는 test-results-landing/precheck/arrest1-still-1440 에 둔다.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { LANDING_PORTS } from "../playwright.landing.config";
import { collectConsoleErrors, db, expectNoConsoleErrors, resetEmulators, seedImageTournament, stubYouTubeImages, stubYouTubePlayer } from "./emulator/helpers";
import { seedLandingTournaments } from "./landingSeed";
import { LANDING_MATCHES } from "../lib/landing/matches";

const POST = `http://localhost:${LANDING_PORTS.post}`;
const SHOTS = path.join(__dirname, "..", "test-results-landing", "precheck");
const ARREST = "TKxEtZwkEEkGGOAxXgzs";
const RISING_STAR = "wnOUAYRlSph66q9ihguH";
const BESTIE = "tuINHUkLVJOrQQCTXzmW";
const LIVE = [ARREST, RISING_STAR, BESTIE];
mkdirSync(SHOTS, { recursive: true });

async function shot(page: Page, name: string) {
  const body = await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  await test.info().attach(name, { body, contentType: "image/png" });
}

type Rgb = [number, number, number];
/** 화면 한 구역의 평균 색. */
async function mean(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<Rgb> {
  const png = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
    return sum.map((v) => Math.round(v / (d.length / 4))) as [number, number, number];
  }, png);
}

test.beforeEach(async ({ page }) => {
  await resetEmulators();
  await seedLandingTournaments({ closedOrders: [4, 5] });
  const rising = LANDING_MATCHES.find((m) => m.tournamentId === RISING_STAR)!;
  await seedImageTournament(RISING_STAR);
  await db().collection("tournaments").doc(RISING_STAR).update({ title: rising.title.ko, titleI18n: rising.title, mediaKind: "image", featured: false, e2e: true });
  await page.context().addCookies([{ name: "wc48_consent", value: `1.0.${Date.now() - 86_400_000}`, url: POST }]);
  await stubYouTubeImages(page);
  await stubYouTubePlayer(page);
});

for (const width of [1440, 390] as const) {
  const height = width === 390 ? 844 : 1000;

  test(`1번 시안 · ${width} — 첫 장면 = '체포하겠어' 커버 · 01 / 03 · 작은 그림 3장 한 줄 · [참가하기] → 그 대회 매치 무대`, async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await expect(page.getByTestId("landing-title-1")).toContainText("01 / 03");
    await expect(page.getByTestId("landing-title-1")).toContainText("아일릿 '체포하겠어' 커버 댄스 최강전 48");
    const imgs = page.getByTestId("landing-match-1").locator("img");
    await imgs.evaluateAll((els) => Promise.all(els.map((el) => (el as HTMLImageElement).decode())));
    expect(await imgs.evaluateAll((els) => els.map((el) => [el.getAttribute("src"), (el as HTMLImageElement).naturalWidth]))).toEqual([
      ["/landing/m7/bA.jpg", 880],
      ["/landing/m7/bB.jpg", 880],
      ["/landing/m7/fA.webp", 880],
      ["/landing/m7/fB.webp", 880],
    ]);
    const thumbs = await page.getByTestId("landing-thumbs-1").locator("> span").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().y)));
    expect(thumbs).toHaveLength(3);
    expect(new Set(thumbs).size).toBe(1);
    expect(await page.locator('a[data-testid^="landing-pick-"]').evaluateAll((els) => els.map((el) => el.getAttribute("href")))).toEqual(LIVE.map((id) => `/arena/${id}`));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, `arrest1-rising-${width}`);
    await page.getByTestId("landing-pick-1").click();
    await page.waitForURL(`**/arena/${ARREST}**`);
    await expect(page.getByTestId("stage-name").first()).toBeVisible({ timeout: 30_000 });
    await shot(page, `arrest1-arena-${width}`);
    await expectNoConsoleErrors(errors);
  });

  test(`2번 시안 · ${width} — 매치 3개가 두 번씩 · 정면 = '체포하겠어' 커버 · 이웃 스크린 사이 20px · 끝이 이어진다`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    await page.goto(`${POST}/?lang=ko&landing=2`);
    const ids = await page.locator('a[data-testid^="landing-screen-"]').evaluateAll((els) => els.map((el) => el.getAttribute("href")!.split("/").pop()));
    expect(ids).toEqual([...LIVE, ...LIVE]);
    await expect(page.getByTestId("landing-screen-0").locator("img")).toHaveAttribute("src", "/landing/m7/s.jpg");
    // 마지막 스크린(5)이 첫 스크린(0)의 왼쪽 이웃이다 — 끝이 이어진다.
    const [c, r, l] = await Promise.all([0, 1, 5].map(async (i) => (await page.getByTestId(`landing-screen-${i}`).boundingBox())!));
    const want = 20 * (c.width / 580);
    expect(Math.abs(r.x - (c.x + c.width) - want)).toBeLessThanOrEqual(1);
    expect(Math.abs(c.x - (l.x + l.width) - want)).toBeLessThanOrEqual(1);
    await shot(page, `arrest1-cinema-${width}`);
  });
}

test("높이 든 손과 머리가 잘리지 않는다 — 합격 기준 그림과 같은 자리(글자 · VS 를 숨긴 무대)", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${POST}/?lang=ko&landing=1`);
  await page.getByTestId("landing-match-1").locator("img").evaluateAll((els) => Promise.all(els.map((el) => (el as HTMLImageElement).decode())));
  await page.addStyleTag({ content: '[data-testid^="landing-info-"],[data-testid^="landing-vs-"]{visibility:hidden!important}' });
  const frame = page.getByTestId("landing-frame");
  await frame.screenshot({ path: path.join(SHOTS, "arrest1-still-1440.png") });
  const f = (await frame.boundingBox())!;
  // 기준 그림에서 읽은 자리: 왼쪽 팀 든 손(155,118) · 둘째 든 손(516,160) — 살색(붉은 기가 파랑보다 뚜렷이 크다).
  for (const [x, y] of [[155, 118], [516, 160]]) {
    const c = await mean(page, { x: f.x + x - 3, y: f.y + y - 3, width: 6, height: 6 });
    expect(c[0] - c[2], `살색 ${x},${y} = ${c}`).toBeGreaterThan(30);
  }
});

test("빛 — '체포하겠어' 커버는 터쿼이즈(초록 기운이 도는 청록) · 베스티의 파랑과 구분된다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${POST}/?lang=ko&landing=1`);
  await page.mouse.move(5, 990);
  const seen: Rgb[] = [];
  for (const i of [0, 1, 2]) {
    await expect(page.getByTestId("landing-rising")).toHaveAttribute("data-seq", String(i), { timeout: 15_000 });
    await page.waitForTimeout(2500);
    if (i !== 1) await shot(page, `arrest1-glow-${i === 0 ? "turquoise" : "bestie"}`);
    const hide = await page.addStyleTag({ content: '[data-testid="landing-stage"],[data-testid^="landing-info-"]{opacity:0!important}' });
    const f = (await page.getByTestId("landing-frame").boundingBox())!;
    seen.push(await mean(page, { x: f.x + 620, y: f.y + 180, width: 200, height: 40 }));
    await hide.evaluate((el) => (el as Element).remove());
  }
  const [arrest, rising, bestie] = seen;
  writeFileSync(path.join(SHOTS, "arrest1-glow.json"), JSON.stringify({ arrest, rising, bestie }, null, 1));
  console.log("빛", JSON.stringify({ arrest, rising, bestie }));
  // 청록 = 초록과 파랑이 비슷하고 빨강이 가장 적다. 베스티 = 파랑이 초록의 두 배를 넘는다.
  expect(arrest[1]).toBeGreaterThan(arrest[0] * 2);
  expect(arrest[1] / arrest[2]).toBeGreaterThan(0.75);
  expect(bestie[1] / bestie[2]).toBeLessThan(0.5);
});
