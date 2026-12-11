/**
 * NEWS-4 PR 1 — 뉴스 분류 7개(결정 A · B)가 초안 대기함과 서랍에서 같은 계산으로 나온다 (에뮬레이터 · AI 를 부르지 않는다).
 *
 *   ① 뉴스데스크 초안 대기함: 거름 단추 = 전체 + 7개(대기함 이름 · ko 긴 이름) · 단추마다 그 분류만 남는다 ·
 *      이슈 = 장기 1위 + 1위 독주 · 카드의 종류 글자 = 대기함 이름 · 옛 자유 칼럼은 전체에만 보인다 (1440 · 390 · KO · EN · ES)
 *   ② 서랍(☰) Newsroom 하위 = 전체 기사 + 7개(지면 이름) · 발행 기사가 없으면 분류 7줄은 흐린 글자(링크 켜짐은 drawer-fix-1.spec.ts)
 */
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { NEWS_SECTIONS } from "../../lib/news/newsSection";
import { collectConsoleErrors, db, dismissConsent, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const SHOTS = "test-results-emulator/news4-pr1-sections";
mkdirSync(SHOTS, { recursive: true });

/** slug → [template, origin, 기대 분류(null = 분류 없음)] */
const SEED: Record<string, [string, string, string | null]> = {
  "n4-open": ["open", "event_open", "open"],
  "n4-result": ["result", "event_champion", "chart"],
  "n4-weekly": ["weekly", "cron_weekly", "weekly"],
  "n4-streak": ["streak", "event_streak", "issue"],
  "n4-runaway": ["runaway", "event_runaway", "issue"],
  "n4-editorial": ["editorial", "manual_ai", "editorial"],
  "n4-feature": ["feature", "manual_ai", "feature"],
  "n4-press": ["column", "cron_press", "world"],
  "n4-oldcolumn": ["column", "manual_ai", null],
};

const DESK_KO = ["전체", "개막", "마감과 최종 차트", "주간 차트", "이슈 (장기 1위 · 독주)", "사설", "기획", "외신"];
const DESK_EN = ["All", "Opening", "Chart", "Weekly Chart", "Issue", "Editorial", "Feature", "World Press"];
const DESK_ES = ["Todo", "Apertura", "Chart", "Chart semanal", "Actualidad", "Editorial", "Reportaje", "Prensa internacional"];
const PAGE_KO = ["개막", "차트", "주간 차트", "이슈", "사설", "기획", "외신"];

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
  let i = 0;
  for (const [slug, [template, origin]] of Object.entries(SEED)) {
    await db()
      .collection("news")
      .doc(slug)
      .set({
        slug,
        template,
        origin,
        status: "draft",
        ...(origin === "cron_press" ? { category: "kpop" } : {}),
        title: { ko: `시험 기사 ${slug}`, en: `Test ${slug}`, es: `Prueba ${slug}` },
        subhead: { ko: "", en: "", es: "" },
        body: { ko: [], en: [], es: [] },
        evidence: { asOf: "", stats: [] },
        createdAt: new Date(Date.now() - i++ * 60_000),
        publishedAt: null,
      });
  }
});

async function openDesk(page: Page, lang: "ko" | "en" | "es") {
  await page.goto(`/admin/newsdesk?lang=${lang}`);
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("draft-queue-item").first()).toBeVisible();
}

const shownSlugs = (page: Page) =>
  page.getByTestId("draft-queue-row").evaluateAll((els) => els.map((e) => e.getAttribute("data-slug")).sort());

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 초안 대기함 — 거름 단추 8개 · 분류마다 그 기사만 (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const errors = collectConsoleErrors(page);
    await openDesk(page, "ko");

    const ids = ["all", ...NEWS_SECTIONS];
    const buttons = page.locator('[data-testid^="queue-filter-"]');
    expect(await buttons.evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")))).toEqual(ids.map((k) => `queue-filter-${k}`));
    expect(await buttons.allInnerTexts()).toEqual(DESK_KO);

    // 전체 = 9건(옛 자유 칼럼 포함)
    expect(await shownSlugs(page)).toEqual(Object.keys(SEED).sort());

    // 분류마다 — sectionOf 와 같은 답
    for (const key of NEWS_SECTIONS) {
      await page.getByTestId(`queue-filter-${key}`).click();
      const want = Object.entries(SEED)
        .filter(([, v]) => v[2] === key)
        .map(([slug]) => slug)
        .sort();
      expect(await shownSlugs(page), `분류 ${key}`).toEqual(want);
    }
    await page.getByTestId("queue-filter-issue").click();
    await page.screenshot({ path: `${SHOTS}/1-queue-issue-${vp.name}-ko.png`, fullPage: true });

    // 카드의 종류 글자 = 대기함 이름 · 분류 없는 옛 기사는 저장 이름 그대로
    await page.getByTestId("queue-filter-all").click();
    const label = (slug: string) => page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="queue-section"]`);
    await expect(label("n4-result")).toHaveText("마감과 최종 차트");
    await expect(label("n4-runaway")).toHaveText("이슈 (장기 1위 · 독주)");
    await expect(label("n4-press")).toHaveText("외신");
    await expect(label("n4-oldcolumn")).toHaveText("column");
    await page.screenshot({ path: `${SHOTS}/1-queue-all-${vp.name}-ko.png`, fullPage: true });

    expect(errors, errors.join("\n")).toEqual([]);
  });
}

test("① 초안 대기함 — 영어 · 스페인어 이름(지면 이름과 같다)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDesk(page, "en");
  expect(await page.locator('[data-testid^="queue-filter-"]').allInnerTexts()).toEqual(DESK_EN);
  await page.screenshot({ path: `${SHOTS}/1-queue-all-1440-en.png` });
  await page.goto("/admin/newsdesk?lang=es");
  await expect(page.getByTestId("draft-queue-item").first()).toBeVisible();
  expect(await page.locator('[data-testid^="queue-filter-"]').allInnerTexts()).toEqual(DESK_ES);
  await page.screenshot({ path: `${SHOTS}/1-queue-all-1440-es.png` });
});

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`② 서랍 Newsroom 하위 = 전체 기사 + 분류 7개 (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const errors = collectConsoleErrors(page);
    await page.goto("/news?lang=ko");
    await dismissConsent(page);
    await page.getByTestId("nav-burger").click();
    await expect(page.getByTestId("nav-drawer")).toBeVisible();
    // 뉴스룸 화면에서는 Newsroom 줄이 이미 펼쳐져 있다 — 접혀 있을 때만 누른다.
    const newsroom = page.getByTestId("drawer-item-newsroom");
    if ((await newsroom.getAttribute("aria-expanded")) !== "true") await newsroom.click();
    await expect(newsroom).toHaveAttribute("aria-expanded", "true");

    const subs = page.locator('#wc-drawer-sub-newsroom [data-testid^="drawer-sub-"]');
    expect(await subs.evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")))).toEqual([
      "drawer-sub-allArticles",
      "drawer-sub-newsOpen",
      "drawer-sub-newsChart",
      "drawer-sub-newsWeekly",
      "drawer-sub-newsIssue",
      "drawer-sub-newsEditorial",
      "drawer-sub-newsFeature",
      "drawer-sub-newsWorld",
    ]);
    const texts = (await subs.allInnerTexts()).map((s) => s.trim().split("\n")[0]);
    expect(texts.slice(1)).toEqual(PAGE_KO);
    await expect(page.getByTestId("drawer-sub-allArticles")).toHaveAttribute("href", "/news");

    // 옛 6개 가운데 다섯(랭킹 · 기록 · 스타 · 토너먼트 · 외신 옛 키)은 없다
    for (const old of ["rankings", "newsRecords", "stars", "tournaments", "worldPress"]) {
      await expect(page.getByTestId(`drawer-sub-${old}`)).toHaveCount(0);
    }

    // 이 시험이 심은 기사는 모두 초안 — 발행 기사가 없는 분류는 흐린 글자 · 주소 없음(DRAWER-FIX-1 · 대표 2026-12-12).
    // 발행 기사가 있는 분류가 링크가 되는 것은 drawer-fix-1.spec.ts 가 본다.
    for (const key of ["newsOpen", "newsChart", "newsWeekly", "newsIssue", "newsEditorial", "newsFeature", "newsWorld"]) {
      const row = page.getByTestId(`drawer-sub-${key}`);
      await expect(row).toHaveAttribute("aria-disabled", "true");
      expect(await row.getAttribute("href")).toBeNull();
    }
    await page.screenshot({ path: `${SHOTS}/2-drawer-${vp.name}-ko.png` });
    expect(errors, errors.join("\n")).toEqual([]);
  });
}
