/**
 * LANDING-DEADLINE-1 E2E — 마감된 대회는 랜딩에 없고, 남은 매치의 [참가하기]가 매치 무대로 들어간다(대표 2026-12-27).
 *
 * playwright.landing.config.ts 의 런칭 뒤 서버(3401 · 기억 시간 0)를 쓴다. 대표 대회 5개를 에뮬레이터에 심고
 * 2026-12-27 실제 상황처럼 4개(2~5번)를 마감시킨다. 두 시안 × 1440 · 390.
 * 캡처는 test-results-landing/precheck/deadline-* (사전 점검 표의 증거).
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { LANDING_PORTS } from "../playwright.landing.config";
import { collectConsoleErrors, expectNoConsoleErrors, resetEmulators, stubYouTubeImages, stubYouTubePlayer } from "./emulator/helpers";
import { seedLandingTournaments } from "./landingSeed";
import { LANDING_MATCHES } from "../lib/landing/matches";

const POST = `http://localhost:${LANDING_PORTS.post}`;
const SHOTS = path.join(__dirname, "..", "test-results-landing", "precheck");
const LIVE = LANDING_MATCHES[0];
const CLOSED = LANDING_MATCHES.slice(1);
mkdirSync(SHOTS, { recursive: true });

async function shot(page: Page, name: string, fullPage = false) {
  const body = await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
  await test.info().attach(name, { body, contentType: "image/png" });
}

test.beforeEach(async ({ page }) => {
  await resetEmulators();
  await page.context().addCookies([{ name: "wc48_consent", value: `1.0.${Date.now() - 86_400_000}`, url: POST }]);
  await stubYouTubeImages(page);
  await stubYouTubePlayer(page);
});

for (const width of [1440, 390] as const) {
  test.describe(`${width} 폭 — 4개 마감 · 1개 진행`, () => {
    test.beforeEach(async ({ page }) => {
      await seedLandingTournaments({ closedOrders: CLOSED.map((m) => m.order) });
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    });

    test(`1번 떠오르는 매치 · ${width} — 마감 4개는 없고 · 번호 01 / 01 · [참가하기] → 매치 무대`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${POST}/?lang=ko&landing=1`);
      await expect(page.getByTestId("landing-rising")).toBeVisible();
      for (const m of CLOSED) {
        await expect(page.getByTestId(`landing-match-${m.order}`)).toHaveCount(0);
        await expect(page.locator(`a[href="/arena/${m.tournamentId}"]`)).toHaveCount(0);
      }
      await expect(page.getByTestId(`landing-title-${LIVE.order}`)).toContainText("01 / 01");
      await expect(page.getByTestId(`landing-thumbs-${LIVE.order}`).locator("img")).toHaveCount(1);
      const pick = page.getByTestId(`landing-pick-${LIVE.order}`);
      await expect(pick).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await shot(page, `deadline-rising-${width}`);
      await pick.click();
      await page.waitForURL(`**/arena/${LIVE.tournamentId}**`);
      await expect(page.getByTestId("stage-name").first()).toBeVisible({ timeout: 30_000 });
      await shot(page, `deadline-rising-${width}-arena`);
      await expectNoConsoleErrors(errors);
    });

    test(`2번 영화관 스크린 · ${width} — 스크린 2장 모두 남은 매치 · 누르면 매치 무대`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${POST}/?lang=ko&landing=2`);
      await expect(page.getByTestId("landing-cinema")).toBeVisible();
      const screens = page.locator('[data-testid^="landing-screen-"][data-order]');
      await expect(screens).toHaveCount(2);
      for (const el of await screens.all()) await expect(el).toHaveAttribute("href", `/arena/${LIVE.tournamentId}`);
      for (const m of CLOSED) await expect(page.locator(`a[href="/arena/${m.tournamentId}"]`)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await shot(page, `deadline-cinema-${width}`);
      await page.getByTestId("landing-screen-0").click();
      await page.waitForURL(`**/arena/${LIVE.tournamentId}**`);
      await expect(page.getByTestId("stage-name").first()).toBeVisible({ timeout: 30_000 });
      await expectNoConsoleErrors(errors);
    });
  });
}

test("매치 1개 — 1번 시안이 8초 뒤 같은 매치를 다시 떠올린다(멈추지 않는다)", async ({ page }) => {
  await seedLandingTournaments({ closedOrders: CLOSED.map((m) => m.order) });
  await page.goto(`${POST}/?lang=ko&landing=1`);
  await page.mouse.move(5, 880); // 무대 밖 — 올리면 멈추므로
  const pick = page.getByTestId(`landing-pick-${LIVE.order}`);
  await expect(pick).toBeVisible();
  await expect(page.getByTestId("landing-rising")).toHaveAttribute("data-seq", "1", { timeout: 15_000 });
  // 두 번째로 떠오른 뒤에도 [참가하기]가 다시 보인다.
  await expect(pick).toBeVisible({ timeout: 5_000 });
  await page.waitForTimeout(3_000);
  await expect(pick).toBeVisible();
  await expect(page.getByTestId("landing-rising")).toHaveAttribute("data-seq", "2", { timeout: 15_000 });
});

test("숨김 1개 · 마감 2개 → 1 · 5번만 · 번호 01 / 02 → 8초 뒤 02 / 02 · 그 뒤 다시 1번", async ({ page }) => {
  await seedLandingTournaments({ closedOrders: [2, 4], hiddenOrders: [3] });
  await page.goto(`${POST}/?lang=ko&landing=1`);
  await page.mouse.move(5, 880);
  for (const o of [2, 3, 4]) await expect(page.getByTestId(`landing-match-${o}`)).toHaveCount(0);
  await expect(page.getByTestId("landing-title-1")).toContainText("01 / 02");
  await expect(page.getByTestId("landing-title-5")).toContainText("02 / 02");
  await expect(page.getByTestId("landing-pick-5")).toBeVisible({ timeout: 15_000 });
  await shot(page, "deadline-rising-two-1440");
  await expect(page.getByTestId("landing-pick-1")).toBeVisible({ timeout: 15_000 });
});

test("마감 시각이 지나면 다음 방문에서 바로 빠진다(서버가 요청마다 판정)", async ({ page }) => {
  await seedLandingTournaments();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${POST}/?lang=ko&landing=1`);
  await expect(page.locator('[data-testid^="landing-match-"]')).toHaveCount(5);
  await seedLandingTournaments({ closedOrders: [1] });
  await page.goto(`${POST}/?lang=ko&landing=1`);
  await expect(page.locator('[data-testid^="landing-match-"]')).toHaveCount(4);
  await expect(page.getByTestId("landing-title-2")).toContainText("01 / 04");
});

for (const variant of [1, 2] as const) {
  test(`5개 모두 마감 · ${variant}번 시안 — 매치 장면 없이 신청 상자부터(대표 2026-12-27)`, async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await seedLandingTournaments({ closedOrders: LANDING_MATCHES.map((m) => m.order) });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${POST}/?lang=ko&landing=${variant}`);
    await expect(page.getByTestId("landing-box-beta")).toBeVisible();
    await expect(page.getByTestId("landing-scene")).toHaveCount(0);
    await expect(page.locator('[data-testid^="landing-match-"]')).toHaveCount(0);
    await expect(page.locator('a[href^="/arena/"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, `deadline-none-${variant}-1440`);
    await expectNoConsoleErrors(errors);
  });
}
