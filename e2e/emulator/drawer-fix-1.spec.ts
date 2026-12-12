/**
 * DRAWER-FIX-1 — 서랍(☰) 분류 7줄 링크 + 이동하면 서랍 닫힘 (대표 2026-12-12 · 원장 D-151 · D-152 · 에뮬레이터 · 1440 · 390).
 *
 *   ① 발행 기사가 있는 분류 = 링크 · 눌러 /news/section/{key} 도착 + 서랍 닫힘(휴대폰에서 화면을 덮지 않음)
 *      발행 기사 0건 분류 = 흐림 · 눌러도 주소 그대로 · 서랍 그대로 · 외신 아닌 column · 초안은 분류를 켜지 않는다
 *   ② 0건 분류에 기사가 발행되면(시험 데이터를 직접 심는다 — [발행] 버튼은 누르지 않는다) 서랍을 다시 열었을 때 링크 ·
 *      기사를 내리면 다시 흐림 · 서버 경로의 캐시 시간은 1분 이하
 *   ③ 하위 줄 · The Pitch · Locker Room · 관리자 줄 · 로그아웃 = 서랍 닫힘 / 하위 있는 대분류 · 언어 칩 = 서랍 그대로
 *   ④ 목록 경로가 막히면 7줄 모두 흐림 · 깨짐 없음
 *   ⑤ 바깥 · ✕ · Esc 닫기 그대로
 */
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { Timestamp } from "firebase-admin/firestore";
import { collectConsoleErrors, db, dismissConsent, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const SHOTS = "test-results-emulator/drawer-fix-1";
mkdirSync(SHOTS, { recursive: true });

const SECTION_SUBS = ["newsOpen", "newsChart", "newsWeekly", "newsIssue", "newsEditorial", "newsFeature", "newsWorld"] as const;
const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900, drawerWidth: 300 },
  { name: "390", width: 390, height: 844, drawerWidth: 230 },
];

async function seedArticle(slug: string, template: string, origin: string, status = "published"): Promise<void> {
  const now = Timestamp.now();
  await db()
    .collection("news")
    .doc(slug)
    .set({
      slug,
      status,
      template,
      origin,
      ...(origin === "cron_press" ? { category: "kpop", sources: [], photoKeyword: "default", rewriteCount: 0 } : {}),
      title: { ko: `시험 기사 ${slug}`, en: `Test ${slug}`, es: `Prueba ${slug}` },
      subhead: { ko: "부제", en: "Sub", es: "Sub" },
      body: { ko: [{ type: "lead", text: "본문" }], en: [], es: [] },
      evidence: { asOf: "", stats: [] },
      tournamentId: null,
      createdAt: now,
      publishedAt: status === "published" ? now : null,
    });
}

const drawer = (page: Page) => page.getByTestId("nav-drawer");

async function openDrawer(page: Page, expand?: "newsroom" | "records" | "arena" | "policy"): Promise<void> {
  await page.getByTestId("nav-burger").click();
  await expect(drawer(page)).toBeVisible();
  if (!expand) return;
  const row = page.getByTestId(`drawer-item-${expand}`);
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
}

/** 서랍이 완전히 내려갔다 — DOM 에 없고 어두운 막도 없다. */
async function expectDrawerGone(page: Page): Promise<void> {
  await expect(drawer(page)).toHaveCount(0);
  await expect(page.locator(".wc-drawer-overlay")).toHaveCount(0);
}

async function expectDim(page: Page, key: string): Promise<void> {
  const row = page.getByTestId(`drawer-sub-${key}`);
  await expect(row).toHaveAttribute("aria-disabled", "true");
  await expect(row).toHaveAttribute("data-dim", "true");
  expect(await row.getAttribute("href")).toBeNull();
}

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

for (const vp of VIEWPORTS) {
  test.describe(`${vp.name}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
    });

    test(`① 기사 있는 분류만 링크 · 눌러 도착 + 서랍 닫힘 · 흐린 분류는 눌러도 그대로 (${vp.name})`, async ({ page }) => {
      await seedArticle("df-weekly", "weekly", "cron_weekly");
      await seedArticle("df-press", "column", "cron_press");
      await seedArticle("df-oldcolumn", "column", "manual_ai"); // 외신 아닌 column — 어느 분류도 아님
      await seedArticle("df-open-draft", "open", "event_open", "draft"); // 초안 — 세지 않는다
      const errors = collectConsoleErrors(page);
      await page.goto("/pitch?lang=ko");
      await dismissConsent(page);
      await openDrawer(page, "newsroom");

      await expect(page.getByTestId("drawer-sub-newsWeekly")).toHaveAttribute("href", "/news/section/weekly");
      await expect(page.getByTestId("drawer-sub-newsWorld")).toHaveAttribute("href", "/news/section/world");
      await expect(page.getByTestId("drawer-sub-allArticles")).toHaveAttribute("href", "/news");
      for (const key of ["newsOpen", "newsChart", "newsIssue", "newsEditorial", "newsFeature"]) await expectDim(page, key);
      expect((await drawer(page).boundingBox())?.width).toBe(vp.drawerWidth);
      await page.screenshot({ path: `${SHOTS}/1-links-and-dim-${vp.name}.png` });

      // 흐린 분류 — 눌러도(마우스 · Enter) 주소 그대로 · 서랍 그대로
      const before = page.url();
      // force — Playwright 는 aria-disabled 줄을 "누를 수 없음"으로 보고 기다린다. 사람 손가락처럼 그냥 누른다.
      await page.getByTestId("drawer-sub-newsOpen").click({ force: true });
      await page.getByTestId("drawer-sub-newsOpen").focus();
      await page.keyboard.press("Enter");
      expect(page.url()).toBe(before);
      await expect(drawer(page)).toBeVisible();

      // 링크 분류 — 분류 목록에 도착하고 서랍이 닫힌다
      await page.getByTestId("drawer-sub-newsWeekly").click();
      await expect(page).toHaveURL(/\/news\/section\/weekly(\?|$)/);
      await expect(page.getByTestId("section-title")).toBeVisible();
      await expectDrawerGone(page);
      // 휴대폰에서도 페이지 전체가 보인다 — 화면 왼쪽(서랍이 있던 자리)을 서랍이 덮지 않는다
      const covered = await page.evaluate(() => {
        const hit = document.elementFromPoint(60, window.innerHeight / 2);
        return Boolean(hit?.closest(".wc-drawer-overlay"));
      });
      expect(covered).toBe(false);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await page.screenshot({ path: `${SHOTS}/1-arrived-drawer-closed-${vp.name}.png` });

      // 도착한 분류에서 서랍을 다시 열면 그 줄이 지금 줄
      await openDrawer(page, "newsroom");
      await expect(page.getByTestId("drawer-sub-newsWeekly")).toHaveAttribute("aria-current", "page");
      expect(errors, errors.join("\n")).toEqual([]);
    });

    test(`② 0건 분류에 기사가 생기면 서랍을 다시 열 때 링크 · 내리면 다시 흐림 (${vp.name})`, async ({ page, request }) => {
      const errors = collectConsoleErrors(page);
      await page.goto("/pitch?lang=ko");
      await dismissConsent(page);
      await openDrawer(page, "newsroom");
      for (const key of SECTION_SUBS) await expectDim(page, key);
      await page.keyboard.press("Escape");
      await expectDrawerGone(page);

      // 시험 데이터로 사설 한 건을 발행 상태로 심는다 → 서버 경로의 다음 응답에 그 분류가 들어온다
      const startedAt = Date.now();
      await seedArticle("df-editorial", "editorial", "manual_ai");
      const res = await request.get("/api/news/sections");
      expect(res.status()).toBe(200);
      expect(await res.json()).toEqual({ sections: ["editorial"] });
      const sMaxAge = Number(/s-maxage=(\d+)/.exec(res.headers()["cache-control"] ?? "")?.[1]);
      expect(sMaxAge).toBeGreaterThan(0);
      expect(sMaxAge).toBeLessThanOrEqual(60);

      // 서랍을 새로 열면 1분 안에 링크
      await openDrawer(page, "newsroom");
      await expect(page.getByTestId("drawer-sub-newsEditorial")).toHaveAttribute("href", "/news/section/editorial", { timeout: 60_000 });
      expect(Date.now() - startedAt).toBeLessThan(60_000);
      for (const key of SECTION_SUBS.filter((k) => k !== "newsEditorial")) await expectDim(page, key);
      await page.screenshot({ path: `${SHOTS}/2-after-publish-${vp.name}.png` });
      await page.keyboard.press("Escape");
      await expectDrawerGone(page);

      // 기사를 내려 0건이 되면 다시 흐림
      await db().collection("news").doc("df-editorial").update({ status: "unpublished" });
      await openDrawer(page, "newsroom");
      await expect(page.getByTestId("drawer-sub-newsEditorial")).toHaveAttribute("aria-disabled", "true", { timeout: 60_000 });
      expect(errors, errors.join("\n")).toEqual([]);
    });

    test(`③ 이동하는 줄은 서랍 닫힘 · 펼치기 줄과 언어 칩은 서랍 그대로 (${vp.name})`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await page.goto("/pitch?lang=ko");
      await dismissConsent(page);

      // 하위 있는 대분류 — 펼침/접기만
      await openDrawer(page);
      for (const key of ["arena", "records", "newsroom", "policy"] as const) {
        const row = page.getByTestId(`drawer-item-${key}`);
        await row.click();
        await expect(row).toHaveAttribute("aria-expanded", "true");
        await expect(drawer(page)).toBeVisible();
        await row.click();
        await expect(row).toHaveAttribute("aria-expanded", "false");
        await expect(drawer(page)).toBeVisible();
      }
      expect(new URL(page.url()).pathname).toBe("/pitch");
      // 언어 칩 — 닫지 않는다
      await page.locator(".wc-drawer-lang-chip").nth(1).click();
      await expect(drawer(page)).toBeVisible();
      await page.locator(".wc-drawer-lang-chip").first().click();
      await expect(drawer(page)).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/3-parent-stays-open-${vp.name}.png` });

      // 지금 페이지와 같은 줄(The Pitch)을 눌러도 닫힌다
      await page.getByTestId("drawer-item-pitch").click();
      await expectDrawerGone(page);
      expect(new URL(page.url()).pathname).toBe("/pitch");

      // 하위 줄 — Record Room ▸ 차트
      await openDrawer(page, "records");
      await page.getByTestId("drawer-sub-charts").click();
      await expect(page).toHaveURL(/\/records(\?|$)/);
      await expectDrawerGone(page);

      // 하위 줄 — Newsroom ▸ 전체 기사
      await openDrawer(page, "newsroom");
      await page.getByTestId("drawer-sub-allArticles").click();
      await expect(page).toHaveURL(/\/news(\?|$)/);
      await expectDrawerGone(page);

      // 하위 줄 — Policy Hub ▸ 첫 줄
      await openDrawer(page, "policy");
      await page.getByTestId("drawer-sub-privacy").click();
      await expect(page).toHaveURL(/\/policies\/privacy(\?|$)/);
      await expectDrawerGone(page);

      // 하위 없는 대분류 — Locker Room
      await openDrawer(page);
      await page.getByTestId("drawer-item-locker").click();
      await expect(page).toHaveURL(/\/account(\?|$)/);
      await expectDrawerGone(page);
      await page.screenshot({ path: `${SHOTS}/3-locker-drawer-closed-${vp.name}.png` });

      // 관리자 줄 · 로그아웃
      await signInAsAdmin(page);
      await openDrawer(page);
      await expect(page.getByTestId("drawer-admin")).toBeVisible();
      await page.getByTestId("drawer-admin-adminDashboard").click();
      await expect(page).toHaveURL(/\/admin(\?|$)/);
      await expectDrawerGone(page);

      await openDrawer(page);
      await page.locator(".wc-drawer-signout").click();
      await expectDrawerGone(page);
      await openDrawer(page);
      await expect(page.locator(".wc-drawer-signout")).toHaveCount(0);
      expect(errors, errors.join("\n")).toEqual([]);
    });

    test(`④ 목록 경로가 막히면 7줄 모두 흐림 · 깨짐 없음 (${vp.name})`, async ({ page }) => {
      await seedArticle("df-weekly", "weekly", "cron_weekly");
      const pageErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(String(e)));

      for (const mode of ["abort", "503", "html"] as const) {
        await page.unroute("**/api/news/sections");
        await page.route("**/api/news/sections", (route) => {
          if (mode === "abort") return route.abort();
          if (mode === "503") return route.fulfill({ status: 503, contentType: "application/json", body: '{"sections":[]}' });
          return route.fulfill({ status: 200, contentType: "text/html", body: "<html>curtain</html>" });
        });
        await page.goto("/pitch?lang=ko");
        await dismissConsent(page);
        await openDrawer(page, "newsroom");
        for (const key of SECTION_SUBS) await expectDim(page, key);
        // 전체 기사는 언제나 링크 · 줄 수 · 글자 그대로
        await expect(page.getByTestId("drawer-sub-allArticles")).toHaveAttribute("href", "/news");
        const texts = (await page.locator('#wc-drawer-sub-newsroom [data-testid^="drawer-sub-"]').allInnerTexts()).map(
          (s) => s.trim().split("\n")[0],
        );
        expect(texts).toEqual(["전체 기사", "개막", "차트", "주간 차트", "이슈", "사설", "기획", "외신"]);
        await page.screenshot({ path: `${SHOTS}/4-blocked-${mode}-${vp.name}.png` });
      }
      expect(pageErrors, pageErrors.join("\n")).toEqual([]);
    });

    test(`⑤ 바깥 · ✕ · Esc 닫기 그대로 (${vp.name})`, async ({ page }) => {
      await page.goto("/pitch?lang=ko");
      await dismissConsent(page);

      await openDrawer(page);
      await page.mouse.click(vp.width - 10, vp.height / 2);
      await expectDrawerGone(page);
      expect(new URL(page.url()).pathname).toBe("/pitch");

      await openDrawer(page);
      await page.getByTestId("nav-drawer-close").click();
      await expectDrawerGone(page);

      await openDrawer(page);
      await page.keyboard.press("Escape");
      await expectDrawerGone(page);
      await expect(page.getByTestId("nav-burger")).toBeFocused();
    });
  });
}
