/**
 * NEWS-4 PR 2 덧붙임 — 피치 고침 두 가지(대표 2026-12-10 · 에뮬레이터).
 *   ① NEWSROOM 칸 · LATEST · HOT 카드 그림 = 기사 사진(`photo` 칸) 먼저 · 없으면 본문 hero 그림.
 *   ② NEWSROOM 칸 뉴스 2줄 — 1440 에서 오른쪽 칸 높이 = 전광판 높이 · 390 에서는 전광판 아래에 이어 붙는다.
 * 캡처 = test-results-emulator/news4-pitch-fix/.
 */
import { Timestamp } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { adminApp, db, resetEmulators, seedImageTournament, storageUrl, stubYouTubeImages } from "./helpers";

const SHOTS = "test-results-emulator/news4-pitch-fix";
const HERO_IMG = "news-photos/articles/20261210-hero/hero.jpg";
const PHOTO_IMG = "news-photos/articles/20261210-both/photo.jpg";
const PHOTO_THUMB = "news-photos/articles/20261210-both/photo_t.jpg";

async function seedArticle(slug: string, title: string, publishedMs: number, o: { hero?: boolean; photo?: boolean } = {}) {
  const lead = { type: "lead", text: "본문" };
  const hero = { type: "hero", imageUrl: storageUrl(HERO_IMG), alt: "" };
  await db()
    .collection("news")
    .doc(slug)
    .set({
      slug,
      status: "published",
      template: "feature", // 분류(기획)가 있어야 뉴스룸 히어로에 나온다
      origin: "manual_ai",
      title: { ko: title, en: title, es: title },
      subhead: { ko: `${title} 요약`, en: "", es: "" },
      body: { ko: o.hero ? [hero, lead] : [lead], en: [], es: [] },
      evidence: { asOf: "", stats: [] },
      tournamentId: null,
      ...(o.photo ? { photo: { url: storageUrl(PHOTO_IMG), thumbUrl: storageUrl(PHOTO_THUMB) } } : {}),
      createdAt: Timestamp.fromMillis(publishedMs),
      publishedAt: Timestamp.fromMillis(publishedMs),
    });
}

test.beforeEach(async ({ page }) => {
  await resetEmulators();
  const now = Date.now();
  await db().collection("categories").doc("KPOP").set({ name: { ko: "K-POP", en: "K-POP", es: "K-POP" }, status: "live", phase: 1, order: 1 });
  await seedImageTournament("imgT1");
  await db().collection("ranking_cache").doc("imgT1").set({
    runsTotal: 30,
    generatedAt: Timestamp.fromMillis(now - 3_600_000),
    rankings: ["엔트리01", "엔트리02", "엔트리03"].map((name, i) => ({ rank: i + 1, contestantId: `imgT1-c${i}`, name, videoId: null, score: 900 - i * 50 })),
  });
  const bucket = adminApp().storage().bucket();
  const jpg = (n: string) => readFileSync(path.join(__dirname, `../fixtures/entry-images/${n}.jpg`));
  await bucket.file(HERO_IMG).save(jpg("01"), { contentType: "image/jpeg", resumable: false });
  await bucket.file(PHOTO_IMG).save(jpg("02"), { contentType: "image/jpeg", resumable: false });
  await bucket.file(PHOTO_THUMB).save(jpg("02"), { contentType: "image/jpeg", resumable: false });
  // 조회 많은 순 = both(40) > photoOnly(30) > heroOnly(20) > plain(10) — NEWSROOM 칸은 위 2줄만.
  await seedArticle("20261210-both", "사진과 본문 그림이 다 있는 기사", now - 60_000, { hero: true, photo: true });
  await seedArticle("20261210-photo", "사진만 있는 기사", now - 120_000, { photo: true });
  await seedArticle("20261210-hero", "본문 그림만 있는 기사", now - 180_000, { hero: true });
  await seedArticle("20261210-plain", "그림 없는 기사", now - 240_000);
  for (const [slug, total] of [["20261210-both", 40], ["20261210-photo", 30], ["20261210-hero", 20], ["20261210-plain", 10]] as const) {
    await db().collection("news_views").doc(slug).set({ total });
  }
  await stubYouTubeImages(page);
});

async function openPitch(page: Page): Promise<void> {
  await page.goto("/pitch?lang=ko");
  await expect(page.getByTestId("pitch-side-news-item").first()).toBeVisible({ timeout: 30_000 });
  await page.locator(".cookie-banner .btn-ghost").first().click({ timeout: 3000 }).catch(() => undefined);
}

const imgSrc = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => (el as HTMLImageElement).getAttribute("src"));

test("① NEWSROOM 칸 2줄 · 기사 사진 먼저 · LATEST 카드도 같은 순서 · 그림 없으면 왕관 마크", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPitch(page);
  const items = page.getByTestId("pitch-side-news-item");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText("사진과 본문 그림이 다 있는 기사");
  await expect(items.nth(1)).toContainText("사진만 있는 기사");
  // 둘 다 있으면 기사 사진(작은 사본) · 사진만 있어도 사진
  expect(await items.nth(0).locator("img").getAttribute("src")).toBe(storageUrl(PHOTO_THUMB));
  expect(await items.nth(1).locator("img").getAttribute("src")).toBe(storageUrl(PHOTO_THUMB));
  // LATEST · HOT 카드
  expect(await imgSrc(page, `[data-slug="20261210-both"] img`)).toBe(storageUrl(PHOTO_THUMB));
  expect(await imgSrc(page, `[data-slug="20261210-photo"] img`)).toBe(storageUrl(PHOTO_THUMB));
  expect(await imgSrc(page, `[data-slug="20261210-hero"] img`)).toBe(storageUrl(HERO_IMG));
});

for (const w of [1440, 1200]) {
test(`② ${w} — 오른쪽 칸 높이 = 전광판 높이`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 900 });
  await openPitch(page);
  const hero = (await page.getByTestId("pitch-hero").boundingBox())!;
  const side = (await page.getByTestId("pitch-hero-side").boundingBox())!;
  expect(Math.abs(side.y - hero.y), "위 끝").toBeLessThanOrEqual(1);
  expect(Math.abs(side.height - hero.height), `전광판 ${hero.height} · 오른쪽 칸 ${side.height}`).toBeLessThanOrEqual(1);
  // 뉴스 2줄이 칸 안에 다 들어간다(잘리지 않음)
  const last = (await page.getByTestId("pitch-side-news-item").nth(1).boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(side.y + side.height + 1);
  await page.screenshot({ path: `${SHOTS}/pitch-hero-side-${w}.png`, clip: { x: 0, y: 0, width: w, height: Math.ceil(hero.y + hero.height + 40) } });
});
}

test("② 390 — 오른쪽 칸이 전광판 아래 · 뉴스 2줄 · 안쪽에 빈 높이 없음", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPitch(page);
  const hero = (await page.getByTestId("pitch-hero").boundingBox())!;
  const side = (await page.getByTestId("pitch-hero-side").boundingBox())!;
  expect(side.y).toBeGreaterThanOrEqual(hero.y + hero.height);
  expect(Math.abs(side.width - hero.width)).toBeLessThanOrEqual(1);
  const items = page.getByTestId("pitch-side-news-item");
  await expect(items).toHaveCount(2);
  const last = (await items.nth(1).boundingBox())!;
  expect(side.y + side.height - (last.y + last.height), "마지막 뉴스 아래 빈 높이").toBeLessThanOrEqual(12);
  await page.screenshot({ path: `${SHOTS}/pitch-hero-side-390.png`, clip: { x: 0, y: 0, width: 390, height: Math.ceil(side.y + side.height + 24) }, fullPage: true });
});

/** ③ 뉴스룸 홈(/news)도 피치와 같은 순서 — 같은 기사는 어느 화면에서든 같은 사진(대표 2026-12-10). */
const EXPECTED: Record<string, () => string | null> = {
  "20261210-both": () => storageUrl(PHOTO_THUMB),
  "20261210-photo": () => storageUrl(PHOTO_THUMB),
  "20261210-hero": () => storageUrl(HERO_IMG),
  "20261210-plain": () => null, // 왕관 마크
};

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`③ 뉴스룸 홈 카드 그림 — 기사 사진 → 본문 그림 → 왕관 마크 · 피치와 같은 사진 (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/news?lang=ko");
    const hero = page.getByTestId("newsroom-hero");
    await expect(hero).toHaveAttribute("data-slug", "20261210-both", { timeout: 30_000 });
    await page.locator(".cookie-banner .btn-ghost").first().click({ timeout: 3000 }).catch(() => undefined);
    // 히어로 — 사진과 본문 그림이 다 있는 기사 → 기사 사진
    await expect(hero.locator("[data-thumb] img").first()).toHaveAttribute("src", storageUrl(PHOTO_THUMB));
    // 목록 카드 — 기사마다 순서대로
    for (const [slug, want] of Object.entries(EXPECTED)) {
      const thumb = page.locator(`[data-testid="news-list-item"][data-slug="${slug}"] [data-thumb]`).first();
      await expect(thumb, slug).toHaveAttribute("data-thumb", want() ? "photo" : "mark");
      if (want()) await expect(thumb.locator("img"), slug).toHaveAttribute("src", want() as string);
    }
    await page.screenshot({ path: `${SHOTS}/newsroom-thumb-${vp.name}.png`, fullPage: true });
    // 피치의 같은 기사 = 같은 그림
    await openPitch(page);
    for (const slug of ["20261210-both", "20261210-photo", "20261210-hero"]) {
      expect(await imgSrc(page, `[data-slug="${slug}"] img`), `피치 ${slug}`).toBe(EXPECTED[slug]());
    }
  });
}
