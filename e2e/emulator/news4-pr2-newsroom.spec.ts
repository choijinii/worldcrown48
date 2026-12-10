/**
 * NEWS-4 PR 2 — 뉴스룸 홈 `/news` (원장 D-136 · 캔버스 ① · 에뮬레이터 · AI 를 부르지 않는다).
 *
 *   ① 배치: NEWS ROOM · 분야 탭 · 검색창 · 히어로(분류 7개 · 점 7개) · Latest News / Most Popular 각 5 ·
 *      오른쪽 칸 순서(최신 차트 5 → 배너 300×250 → Global Trending 5) · 배너 3자리 · 인기 토너먼트 4장 ·
 *      날짜 줄 = 사진 바닥선 · 긴 제목 "…" · 사진 없는 기사 = 왕관 마크 칸 · 가로 넘침 없음 (1440 · 390)
 *   ② 히어로가 5초 뒤 다음 분류로 · 점을 누르면 그 분류로
 *   ③ 줄어든 움직임 설정이면 자동으로 넘기지 않는다
 *   ④ 분야 탭 — CREATOR 만 남는다(주소 ?cat=creator)
 *   ⑤ 검색 — 제목 · 부제에 그 말이 든 기사만(주소 ?q=) · 없으면 안내 하나
 *   ⑥ 기사가 하나도 없으면 안내 하나만 — 히어로 · 두 칸 · 빈 카드 없음
 *   ⑦ 영어 · 스페인어 글자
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
  seedImageTournament,
  stubYouTubeImages,
} from "./helpers";

const SHOTS = "test-results-emulator/news4-pr2-newsroom";
mkdirSync(SHOTS, { recursive: true });

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** 1×1 그림 — 본문 첫 그림이 있는 기사(사진 칸)용. */
const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const LONG_TITLE = "아주 긴 제목 시험 — 올해의 팀 개막 소식을 세 줄이 넘도록 길게 길게 이어 적어 끝이 말줄임으로 잘리는지 확인하는 제목입니다 정말로 길게 한 번 더 이어서 적습니다";
const LONG_SUB = "아주 긴 부제 시험 — 엔트리 48개가 첫 선택을 기다린다는 이야기를 두 줄이 넘도록 길게 이어 적어 끝이 말줄임으로 잘리는지 확인하는 부제입니다 한 번 더 길게 이어 적습니다 넓은 화면에서도 두 줄을 넘도록 같은 이야기를 한 번 더 길게 길게 이어 적습니다 마감은 12월 26일이고 엔트리 하나하나가 소중합니다";

async function seedTournament(id: string, o: { category?: string; deadlineMs?: number; createdMs: number; title?: string }) {
  await db()
    .collection("tournaments")
    .doc(id)
    .set({
      title: o.title ?? `시험 대회 ${id}`,
      titleI18n: { ko: o.title ?? `시험 대회 ${id}`, en: `Test ${id}`, es: `Prueba ${id}` },
      description: { ko: "", en: "", es: "" },
      category: o.category ?? "KPOP",
      status: "active",
      hostUid: "e2e-admin",
      tournamentDeadline: Timestamp.fromMillis(o.deadlineMs ?? Date.now() + 7 * DAY),
      totalContestants: 48,
      createdAt: Timestamp.fromMillis(o.createdMs),
    });
}

async function seedCache(id: string, runsTotal: number, top: string, generatedMs: number) {
  await db()
    .collection("ranking_cache")
    .doc(id)
    .set({
      runsTotal,
      generatedAt: Timestamp.fromMillis(generatedMs),
      rankings: [top, "둘", "셋"].map((name, i) => ({ rank: i + 1, contestantId: `${id}-c${i}`, name, videoId: null, score: 900 - i * 50 })),
    });
}

interface Art {
  slug: string;
  template: string;
  origin: string;
  ko: string;
  ageMs: number;
  tournamentId?: string;
  category?: string;
  sub?: string;
  img?: boolean;
}

async function seedArticle(a: Art, now: number) {
  await db()
    .collection("news")
    .doc(a.slug)
    .set({
      slug: a.slug,
      status: "published",
      template: a.template,
      origin: a.origin,
      title: { ko: a.ko, en: `EN ${a.slug}`, es: `ES ${a.slug}` },
      subhead: { ko: a.sub ?? `${a.ko} 부제`, en: `EN sub ${a.slug}`, es: `ES sub ${a.slug}` },
      body: { ko: [a.img ? { type: "hero", imageUrl: PIXEL } : { type: "lead", text: "본문" }], en: [], es: [] },
      evidence: { asOf: "", stats: [] },
      tournamentId: a.tournamentId ?? null,
      ...(a.category ? { category: a.category } : {}),
      createdAt: Timestamp.fromMillis(now - a.ageMs),
      publishedAt: Timestamp.fromMillis(now - a.ageMs),
    });
}

/** 외신 아닌 기사 8건(분류 6개) + 외신 6건. 최신순 = 적힌 순서. */
const LOCAL: Art[] = [
  { slug: "n-feature", template: "feature", origin: "manual_ai", ko: "기획 기사 크리에이터", ageMs: 1 * HOUR, tournamentId: "cr1", img: true },
  { slug: "n-editorial", template: "editorial", origin: "manual_ai", ko: "사설 기사", ageMs: 2 * HOUR },
  { slug: "n-runaway", template: "runaway", origin: "event_runaway", ko: "이슈 기사 독주", ageMs: 3 * HOUR, tournamentId: "kp1" },
  { slug: "n-weekly", template: "weekly", origin: "cron_weekly", ko: "주간 차트 기사", ageMs: 4 * HOUR },
  { slug: "n-result", template: "result", origin: "event_champion", ko: "차트 기사", ageMs: 5 * HOUR, tournamentId: "kp2", img: true },
  { slug: "n-open", template: "open", origin: "event_open", ko: LONG_TITLE, sub: LONG_SUB, ageMs: 6 * HOUR, tournamentId: "kp1" },
  { slug: "n-streak", template: "streak", origin: "event_streak", ko: "이슈 기사 장기 1위", ageMs: 7 * HOUR, tournamentId: "kp2" },
  { slug: "n-open-old", template: "open", origin: "event_open", ko: "옛 개막 기사", ageMs: 9 * DAY, tournamentId: "kp3" },
];
const PRESS: Art[] = [1, 2, 3, 4, 5, 6].map((i) => ({
  slug: `n-press${i}`,
  template: "column",
  origin: "cron_press",
  ko: i === 1 ? "지효, 공식 채널을 열다" : `외신 기사 ${i}`,
  ageMs: i * 30 * 60_000,
  category: i % 2 ? "kpop" : "creator",
  img: i === 1,
}));

test.beforeEach(async ({ page }) => {
  await resetEmulators();
  const now = Date.now();
  for (const [id, order] of [["KPOP", 1], ["CREATOR", 2]] as const) {
    await db()
      .collection("categories")
      .doc(id)
      .set({ name: { ko: id === "KPOP" ? "K-POP" : "크리에이터", en: id === "KPOP" ? "K-POP" : "Creator", es: id === "KPOP" ? "K-POP" : "Creador" }, status: "live", phase: 1, order });
  }
  await seedImageTournament("imgT1"); // KPOP · 그림 대회
  await db().collection("tournaments").doc("imgT1").update({ createdAt: Timestamp.fromMillis(now - 10 * 60_000) });
  for (const [i, id] of ["kp1", "kp2", "kp3", "kp4"].entries()) await seedTournament(id, { createdMs: now - (i + 1) * HOUR });
  await seedTournament("cr1", { category: "CREATOR", createdMs: now - 30 * 60_000, title: "크리에이터 시험 대회" });
  // 차트 6개(점수 열림) + 판 수가 모자란 1개 → 최신 차트에는 발표가 새로운 5개만.
  await seedCache("imgT1", 30, "엔트리01", now - 6 * HOUR);
  await seedCache("kp1", 50, "하나", now - 1 * HOUR);
  await seedCache("kp2", 20, "가", now - 2 * HOUR);
  await seedCache("kp3", 15, "나", now - 3 * HOUR);
  await seedCache("kp4", 12, "다", now - 4 * HOUR);
  await seedCache("cr1", 40, "라", now - 5 * HOUR);
  for (const a of [...LOCAL, ...PRESS]) await seedArticle(a, now);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(now)).replace(/-/g, "");
  await db().collection("news_views").doc("n-open-old").set({ total: 50, [`d${today}`]: 9 });
  await stubYouTubeImages(page);
});

async function open(page: Page, query = "lang=ko") {
  await page.goto(`/news?${query}`);
  await dismissConsent(page);
  // 캡처를 가리지 않게 쿠키 동의 바를 "필수만"으로 닫는다.
  await page.locator(".cookie-banner .btn-ghost").click({ timeout: 3000 }).catch(() => undefined);
  await expect(page.getByTestId("newsroom-home")).toBeVisible();
}

const slugs = (page: Page, card: string) =>
  page.locator(`[data-card="${card}"]`).evaluateAll((els) => els.map((e) => e.getAttribute("data-slug")));

/** 글 칸의 날짜 줄 아래 끝 = 그 사진의 아래 끝(±1px). */
async function expectDateOnPhotoBaseline(page: Page, cardSelector: string) {
  const diffs = await page.locator(cardSelector).evaluateAll((cards) =>
    cards.map((c) => {
      const img = c.querySelector("[data-thumb]") as HTMLElement;
      const meta = c.querySelector("[data-meta]") as HTMLElement;
      return Math.abs(img.getBoundingClientRect().bottom - meta.getBoundingClientRect().bottom);
    }),
  );
  expect(diffs.length).toBeGreaterThan(0);
  for (const d of diffs) expect(d).toBeLessThanOrEqual(1);
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 뉴스룸 홈 배치 (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.emulateMedia({ reducedMotion: "reduce" }); // 배치를 보는 동안 히어로가 넘어가지 않게(넘김은 ② · ③)
    const errors = collectConsoleErrors(page);
    await open(page);

    await expect(page.getByRole("heading", { level: 1, name: "NEWS ROOM" })).toBeVisible();
    await expect(page.getByTestId("newsroom-tabs").locator("a")).toHaveText(["ALL", "K-POP", "CREATOR"]);
    await expect(page.getByTestId("newsroom-search-input")).toHaveAttribute("placeholder", "기사 검색");

    // 히어로 — 분류 7개가 모두 기사를 가졌다 → 점 7개 · 첫 장 = 개막(가장 새 개막 기사)
    const hero = page.getByTestId("newsroom-hero");
    await expect(hero).toHaveAttribute("data-section", "open", { timeout: 30_000 });
    await expect(hero).toHaveAttribute("data-slug", "n-open");
    await expect(page.getByTestId("newsroom-hero-dot")).toHaveCount(7);
    await expect(page.getByTestId("newsroom-hero-dot").first()).toHaveAttribute("aria-label", "1번째 기사 보기 · 개막");
    await expect(hero).toContainText("개막 · K-POP");
    await expect(hero).toContainText(/\d{2}\.\d{2} 발표/);
    const box = await hero.boundingBox();
    expect(Math.abs(box!.width / box!.height - 16 / 9)).toBeLessThan(0.02);

    // 두 칸 — 각 5 · 외신 없음 · Most Popular 첫 줄 = 오늘 조회가 있는 기사
    await expect(page.getByTestId("newsroom-col-latest").locator("h2")).toHaveText("Latest News");
    await expect(page.getByTestId("newsroom-col-popular").locator("h2")).toHaveText("Most Popular");
    expect(await slugs(page, "latest")).toEqual(["n-feature", "n-editorial", "n-runaway", "n-weekly", "n-result"]);
    expect(await slugs(page, "popular")).toEqual(["n-open-old", "n-feature", "n-editorial", "n-runaway", "n-weekly"]);
    await expect(page.locator('[data-card="latest"]').first()).toContainText("기획");
    await expect(page.locator('[data-card="latest"]').first()).toContainText("CREATOR ·");

    // 오른쪽 칸 — 최신 차트 5 → 배너 → Global Trending 5
    const side = page.getByTestId("news-side");
    await expect(side.getByTestId("news-side-charts").locator("h2")).toHaveText("최신 차트");
    await expect(side.getByTestId("news-side-chart")).toHaveCount(5);
    expect(await side.getByTestId("news-side-chart").evaluateAll((els) => els.map((e) => e.getAttribute("data-tid")))).toEqual([
      "kp1",
      "kp2",
      "kp3",
      "kp4",
      "cr1",
    ]);
    await expect(side.getByTestId("news-side-chart").first()).toContainText("1위 · 하나");
    await expect(side.getByTestId("news-side-chart").first()).toHaveAttribute("href", "/arena/kp1/ranking");
    await expect(side.getByTestId("news-side-world").locator("h2")).toHaveText("Global Trending");
    expect(await slugs(page, "world")).toEqual(["n-press1", "n-press2", "n-press3", "n-press4", "n-press5"]);
    await expect(page.locator('[data-card="world"]').first()).toContainText("K-POP · TIOZ ·");
    await expect(page.locator('[data-card="world"]').nth(1)).toContainText("CREATOR · TIOZ ·");
    const order = await side.evaluate((el) =>
      [...el.children].map((c) => c.getAttribute("data-banner-slot") ?? c.getAttribute("data-testid")),
    );
    expect(order).toEqual(["news-side-charts", "news-side", "news-side-world"]);

    // 배너 3자리 — 빈 자리 없이 기본 공지
    for (const slot of ["newsroom-hero-below", "news-side", "newsroom-list"]) {
      const b = page.locator(`[data-banner-slot="${slot}"]`);
      await expect(b).toBeVisible();
      expect((await b.innerText()).trim().length).toBeGreaterThan(0);
    }
    const sizes = await page.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll("[data-banner-slot]")].map((b) => {
          const r = b.getBoundingClientRect();
          return [b.getAttribute("data-banner-slot"), `${Math.round(r.width)}x${Math.round(r.height)}`];
        }),
      ),
    );
    if (vp.width === 1440) {
      expect(sizes["newsroom-hero-below"]).toBe("728x90");
      expect(sizes["newsroom-list"]).toBe("970x90");
    } else {
      expect(sizes["newsroom-hero-below"]).toBe("320x100");
      expect(sizes["newsroom-list"]).toBe("320x100");
    }
    expect(sizes["news-side"]).toBe("300x250");

    // 인기 토너먼트 4장 — 판 수가 많은 순 · [참가하기]
    await expect(page.getByTestId("newsroom-tours").locator("h2")).toHaveText("인기 토너먼트");
    expect(await page.getByTestId("newsroom-tour-card").evaluateAll((els) => els.map((e) => e.getAttribute("data-tid")))).toEqual([
      "kp1",
      "cr1",
      "imgT1",
      "kp2",
    ]);
    await expect(page.getByTestId("newsroom-tour-pick").first()).toHaveText("참가하기");
    await expect(page.getByTestId("newsroom-tour-pick").first()).toHaveAttribute("href", "/arena?t=kp1");

    // 날짜 줄 = 사진 바닥선 · 긴 제목은 잘린다 · 사진 없는 기사는 왕관 마크 칸(빈 상자 없음)
    await expectDateOnPhotoBaseline(page, '[data-card="latest"], [data-card="popular"], [data-card="world"]');
    await page.getByTestId("newsroom-hero-dot").first().click();
    const clipped = await hero.evaluate((el) => {
      const spans = [...el.querySelectorAll("a > span:last-child > span")] as HTMLElement[];
      return spans.filter((s) => s.scrollHeight > s.clientHeight + 1).length;
    });
    expect(clipped).toBeGreaterThanOrEqual(2); // 제목 · 부제
    expect(await page.locator('[data-thumb="mark"]').count()).toBeGreaterThan(0);
    const emptyBoxes = await page.locator("[data-thumb]").evaluateAll(
      (els) => els.filter((e) => !e.querySelector("img") || e.getBoundingClientRect().width < 1).length,
    );
    expect(emptyBoxes).toBe(0);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await expectNoForbiddenWords(page);
    await page.screenshot({ path: `${SHOTS}/home-${vp.name}.png`, fullPage: true });
    await expectNoConsoleErrors(errors);
  });
}

test("② 히어로 — 5초 뒤 다음 분류 · 점을 누르면 그 분류", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const hero = page.getByTestId("newsroom-hero");
  await expect(hero).toHaveAttribute("data-section", /.+/, { timeout: 30_000 });
  // 점을 눌러 첫 장에서 5초를 새로 센다(화면이 뜬 뒤 흐른 시간과 상관없이 재기).
  await page.getByTestId("newsroom-hero-dot").nth(1).click();
  await page.getByTestId("newsroom-hero-dot").first().click();
  await expect(hero).toHaveAttribute("data-section", "open");
  await page.waitForTimeout(3000);
  await expect(hero).toHaveAttribute("data-section", "open"); // 5초가 되기 전에는 그대로
  await expect(hero).toHaveAttribute("data-section", "chart", { timeout: 4000 });
  await page.getByTestId("newsroom-hero-dot").nth(6).click();
  await expect(hero).toHaveAttribute("data-section", "world");
  await expect(hero).toHaveAttribute("data-slug", "n-press1");
  await expect(page.getByTestId("newsroom-hero-dot").nth(6)).toHaveAttribute("aria-current", "true");
  await expect(page.getByTestId("newsroom-hero-link")).toHaveAttribute("href", "/news/n-press1");
  await page.screenshot({ path: `${SHOTS}/hero-world-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 900 } });
  // 끝 장 다음은 처음으로
  await expect(hero).toHaveAttribute("data-section", "open", { timeout: 7000 });
});

test("③ 줄어든 움직임 설정 — 자동으로 넘기지 않는다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const hero = page.getByTestId("newsroom-hero");
  await expect(hero).toHaveAttribute("data-section", "open", { timeout: 30_000 });
  await page.waitForTimeout(6500);
  await expect(hero).toHaveAttribute("data-section", "open");
  await page.getByTestId("newsroom-hero-dot").nth(1).click();
  await expect(hero).toHaveAttribute("data-section", "chart");
});

test("④ 분야 탭 — CREATOR 만", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await expect(page.getByTestId("newsroom-hero")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("newsroom-tab-creator").click();
  await expect(page).toHaveURL(/\/news\?cat=creator&lang=ko$/);
  await expect(page.getByTestId("newsroom-tab-creator")).toHaveAttribute("aria-current", "page");
  expect(await slugs(page, "latest")).toEqual(["n-feature"]);
  expect(await slugs(page, "world")).toEqual(["n-press2", "n-press4", "n-press6"]);
  await expect(page.getByTestId("newsroom-hero-dot")).toHaveCount(2); // 기획 · 외신
  await expect(page.getByTestId("news-side-chart")).toHaveCount(1);
  await expect(page.getByTestId("newsroom-tour-card")).toHaveCount(1);
  // 주소로 바로 들어와도 같은 탭
  await open(page, "cat=creator&lang=ko");
  await expect(page.getByTestId("newsroom-tab-creator")).toHaveAttribute("aria-current", "page");
  await expect.poll(() => slugs(page, "latest")).toEqual(["n-feature"]);
});

test("⑤ 검색 — 제목 · 부제에 그 말이 든 발행 기사만", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = collectConsoleErrors(page);
  await open(page);
  await expect(page.getByTestId("newsroom-hero")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("newsroom-search-input").fill("지효");
  await page.getByTestId("newsroom-search-input").press("Enter");
  await expect(page).toHaveURL(/\/news\?q=%EC%A7%80%ED%9A%A8&lang=ko$/);
  await expect(page.getByTestId("newsroom-search-results")).toBeVisible();
  expect(await slugs(page, "search")).toEqual(["n-press1"]);
  await expect(page.getByTestId("newsroom-hero")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/search-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 900 } });
  // 영어 제목으로도 찾는다(3언어)
  await page.getByTestId("newsroom-search-input").fill("en n-weekly");
  await page.getByTestId("newsroom-search-input").press("Enter");
  await expect.poll(() => slugs(page, "search")).toEqual(["n-weekly"]);
  // 없는 말 → 안내 하나
  await page.getByTestId("newsroom-search-input").fill("없는말zzz");
  await page.getByTestId("newsroom-search-input").press("Enter");
  await expect(page.getByTestId("news-list-empty")).toHaveCount(1);
  await expect(page.getByTestId("newsroom-search-results")).toHaveCount(0);
  // 검색어를 지우면 홈으로
  await page.getByTestId("newsroom-search-input").fill("");
  await page.getByTestId("newsroom-search-input").press("Enter");
  await expect(page.getByTestId("newsroom-hero")).toBeVisible();
  await expect(page).toHaveURL(/\/news\?lang=ko$/);
  await expectNoConsoleErrors(errors);
});

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`⑥ 기사가 하나도 없을 때 — 안내 하나만 (${vp.name})`, async ({ page }) => {
    const docs = await db().collection("news").listDocuments();
    await Promise.all(docs.map((d) => d.delete()));
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const errors = collectConsoleErrors(page);
    await open(page);
    await expect(page.getByTestId("news-list-empty")).toHaveText("아직 발행된 기사가 없어요.", { timeout: 30_000 });
    await expect(page.getByTestId("news-list-empty")).toHaveCount(1);
    await expect(page.getByTestId("newsroom-hero")).toHaveCount(0);
    await expect(page.getByTestId("newsroom-col-latest")).toHaveCount(0);
    await expect(page.getByTestId("news-side-world")).toHaveCount(0);
    await expect(page.getByTestId("news-list-item")).toHaveCount(0);
    // 차트 · 배너 · 인기 토너먼트는 그대로
    await expect(page.getByTestId("news-side-chart")).toHaveCount(5);
    await expect(page.locator('[data-banner-slot="news-side"]')).toBeVisible();
    await expect(page.getByTestId("newsroom-tour-card")).toHaveCount(4);
    await page.screenshot({ path: `${SHOTS}/empty-${vp.name}.png`, fullPage: true });
    await expectNoConsoleErrors(errors);
  });
}

test("⑦ 영어 · 스페인어 글자", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [lang, w] of [
    ["en", { search: "Search news", charts: "Latest Charts", tours: "Popular Tournaments", pick: "Pick Now", tag: "Opening · K-POP", top: "No. 1 · 하나", dot: "Show article 1 · Opening", date: /\d{2}\.\d{2} announced/ }],
    ["es", { search: "Buscar noticias", charts: "Charts recientes", tours: "Tournaments populares", pick: "Elige ahora", tag: "Apertura · K-POP", top: "N.º 1 · 하나", dot: "Ver artículo 1 · Apertura", date: /\d{2}\.\d{2} publicado/ }],
  ] as const) {
    await open(page, `lang=${lang}`);
    const hero = page.getByTestId("newsroom-hero");
    await expect(hero).toHaveAttribute("data-section", "open", { timeout: 30_000 });
    await page.getByTestId("newsroom-hero-dot").first().click();
    await expect(hero).toContainText(w.tag);
    await expect(hero).toContainText(w.date);
    await expect(hero).toContainText(`${lang.toUpperCase()} n-open`);
    await expect(page.getByTestId("newsroom-hero-dot").first()).toHaveAttribute("aria-label", w.dot);
    await expect(page.getByTestId("newsroom-search-input")).toHaveAttribute("placeholder", w.search);
    await expect(page.getByTestId("news-side-charts").locator("h2")).toHaveText(w.charts);
    await expect(page.getByTestId("news-side-chart").first()).toContainText(w.top);
    await expect(page.getByTestId("newsroom-tours").locator("h2")).toHaveText(w.tours);
    await expect(page.getByTestId("newsroom-tour-pick").first()).toHaveText(w.pick);
    await expect(page.getByTestId("newsroom-col-latest").locator("h2")).toHaveText("Latest News");
    await expect(page.getByTestId("news-side-world").locator("h2")).toHaveText("Global Trending");
    await page.screenshot({ path: `${SHOTS}/home-${lang}-1440.png`, fullPage: true });
  }
});
