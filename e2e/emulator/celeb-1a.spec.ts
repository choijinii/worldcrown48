/**
 * CELEB-1A — 서랍(☰) The Arena 아래 CELEB 줄 (대표 2026-12-27 · 에뮬레이터 · 1440 · 390).
 *
 *   ① 예정(scheduled) · 숨김(hidden) = 줄 없음 · K-POP · CREATOR 는 그대로 이동
 *   ② 공개(live) = CREATOR 다음에 CELEB(3언어 같음) · 눌러 /arena?cat=celeb 도착 + 탭 켜짐 + 서랍 닫힘 · 되돌리면 다시 없음
 *   ③ 목록 경로가 막히면 CELEB 만 없고 나머지는 그대로
 */
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors, db, dismissConsent, resetEmulators, seedCategories } from "./helpers";

const SHOTS = "test-results-emulator/celeb-1a";
mkdirSync(SHOTS, { recursive: true });

const PATH = "**/api/categories/live";
const BASE = ["Arena Home", "K-POP", "CREATOR"];

const setCeleb = (status: string) =>
  db().collection("categories").doc("CELEB").set({ name: { ko: "셀럽", en: "CELEB", es: "CELEB" }, status, phase: 1, order: 3 });

const drawer = (page: Page) => page.getByTestId("nav-drawer");
const arenaRows = (page: Page) => page.locator('#wc-drawer-sub-arena [data-testid^="drawer-sub-"]');

/** 서랍을 열고 The Arena 를 펼친 뒤 공개 카테고리 응답까지 기다린다 — "줄 없음"을 응답 전에 재지 않게. */
async function openArena(page: Page): Promise<void> {
  const answered = page.waitForResponse(PATH);
  await page.getByTestId("nav-burger").click();
  await answered;
  const row = page.getByTestId("drawer-item-arena");
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
}

async function closeDrawer(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toHaveCount(0);
}

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
  await db().collection("categories").doc("CREATOR").set({
    name: { ko: "크리에이터", en: "CREATOR", es: "CREATOR" },
    status: "live",
    phase: 1,
    order: 2,
  });
});

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test.describe(vp.name, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
    });

    test(`① 공개 아님 → CELEB 줄 없음 · K-POP · CREATOR 그대로 (${vp.name})`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await setCeleb("scheduled");
      await page.goto("/pitch?lang=ko");
      await dismissConsent(page);
      await openArena(page);
      await expect(arenaRows(page)).toHaveText(BASE);
      await page.screenshot({ path: `${SHOTS}/1-scheduled-${vp.name}.png` });
      await closeDrawer(page);

      await setCeleb("hidden");
      await openArena(page);
      await expect(arenaRows(page)).toHaveText(BASE);

      for (const key of ["kpop", "creator"]) {
        await page.getByTestId(`drawer-sub-${key}`).click();
        await expect(page).toHaveURL(new RegExp(`/arena\\?cat=${key}$`));
        await expect(page.getByTestId(`arena-tab-${key}`)).toHaveAttribute("aria-current", "true");
        await expect(drawer(page)).toHaveCount(0);
        await openArena(page);
      }
      expect(errors, errors.join("\n")).toEqual([]);
    });

    test(`② 공개 → CREATOR 다음 CELEB · 도착 + 서랍 닫힘 · 되돌리면 없음 (${vp.name})`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await setCeleb("live");
      for (const lang of ["en", "es", "ko"]) {
        await page.goto(`/pitch?lang=${lang}`);
        await dismissConsent(page);
        await openArena(page);
        await expect(arenaRows(page)).toHaveText([...BASE, "CELEB"]);
        await page.screenshot({ path: `${SHOTS}/2-live-${lang}-${vp.name}.png` });
      }
      await page.getByTestId("drawer-sub-celeb").click();
      await expect(page).toHaveURL(/\/arena\?cat=celeb$/);
      await expect(page.getByTestId("arena-tab-celeb")).toHaveAttribute("aria-current", "true");
      await expect(drawer(page)).toHaveCount(0);
      await expect(page.locator(".wc-drawer-overlay")).toHaveCount(0);
      await page.screenshot({ path: `${SHOTS}/2-arrived-${vp.name}.png` });

      await setCeleb("scheduled");
      await openArena(page);
      await expect(arenaRows(page)).toHaveText(BASE);
      expect(errors, errors.join("\n")).toEqual([]);
    });

    test(`③ 목록 경로가 막히면 CELEB 만 없다 (${vp.name})`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(String(e)));
      await setCeleb("live");
      await page.route(PATH, (r) => r.fulfill({ status: 503, json: { live: [] } }));
      await page.goto("/pitch?lang=ko");
      await dismissConsent(page);
      await openArena(page);
      await expect(arenaRows(page)).toHaveText(BASE);
      expect(pageErrors).toEqual([]);
    });
  });
}
