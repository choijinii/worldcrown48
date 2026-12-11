/**
 * PRESS-1 PR 2a — 외신 다듬기 E2E(지시서 §11 E2E ① ② · 에뮬레이터 · `?lang=` 고정).
 *
 * ① 외신 기사 지면 — 서명(결정 C) · 분류 "K-POP · WORLD PRESS"(결정 A) · KO · EN · ES
 * ② /news 목록의 분류 표시 · 개막 기사는 옛 표시 그대로
 * ③ 홈 뉴스룸 — 외신 기사는 LATEST · HOT 에 없다(전체 · K-POP 탭 · 결정 D). WORLD PRESS 열 채우기는 PR 3.
 *
 * 외신 기사는 실서비스 모양 그대로(origin cron_press · template column · 분야 칸 소문자 kpop).
 */
import { Timestamp } from "firebase-admin/firestore";
import { expect, test } from "@playwright/test";
import {
  collectConsoleErrors,
  db,
  dismissConsent,
  expectNoConsoleErrors,
  expectNoForbiddenWords,
  resetEmulators,
} from "./helpers";

const DAY = 86_400_000;
const PRESS_SLUG = "20261128-press01";
const OPEN_SLUG = "20261128-open001";
const CREATOR_SLUG = "20261128-press02";
const PRESS_TITLE = "외신 시험 기사";
const OPEN_TITLE = "개막 시험 기사";

const BYLINE = {
  ko: "TIOZ 작성 · WorldCrown48 뉴스데스크 검수",
  en: "Written by TIOZ · Reviewed by the WorldCrown48 News Desk",
  es: "Redactado por TIOZ · Revisado por la mesa de noticias de WorldCrown48",
} as const;

async function seedArticle(slug: string, o: { title: string; origin: string; template: string; publishedMs: number; tournamentId?: string; category?: string }) {
  await db()
    .collection("news")
    .doc(slug)
    .set({
      slug,
      status: "published",
      template: o.template,
      origin: o.origin,
      title: { ko: o.title, en: o.title, es: o.title },
      subhead: { ko: `${o.title} 요약`, en: `${o.title} sum`, es: `${o.title} res` },
      body: { ko: [{ type: "lead", text: "본문" }], en: [{ type: "lead", text: "Body" }], es: [{ type: "lead", text: "Cuerpo" }] },
      evidence: { asOf: "", stats: [] },
      ...(o.tournamentId ? { tournamentId: o.tournamentId } : {}),
      ...(o.category ? { category: o.category, sources: [], photoKeyword: "default", rewriteCount: 0 } : {}),
      createdAt: Timestamp.fromMillis(o.publishedMs),
      publishedAt: Timestamp.fromMillis(o.publishedMs),
    });
}

test.beforeEach(async () => {
  await resetEmulators();
  const now = Date.now();
  // 이름은 실서비스 카테고리 데이터와 같은 모양(ko · es 가 영어와 다르다) — 분류 글자는 영어 이름 대문자여야 한다.
  await db().collection("categories").doc("KPOP").set({ name: { ko: "K-POP", en: "K-POP", es: "K-POP" }, status: "live", phase: 1, order: 1 });
  await db().collection("categories").doc("CREATOR").set({ name: { ko: "크리에이터", en: "Creator", es: "CREADOR" }, status: "live", phase: 1, order: 2 });
  await db()
    .collection("tournaments")
    .doc("kpT1")
    .set({
      title: "시험 대회 kpT1",
      titleI18n: { ko: "시험 대회 kpT1", en: "Test kpT1", es: "Prueba kpT1" },
      description: { ko: "", en: "", es: "" },
      category: "KPOP",
      status: "active",
      hostUid: "e2e-admin",
      tournamentDeadline: Timestamp.fromMillis(now + 7 * DAY),
      totalContestants: 48,
      createdAt: Timestamp.fromMillis(now - DAY),
    });
  // 외신이 더 최신 · 조회도 더 많다 — 그래도 LATEST · HOT 에 나오면 안 된다.
  await seedArticle(OPEN_SLUG, { title: OPEN_TITLE, origin: "event_open", template: "open", publishedMs: now - 2 * 3_600_000, tournamentId: "kpT1" });
  await seedArticle(PRESS_SLUG, { title: PRESS_TITLE, origin: "cron_press", template: "column", publishedMs: now - 3_600_000, category: "kpop" });
  await seedArticle(CREATOR_SLUG, { title: "CREATOR 분야 시험 글", origin: "cron_press", template: "column", publishedMs: now - 3 * 3_600_000, category: "creator" });
  const today = new Date(now + 9 * 3_600_000).toISOString().slice(0, 10).replace(/-/g, "");
  await db().collection("news_views").doc(PRESS_SLUG).set({ total: 50, [`d${today}`]: 30 });
});

const KICKER = {
  ko: /^K-POP · 외신 · \d{4}-\d{2}-\d{2} 발표$/,
  en: /^K-POP · World Press · \d{4}-\d{2}-\d{2} announced$/,
  es: /^K-POP · Prensa internacional · \d{4}-\d{2}-\d{2} publicado$/,
} as const;

test("① 외신 기사 지면 — 서명 · 머리 'K-POP · 외신 · 발표 날짜' (KO · EN · ES)", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  for (const lang of ["ko", "en", "es"] as const) {
    await page.goto(`/news/${PRESS_SLUG}?lang=${lang}`);
    await dismissConsent(page);
    await expect(page.getByText(BYLINE[lang], { exact: true })).toBeVisible({ timeout: 30_000 });
    // NEWS-4 PR 3(D-136) — 기사 머리는 "분야 · 분류 · 발표 날짜" 한 줄. 옛 "K-POP · WORLD PRESS" 줄은 없다.
    await expect(page.getByTestId("article-kicker")).toHaveText(KICKER[lang], { timeout: 30_000 });
    await expect(page.getByText("K-POP · WORLD PRESS", { exact: true })).toHaveCount(0);
    if (lang === "ko") await expectNoForbiddenWords(page);
    await page.screenshot({ path: `test-results-emulator/press2a-article-${lang}-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 700 } });
  }
  // CREATOR 외신 — 카테고리 이름의 ko · es("크리에이터" · "CREADOR")가 아니라 홈 탭과 같은 "CREATOR"
  for (const lang of ["ko", "es"] as const) {
    await page.goto(`/news/${CREATOR_SLUG}?lang=${lang}`);
    await expect(page.getByTestId("article-kicker")).toHaveText(/^CREATOR · (외신|Prensa internacional) · /, { timeout: 30_000 });
  }
  // 개막 기사 지면 — 서명은 같고 머리는 "분야 · 개막 · 발표 날짜"
  await page.goto(`/news/${OPEN_SLUG}?lang=ko`);
  await expect(page.getByText(BYLINE.ko, { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("article-kicker")).toHaveText(/^K-POP · 개막 · \d{4}-\d{2}-\d{2} 발표$/);
  await expectNoConsoleErrors(errors);
});

// NEWS-4 PR 2 — /news 가 뉴스룸 홈으로 바뀌었다(D-136): 외신은 Global Trending 칸에 "분야 · TIOZ · 날짜", 개막 기사는 분류 이름 "개막".
test("② /news 뉴스룸 홈 — 외신은 'K-POP · TIOZ' · 개막은 분류 '개막'", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto("/news?lang=ko");
  await dismissConsent(page);
  const items = page.getByTestId("news-list-item");
  await expect(items.filter({ hasText: PRESS_TITLE }).first()).toContainText("K-POP · TIOZ", { timeout: 30_000 });
  await expect(items.filter({ hasText: OPEN_TITLE }).first()).toContainText("개막");
  await page.screenshot({ path: "test-results-emulator/press2a-news-list-1440.png", clip: { x: 0, y: 0, width: 1440, height: 600 } });
  await expectNoConsoleErrors(errors);
});

test("③ 홈 뉴스룸 — 외신은 LATEST · HOT 에 없다(전체 · K-POP 탭)", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto("/pitch?lang=ko");
  await dismissConsent(page);
  const latest = page.getByTestId("pitch-news-col-latest");
  const hot = page.getByTestId("pitch-news-col-hot");
  await expect(latest.getByTestId("pitch-news-latest-item").first()).toContainText(OPEN_TITLE, { timeout: 30_000 });
  for (const tab of ["all", "kpop"] as const) {
    if (tab === "kpop") await page.getByTestId("pitch-news-tab-kpop").click();
    await expect(latest.getByTestId("pitch-news-latest-item").first()).toContainText(OPEN_TITLE);
    await expect(latest.getByText(PRESS_TITLE)).toHaveCount(0);
    await expect(hot.getByText(PRESS_TITLE)).toHaveCount(0);
    await page.getByTestId("pitch-newsroom").screenshot({ path: `test-results-emulator/press2a-home-${tab}-1440.png` });
  }
  await expectNoConsoleErrors(errors);
});

test("③-390 홈 뉴스룸(390 폭) — 외신은 LATEST · HOT 에 없다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/pitch?lang=ko");
  await dismissConsent(page);
  const newsroom = page.getByTestId("pitch-newsroom");
  await expect(newsroom.getByTestId("pitch-news-latest-item").first()).toContainText(OPEN_TITLE, { timeout: 30_000 });
  // PRESS-1 PR 3 부터 외신은 WORLD PRESS 열에는 나온다 — LATEST · HOT 에만 없다.
  await expect(newsroom.getByTestId("pitch-news-col-latest").getByText(PRESS_TITLE)).toHaveCount(0);
  await expect(newsroom.getByTestId("pitch-news-col-hot").getByText(PRESS_TITLE)).toHaveCount(0);
  await expect(newsroom.getByTestId("pitch-news-col-press").getByTestId("pitch-news-press-item").first()).toContainText(PRESS_TITLE);
  await newsroom.screenshot({ path: "test-results-emulator/press2a-home-all-390.png" });
});
