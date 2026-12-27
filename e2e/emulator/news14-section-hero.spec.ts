/**
 * NEWS-14 — 뉴스룸 홈 분류 줄 · 분류 목록 전광판 · 배너 자리 `news-section-hero-below` (에뮬레이터 · AI 를 부르지 않는다 ·
 * 기사는 시험 자료를 직접 넣는다 — 발행 단추를 누르지 않는다).
 *
 *   ① 홈: 분류 7개 탭을 하나씩 눌러 그 분류로 · 언어 유지 · 분야는 안 따라감 · 켜진 탭 없음 · 검색창 하나 · 안에서 거름
 *   ② 분류 목록: 제목 → 전광판(그 분류 최신 5장) → 새 배너 → 두 칸 · 5초 넘김 · 점 · 밀어 넘기기 (1440 · 390)
 *   ③ 1장 = 점 없음 · 넘기지 않음 / 0장 = 안내 한 줄만(전광판 · 새 배너 없음)
 *   ④ 분야 탭 = 전광판 · 두 칸이 함께 바뀌고 첫 장부터 · 쪽 번호를 넘겨도 전광판은 그대로
 *   ⑤ 기사 페이지에는 전광판 · 새 배너가 없다
 *   ⑥ 390: 분류 줄은 세 언어 모두 한 줄 · 맨 끝 분류의 켜진 탭이 끝까지 보인다(글꼴이 늦게 와도)
 */
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { Timestamp } from "firebase-admin/firestore";
import {
  collectConsoleErrors,
  db,
  dismissConsent,
  expectNoConsoleErrors,
  expectNoForbiddenWords,
  resetEmulators,
  stubYouTubeImages,
} from "./helpers";

const SHOTS = "test-results-emulator/news14-section-hero";
mkdirSync(SHOTS, { recursive: true });

const HOUR = 3_600_000;
const NEW_BANNER = '[data-banner-slot="news-section-hero-below"]';
const SECTIONS = [
  ["open", "개막"],
  ["chart", "차트"],
  ["weekly", "주간 차트"],
  ["issue", "이슈"],
  ["editorial", "사설"],
  ["feature", "기획"],
  ["world", "외신"],
] as const;

async function seedArticle(slug: string, template: string, origin: string, ko: string, ms: number, over: Record<string, unknown> = {}) {
  await db()
    .collection("news")
    .doc(slug)
    .set({
      slug,
      status: "published",
      template,
      origin,
      title: { ko, en: `EN ${slug}`, es: `ES ${slug}` },
      subhead: { ko: `${ko} 부제`, en: `EN sub ${slug}`, es: `ES sub ${slug}` },
      body: { ko: [{ type: "lead", text: "본문" }], en: [], es: [] },
      evidence: { asOf: "", stats: [] },
      tournamentId: null,
      createdAt: Timestamp.fromMillis(ms),
      publishedAt: Timestamp.fromMillis(ms),
      ...over,
    });
}

/** 주간 차트 12건(앞 6 = KPOP · 뒤 6 = CREATOR) · 사설 1 · 개막 1 · 외신 2 · 이슈 · 차트 · 기획 0. */
test.beforeEach(async ({ page }) => {
  await resetEmulators();
  const now = Date.now();
  for (const [id, order] of [["KPOP", 1], ["CREATOR", 2]] as const) {
    const name = id === "KPOP" ? { ko: "K-POP", en: "K-POP", es: "K-POP" } : { ko: "크리에이터", en: "Creator", es: "Creador" };
    await db().collection("categories").doc(id).set({ name, status: "live", phase: 1, order });
    const tid = id === "KPOP" ? "kp1" : "cr1";
    await db()
      .collection("tournaments")
      .doc(tid)
      .set({
        title: `시험 대회 ${tid}`,
        titleI18n: { ko: `시험 대회 ${tid}`, en: `Test ${tid}`, es: `Prueba ${tid}` },
        description: { ko: "", en: "", es: "" },
        category: id,
        status: "active",
        hostUid: "e2e-admin",
        tournamentDeadline: Timestamp.fromMillis(now + 7 * 24 * HOUR),
        totalContestants: 48,
        createdAt: Timestamp.fromMillis(now - order * HOUR),
      });
  }
  for (let i = 1; i <= 12; i++) {
    const n = String(i).padStart(2, "0");
    await seedArticle(`w${n}`, "weekly", "cron_weekly", `주간 차트 기사 ${n}`, now - i * HOUR, { tournamentId: i <= 6 ? "kp1" : "cr1" });
  }
  await seedArticle("ed1", "editorial", "manual_ai", "사설 기사", now - HOUR / 2);
  await seedArticle("op1", "open", "event_open", "개막 기사", now - HOUR / 3, { tournamentId: "kp1" });
  for (const i of [1, 2]) await seedArticle(`press${i}`, "column", "cron_press", `외신 기사 ${i}`, now - i * 60_000, { category: "kpop" });
  await stubYouTubeImages(page);
});

async function open(page: Page, path: string, testId: string) {
  await page.goto(path);
  await dismissConsent(page);
  await expect(page.getByTestId(testId)).toBeVisible();
  await page.locator(".cookie-banner .btn-ghost").click({ timeout: 3000 }).catch(() => undefined);
}

const slugs = (page: Page, card: string) =>
  page.locator(`[data-card="${card}"]`).evaluateAll((els) => els.map((e) => e.getAttribute("data-slug")));
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const tabRows = (page: Page) =>
  page.getByTestId("news-head-sections").locator("a").evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);

/** 점을 하나씩 눌러 전광판에 든 기사를 모두 모은다. */
async function heroSlugs(page: Page) {
  const out: (string | null)[] = [];
  const dots = page.getByTestId("newsroom-hero-dot");
  for (let i = 0; i < (await dots.count()); i++) {
    await dots.nth(i).click();
    await expect(page.getByTestId("newsroom-hero")).toHaveAttribute("data-index", String(i));
    out.push(await page.getByTestId("newsroom-hero").getAttribute("data-slug"));
  }
  return out;
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  const wide = vp.width === 1440;

  test(`① 홈 분류 줄 (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = collectConsoleErrors(page);
    await open(page, "/news?lang=ko", "newsroom-home");
    await expect(page.getByTestId("newsroom-hero")).toBeVisible({ timeout: 30_000 });
    const nav = page.getByTestId("news-head-sections");
    await expect(nav.locator("a")).toHaveText(SECTIONS.map(([, ko]) => ko));
    await expect(nav.locator("[aria-current]")).toHaveCount(0);
    await expect(page.locator('input[type="search"]')).toHaveCount(1);
    expect(await tabRows(page)).toBe(1);
    expect(await noOverflow(page)).toBe(true);
    if (wide) {
      const g = await page.evaluate(() => {
        const r = (id: string) => document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect();
        const [areas, tabs, search, side] = [r("newsroom-tabs"), r("news-head-sections"), r("newsroom-search"), r("news-side")];
        return { below: tabs.top >= areas.bottom, sameRow: Math.abs((tabs.top + tabs.bottom - search.top - search.bottom) / 2) < 12, right: Math.abs(search.right - side.right) };
      });
      expect(g.below).toBe(true);
      expect(g.sameRow).toBe(true);
      expect(g.right).toBeLessThanOrEqual(1);
    }
    await expectNoForbiddenWords(page);
    await page.screenshot({ path: `${SHOTS}/home-${vp.name}.png`, fullPage: true });

    // 검색은 홈 안에서 — 분야 탭을 유지한 채 거른다 · 주소로 바로 열면 검색창에 채워진다
    await page.getByTestId("newsroom-tab-creator").click();
    await page.getByTestId("newsroom-search-input").fill("기사 08");
    await page.getByTestId("newsroom-search-input").press("Enter");
    await expect(page).toHaveURL(/\/news\?cat=creator&q=[^&]+&lang=ko$/);
    await expect.poll(() => slugs(page, "search")).toEqual(["w08"]);
    await page.reload();
    await expect(page.getByTestId("newsroom-search-input")).toHaveValue("기사 08");
    await expect.poll(() => slugs(page, "search")).toEqual(["w08"]);

    // 7개를 하나씩 — 분야를 고른 채여도 분류 목록에는 넘기지 않는다
    for (const [key, ko] of SECTIONS) {
      await open(page, "/news?cat=creator&lang=ko", "newsroom-home");
      await page.getByTestId(`news-head-section-${key}`).click();
      await expect(page).toHaveURL(new RegExp(`/news/section/${key}\\?lang=ko$`));
      await expect(page.getByTestId("section-title")).toHaveText(ko);
    }
    await expectNoConsoleErrors(errors);
  });

  test(`② 분류 목록 전광판 · 새 배너 (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.clock.install();
    const errors = collectConsoleErrors(page);
    await open(page, "/news/section/weekly?lang=ko", "news-section");
    const hero = page.getByTestId("newsroom-hero");
    await expect(hero).toBeVisible({ timeout: 30_000 });
    expect(await heroSlugs(page)).toEqual(["w01", "w02", "w03", "w04", "w05"]);
    await expect(hero).toContainText("주간 차트 · K-POP");

    // 자리 — 제목 → 전광판(왼쪽 칸 폭 · 16:9) → 새 배너 → 두 칸 → 기존 배너
    await expect(page.locator(NEW_BANNER)).toBeVisible();
    expect((await page.locator(NEW_BANNER).innerText()).trim().length).toBeGreaterThan(0);
    const g = await page.evaluate(() => {
      const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
      const hero = r('[data-testid="newsroom-hero"]');
      const list = ['[data-testid="section-title"]', '[data-testid="newsroom-hero"]', '[data-banner-slot="news-section-hero-below"]', '[data-testid="section-col-latest"]', '[data-banner-slot="news-section-below"]'].map(r);
      const b = list[2];
      return {
        noOverlap: list.every((x, i) => i === 0 || x.top >= list[i - 1].bottom),
        ratio: hero.width / hero.height,
        fullWidth: Math.abs(hero.width - document.querySelector('[data-testid="newsroom-hero"]')!.parentElement!.getBoundingClientRect().width),
        banner: `${Math.round(b.width)}x${Math.round(b.height)}`,
        old: `${Math.round(list[4].width)}x${Math.round(list[4].height)}`,
      };
    });
    expect(g.noOverlap).toBe(true);
    expect(Math.abs(g.ratio - 16 / 9)).toBeLessThan(0.02);
    expect(g.fullWidth).toBeLessThanOrEqual(1);
    expect(g.banner).toBe(wide ? "728x90" : "320x100");
    expect(g.old).toBe(g.banner);
    expect(await noOverflow(page)).toBe(true);
    await expectNoForbiddenWords(page);

    // 5초 넘김 — 마지막 장에서 5초 뒤 첫 장
    await page.getByTestId("newsroom-hero-dot").first().click();
    await page.getByTestId("newsroom-hero-dot").nth(4).click();
    await page.clock.runFor(3000);
    await expect(hero).toHaveAttribute("data-index", "4");
    await page.clock.runFor(2500);
    await expect(hero).toHaveAttribute("data-index", "0");
    await page.screenshot({ path: `${SHOTS}/section-${vp.name}.png`, fullPage: true });

    // 옆으로 밀면 다음 장 — 기사로 가지 않는다
    await page.getByTestId("newsroom-hero-dot").nth(1).click();
    const box = (await hero.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.7, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.2, y, { steps: 6 });
    await page.mouse.up();
    await expect(hero).toHaveAttribute("data-index", "2");
    await expect(page).toHaveURL(/\/news\/section\/weekly\?lang=ko$/);
    await expectNoConsoleErrors(errors);
  });

  test(`③ 1장 · 0장 (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.clock.install();
    const errors = collectConsoleErrors(page);
    await open(page, "/news/section/editorial?lang=ko", "news-section");
    await expect(page.getByTestId("newsroom-hero")).toHaveAttribute("data-slug", "ed1", { timeout: 30_000 });
    await expect(page.getByTestId("newsroom-hero-dots")).toHaveCount(0);
    await expect(page.locator(NEW_BANNER)).toBeVisible();
    await page.clock.runFor(6000);
    await expect(page.getByTestId("newsroom-hero")).toHaveAttribute("data-slug", "ed1");
    await page.screenshot({ path: `${SHOTS}/one-${vp.name}.png`, fullPage: true });

    // 기사가 있는 분류라도 고른 분야에 0건이면 안내만 (개막 = KPOP 1건)
    for (const path of ["/news/section/issue?lang=ko", "/news/section/open?cat=creator&lang=ko"]) {
      await open(page, path, "news-section");
      await expect(page.getByTestId("section-empty")).toHaveText("이 분류의 기사가 아직 없어요", { timeout: 30_000 });
      await expect(page.getByTestId("newsroom-hero")).toHaveCount(0);
      await expect(page.locator(NEW_BANNER)).toHaveCount(0);
      await expect(page.locator('[data-banner-slot="news-section-below"]')).toBeVisible();
    }
    await page.screenshot({ path: `${SHOTS}/empty-${vp.name}.png`, fullPage: true });
    await expectNoConsoleErrors(errors);
  });
}

test("④ 분야 탭 · 쪽 번호", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/news/section/weekly?lang=ko", "news-section");
  const hero = page.getByTestId("newsroom-hero");
  await expect(hero).toHaveAttribute("data-slug", "w01", { timeout: 30_000 });
  await page.getByTestId("section-pager-latest-next").click();
  await expect.poll(() => slugs(page, "latest")).toEqual(["w11", "w12"]);
  expect(await heroSlugs(page)).toEqual(["w01", "w02", "w03", "w04", "w05"]);

  // 다섯째 장을 보다가 분야를 바꾸면 그 분야의 첫 장부터
  await expect(hero).toHaveAttribute("data-index", "4");
  await page.getByTestId("news-head-area-creator").click();
  await expect(hero).toHaveAttribute("data-index", "0");
  await expect(hero).toHaveAttribute("data-slug", "w07");
  expect(await slugs(page, "latest")).toEqual(["w07", "w08", "w09", "w10", "w11", "w12"]);
  expect(await heroSlugs(page)).toEqual(["w07", "w08", "w09", "w10", "w11"]);
});

test("⑤ 기사 페이지에는 전광판 · 새 배너가 없다", async ({ page }) => {
  await open(page, "/news/w01?lang=ko", "news-article");
  await expect(page.getByTestId("news-side-world")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("newsroom-hero")).toHaveCount(0);
  await expect(page.locator(NEW_BANNER)).toHaveCount(0);
});

test("⑥ 390 — 분류 줄은 세 언어 모두 한 줄 · 켜진 탭이 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ["ko", "en", "es"]) {
    await open(page, `/news?lang=${lang}`, "newsroom-home");
    await expect.poll(() => tabRows(page)).toBe(1);
    expect(await noOverflow(page)).toBe(true);
    await open(page, `/news/section/world?lang=${lang}`, "news-section");
    await expect.poll(() => tabRows(page)).toBe(1);
    await expect
      .poll(() => page.getByTestId("news-head-section-world").evaluate((el) => { const r = el.getBoundingClientRect(); const box = el.parentElement!.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right; }))
      .toBe(true);
    expect(await noOverflow(page)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/tabs-390-${lang}.png`, clip: { x: 0, y: 0, width: 390, height: 844 } });
  }
});
