/**
 * NEWS-4 PR 3 — 기사 페이지 `/news/[slug]` · 분류 목록 `/news/section/[key]` (원장 D-136 · 캔버스 ② · ③ ·
 * 에뮬레이터 · AI 를 부르지 않는다 · 기사는 시험 자료를 직접 넣는다 — 발행 단추를 누르지 않는다).
 *
 *   ① 기사 페이지(1440 · 390): 공통 머리(분류 7개 탭 · 지금 분류 금색 밑줄 · 검색창이 분류 줄 오른쪽 · 언어 단추 없음) ·
 *      머리에는 "분야 · 분류 · 발표 날짜"만 · 막대 · 원 그림(길이 · 조각은 숫자에서 계산) · [이 대회 차트 보기] ·
 *      배너 `newsroom-article` · 꼬리(서명 바로 아래 고친 시각 · ✦ AI-Report 8px) · 오른쪽 공통 칸 + 세로 배너(휴대폰엔 없음)
 *   ② 옛 발행 기사 — 숫자 칸 · VS 칸을 지금처럼 그린다 · 고친 적 없으면 고친 시각 줄 없음 · 대회 없으면 차트 단추 없음
 *   ③ 분류 목록(1440 · 390): 분류 이름 · 두 칸 10줄 · 11번째 기사는 2쪽(칸마다 따로 · 주소 ?p · ?pp) · 배너 · 사진 바닥선
 *   ④ 분야 탭 — 그 분야 기사만(주소 ?cat=) · 10개 이하면 쪽 번호 없음
 *   ⑤ 기사가 없는 분류 — 안내 한 줄만(3언어) · 빈 카드 없음
 *   ⑥ 모르는 분류 키 = 404
 *   ⑦ 공통 머리 검색창 → 뉴스룸 홈 검색(/news?q=)
 *   ⑧ 영어 · 스페인어 글자
 *   ⑨ 사진 없는 기사의 뉴스룸 히어로 — 왕관 마크가 밝게 보인다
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

const SHOTS = "test-results-emulator/news4-pr3-article-section";
mkdirSync(SHOTS, { recursive: true });

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** 2026-12-04 09:00 KST */
const ANNOUNCED = Date.UTC(2026, 11, 4, 0, 0);
/** 2026-12-08 14:30 KST */
const REVISED = Date.UTC(2026, 11, 8, 5, 30);

async function seedTournament(id: string, category: string, createdMs: number) {
  await db()
    .collection("tournaments")
    .doc(id)
    .set({
      title: `시험 대회 ${id}`,
      titleI18n: { ko: `시험 대회 ${id}`, en: `Test ${id}`, es: `Prueba ${id}` },
      description: { ko: "", en: "", es: "" },
      category,
      status: "active",
      hostUid: "e2e-admin",
      tournamentDeadline: Timestamp.fromMillis(Date.now() + 7 * DAY),
      totalContestants: 48,
      createdAt: Timestamp.fromMillis(createdMs),
    });
  await db()
    .collection("ranking_cache")
    .doc(id)
    .set({
      runsTotal: 30,
      generatedAt: Timestamp.fromMillis(Date.now() - HOUR),
      rankings: ["하나", "둘", "셋"].map((name, i) => ({ rank: i + 1, contestantId: `${id}-c${i}`, name, videoId: null, score: 900 - i * 50 })),
    });
}

interface Art {
  slug: string;
  template: string;
  origin: string;
  ko: string;
  ms: number;
  tournamentId?: string;
  category?: string;
  body?: Record<"ko" | "en" | "es", unknown[]>;
  asOf?: string;
  revisedMs?: number;
}

async function seedArticle(a: Art) {
  await db()
    .collection("news")
    .doc(a.slug)
    .set({
      slug: a.slug,
      status: "published",
      template: a.template,
      origin: a.origin,
      title: { ko: a.ko, en: `EN ${a.slug}`, es: `ES ${a.slug}` },
      subhead: { ko: `${a.ko} 부제`, en: `EN sub ${a.slug}`, es: `ES sub ${a.slug}` },
      body: a.body ?? { ko: [{ type: "lead", text: "본문" }], en: [], es: [] },
      evidence: { asOf: a.asOf ?? "", stats: [] },
      tournamentId: a.tournamentId ?? null,
      ...(a.category ? { category: a.category, sources: [], photoKeyword: "default", rewriteCount: 0 } : {}),
      ...(a.revisedMs ? { revisedAt: Timestamp.fromMillis(a.revisedMs) } : {}),
      createdAt: Timestamp.fromMillis(a.ms),
      publishedAt: Timestamp.fromMillis(a.ms),
    });
}

const bar = (title: string, desc: string, note: string, name: string) => ({
  type: "infographic",
  chart: "bar",
  title,
  desc,
  note,
  max: 1000,
  items: [
    { label: `${name} A`, value: 812 },
    { label: `${name} B`, value: 744 },
    { label: `${name} C`, value: 701, highlight: true },
  ],
});
const pie = (title: string, labels: [string, string, string]) => ({
  type: "infographic",
  chart: "pie",
  title,
  items: [
    { label: labels[0], value: 46 },
    { label: labels[1], value: 31 },
    { label: labels[2], value: 23 },
  ],
});

/** 새 지면 기사 — 리드 · 문단 · 막대 그림 · 문단 · 원 그림 · 끝 한 줄. 숫자는 세 언어가 같다. */
const NEW_BODY = {
  ko: [
    { type: "lead", text: "한 주 사이에 팬들의 선택이 가장 크게 움직인 곳은 어디였을까." },
    { type: "paragraph", text: "엔트리 A가 Crown Score 812로 가장 높은 자리를 지켰습니다." },
    bar("올해의 아티스트 · 이번 주 Crown Score", "0~1000 · 12.04 09:00 발표", "금색 = 이번 주 새로 윗자리에 든 엔트리", "엔트리"),
    { type: "paragraph", text: "분야별로는 K-POP 차트가 가장 많이 발표됐습니다." },
    pie("분야별 발표 차트", ["K-POP", "크리에이터", "그 밖"]),
    { type: "closer", text: "다음 주 차트에서 다시 만나요." },
  ],
  en: [
    { type: "lead", text: "Where did fan picks move the most this week?" },
    { type: "paragraph", text: "Entry A kept the top spot with a Crown Score of 812." },
    bar("Artist of the Year · this week's Crown Score", "0–1000 · announced 12.04 09:00", "Gold = new to the top spots this week", "Entry"),
    { type: "paragraph", text: "By area, K-POP charts were announced most often." },
    pie("Charts announced by area", ["K-POP", "Creator", "Others"]),
    { type: "closer", text: "See you at next week's chart." },
  ],
  es: [
    { type: "lead", text: "¿Dónde se movieron más las elecciones de los fans esta semana?" },
    { type: "paragraph", text: "La entrada A mantuvo el primer puesto con un Crown Score de 812." },
    bar("Artista del año · Crown Score de esta semana", "0–1000 · publicado 12.04 09:00", "Dorado = nuevas en los primeros puestos", "Entrada"),
    { type: "paragraph", text: "Por área, los charts de K-POP fueron los más publicados." },
    pie("Charts publicados por área", ["K-POP", "Creador", "Otros"]),
    { type: "closer", text: "Nos vemos en el chart de la próxima semana." },
  ],
};

const OLD_BODY = {
  ko: [
    { type: "hero", kicker: "OPEN", title: "올해의 팀 개막", subtitle: "엔트리 48개" },
    { type: "lead", text: "옛 지면의 첫 문단입니다." },
    { type: "stats", items: [{ n: "48", l: "ENTRIES" }, { n: "12-26", l: "DEADLINE" }] },
    { type: "matchups", pairs: [{ left: { group: "가 그룹", title: "가 무대" }, right: { group: "나 그룹", title: "나 무대" } }], note: "옛 기사의 대진 메모" },
    { type: "closer", text: "옛 기사의 끝 한 줄." },
  ],
  en: [],
  es: [],
};

const WEEKLY: Art[] = Array.from({ length: 12 }, (_, i) => {
  const n = String(i + 1).padStart(2, "0");
  return { slug: `w${n}`, template: "weekly", origin: "cron_weekly", ko: `주간 차트 기사 ${n}`, ms: 0, tournamentId: i < 6 ? "kp1" : "cr1" };
});

test.beforeEach(async ({ page }) => {
  await resetEmulators();
  const now = Date.now();
  for (const [id, order] of [["KPOP", 1], ["CREATOR", 2]] as const) {
    await db()
      .collection("categories")
      .doc(id)
      .set({ name: { ko: id === "KPOP" ? "K-POP" : "크리에이터", en: id === "KPOP" ? "K-POP" : "Creator", es: id === "KPOP" ? "K-POP" : "Creador" }, status: "live", phase: 1, order });
  }
  await seedTournament("kp1", "KPOP", now - HOUR);
  await seedTournament("cr1", "CREATOR", now - 2 * HOUR);
  for (const [i, a] of WEEKLY.entries()) await seedArticle({ ...a, ms: now - (i + 1) * HOUR });
  await seedArticle({ slug: "art-new", template: "result", origin: "event_champion", ko: "이번 주, 팬의 마음이 가장 오래 머문 무대는", ms: ANNOUNCED, tournamentId: "kp1", body: NEW_BODY, asOf: "2026-12-04 09:00 KST", revisedMs: REVISED });
  await seedArticle({ slug: "art-old", template: "open", origin: "event_open", ko: "옛 개막 기사", ms: now - 3 * DAY, body: OLD_BODY });
  for (const i of [1, 2]) await seedArticle({ slug: `press${i}`, template: "column", origin: "cron_press", ko: `외신 기사 ${i}`, ms: now - i * 30 * 60_000, category: i === 1 ? "kpop" : "creator" });
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(now)).replace(/-/g, "");
  await db().collection("news_views").doc("w12").set({ total: 40, [`d${today}`]: 7 });
  await stubYouTubeImages(page);
});

async function open(page: Page, path: string, testId: string) {
  await page.goto(path);
  await dismissConsent(page);
  // 캡처를 가리지 않게 쿠키 동의 바를 "필수만"으로 닫는다.
  await expect(page.getByTestId(testId)).toBeVisible();
  await page.locator(".cookie-banner .btn-ghost").click({ timeout: 5000 }).catch(() => undefined);
}

const slugs = (page: Page, card: string) =>
  page.locator(`[data-card="${card}"]`).evaluateAll((els) => els.map((e) => e.getAttribute("data-slug")));

const bannerSize = (page: Page, slot: string) =>
  page.locator(`[data-banner-slot="${slot}"]`).evaluate((b) => {
    const r = b.getBoundingClientRect();
    return `${Math.round(r.width)}x${Math.round(r.height)}`;
  });

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

/** 공통 머리 — 분류 7개 탭 · 지금 분류만 밑줄 · 검색창이 분류 줄의 오른쪽 · 언어 단추 없음. */
async function expectHead(page: Page, current: string, wide: boolean) {
  const head = page.getByTestId("news-head");
  await expect(head.getByTestId("news-head-brand")).toHaveText("NEWS");
  await expect(head.getByTestId("news-head-areas").locator("a")).toHaveText(["ALL", "K-POP", "CREATOR"]);
  await expect(head.getByTestId("news-head-sections").locator("a")).toHaveText(["개막", "차트", "주간 차트", "이슈", "사설", "기획", "외신"]);
  await expect(head.getByTestId("news-head-sections").locator('[aria-current="page"]')).toHaveText([current]);
  await expect(head.getByTestId("news-head-search-input")).toHaveAttribute("placeholder", "기사 검색");
  // 머리 안의 단추는 검색 단추 하나뿐 — 언어 단추가 없다.
  await expect(head.locator("button")).toHaveCount(1);
  await expect(head).not.toContainText(/\b(KO|EN|ES)\b/);
  if (wide) {
    const g = await head.evaluate((el) => {
      const nav = el.querySelector('[data-testid="news-head-sections"]')!.getBoundingClientRect();
      const search = el.querySelector('[data-testid="news-head-search"]')!.getBoundingClientRect();
      const row = el.getBoundingClientRect();
      return { sameRow: Math.abs((nav.top + nav.bottom) / 2 - (search.top + search.bottom) / 2) < 12, right: Math.abs(row.right - search.right), after: search.left >= nav.right, width: search.width };
    });
    expect(g.sameRow).toBe(true);
    expect(g.after).toBe(true);
    expect(g.right).toBeLessThanOrEqual(1);
    expect(Math.round(g.width)).toBe(260);
  }
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 기사 페이지 — 새 지면 (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const errors = collectConsoleErrors(page);
    await open(page, "/news/art-new?lang=ko", "news-article");
    const wide = vp.width === 1440;

    await expectHead(page, "차트", wide);

    // 머리에는 "분야 · 분류 · 발표 날짜"만 — 서명 · 데이터 기준 · 고친 시각은 꼬리에.
    const card = page.getByTestId("article-card");
    await expect(card.getByTestId("article-kicker")).toHaveText("K-POP · 차트 · 2026-12-04 발표");
    await expect(card.getByRole("heading", { level: 1 })).toHaveText("이번 주, 팬의 마음이 가장 오래 머문 무대는");
    const order = await card.evaluate((el) => [...el.children].map((c) => c.getAttribute("data-testid") ?? c.tagName.toLowerCase()));
    expect(order.slice(0, 3)).toEqual(["article-kicker", "h1", "p"]);
    expect(order[order.length - 1]).toBe("article-tail");
    if (wide) {
      expect(await card.getByRole("heading", { level: 1 }).evaluate((el) => getComputedStyle(el).fontSize)).toBe("40px");
      expect(await card.evaluate((el) => getComputedStyle(el).paddingLeft)).toBe("48px");
    }

    // 막대 그림 — 길이는 숫자 ÷ 기준값(1000) · 강조 막대 하나
    const figs = card.getByTestId("article-infographic");
    await expect(figs).toHaveCount(2);
    const barFig = figs.first();
    await expect(barFig).toHaveAttribute("data-chart", "bar");
    await expect(barFig).toContainText("올해의 아티스트 · 이번 주 Crown Score");
    await expect(barFig).toContainText("0~1000 · 12.04 09:00 발표");
    await expect(barFig).toContainText("금색 = 이번 주 새로 윗자리에 든 엔트리");
    const bars = await barFig.getByTestId("infographic-bar").evaluateAll((rows) =>
      rows.map((r) => {
        const track = r.children[1] as HTMLElement;
        const fill = track.firstElementChild as HTMLElement;
        return {
          pct: r.getAttribute("data-pct"),
          on: r.getAttribute("data-highlight"),
          ratio: Math.round((fill.getBoundingClientRect().width / track.getBoundingClientRect().width) * 1000) / 10,
          color: getComputedStyle(fill).backgroundColor,
          text: (r.children[2] as HTMLElement).innerText,
        };
      }),
    );
    expect(bars.map((b) => b.pct)).toEqual(["81.2", "74.4", "70.1"]);
    expect(bars.map((b) => b.text)).toEqual(["812", "744", "701"]);
    expect(bars.map((b) => b.on)).toEqual([null, null, "true"]);
    for (const b of bars) expect(Math.abs(b.ratio - Number(b.pct))).toBeLessThan(1);
    expect(bars[2].color).not.toBe(bars[0].color);

    // 원 그림 — 조각은 합에 대한 백분율
    const pieFig = figs.nth(1);
    await expect(pieFig).toHaveAttribute("data-chart", "pie");
    expect(await pieFig.getByTestId("infographic-slice").evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/\s+/g, " ").trim()))).toEqual([
      "K-POP 46%",
      "크리에이터 31%",
      "그 밖 23%",
    ]);
    const pieEl = pieFig.getByTestId("infographic-pie");
    expect(await pieEl.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("conic-gradient");
    await expect(pieEl).toHaveAttribute("aria-label", "K-POP 46% · 크리에이터 31% · 그 밖 23%");

    // [이 대회 차트 보기] → 배너 → 꼬리
    await expect(card.getByTestId("article-see-chart")).toHaveText("이 대회 차트 보기");
    await expect(card.getByTestId("article-see-chart")).toHaveAttribute("href", "/arena/kp1/ranking");
    await expect(card.locator('[data-banner-slot="newsroom-article"]')).toBeVisible();
    expect(await bannerSize(page, "newsroom-article")).toBe(wide ? "728x90" : "320x100");

    const tail = card.getByTestId("article-tail");
    const tailOrder = await tail.evaluate((el) => [...el.children].map((c) => c.getAttribute("data-testid") ?? "line"));
    expect(tailOrder).toEqual(["line", "article-byline", "revised-at", "ai-report"]);
    await expect(tail).toContainText("데이터 기준 2026-12-04 09:00 KST");
    await expect(tail.getByTestId("article-byline")).toHaveText("TIOZ 작성 · WorldCrown48 뉴스데스크 검수");
    await expect(tail.getByTestId("revised-at")).toHaveText("고친 시각 2026-12-08 14:30 KST");
    await expect(tail).not.toContainText("press@");
    const ai = tail.getByTestId("ai-report");
    await expect(ai).toContainText("✦ AI-Report");
    expect(await ai.evaluate((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).opacity])).toEqual(["8px", "0.5"]);
    await expect(page.getByTestId("ai-report")).toHaveCount(1);

    // 오른쪽 공통 칸 — 최신 차트 · 배너 300×250 · Global Trending · 세로 배너 300×600(휴대폰에는 없다)
    const side = page.getByTestId("news-side");
    await expect(side.getByTestId("news-side-chart")).toHaveCount(2);
    await expect(side.getByTestId("news-side-world").locator("h2")).toHaveText("Global Trending");
    expect(await bannerSize(page, "news-side")).toBe("300x250");
    if (wide) {
      expect(await bannerSize(page, "news-side-tall")).toBe("300x600");
      const cols = await page.evaluate(() => {
        const c = document.querySelector('[data-testid="article-card"]')!.getBoundingClientRect();
        const s = document.querySelector('[data-testid="news-side"]')!.getBoundingClientRect();
        return { side: Math.round(s.width), gap: Math.round(s.left - c.right), sameTop: Math.abs(s.top - c.top) < 2 };
      });
      expect(cols).toEqual({ side: 372, gap: 24, sameTop: true });
    } else {
      await expect(page.locator('[data-banner-slot="news-side-tall"]')).toHaveCount(0);
    }
    await expect(page.getByTestId("newsroom-tours").locator("h2")).toHaveText("인기 토너먼트");

    expect(await noOverflow(page)).toBe(true);
    await expectNoForbiddenWords(page);
    await page.screenshot({ path: `${SHOTS}/article-${vp.name}.png`, fullPage: true });
    await expectNoConsoleErrors(errors);
  });

  test(`③ 분류 목록 — 두 칸 10줄 · 11번째 기사는 2쪽 (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const errors = collectConsoleErrors(page);
    await open(page, "/news/section/weekly?lang=ko", "news-section");
    const wide = vp.width === 1440;

    await expectHead(page, "주간 차트", wide);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("주간 차트");
    await expect(page.getByTestId("section-col-latest").locator("h2")).toHaveText("Latest News");
    await expect(page.getByTestId("section-col-popular").locator("h2")).toHaveText("Most Popular");

    // 칸마다 10줄 — Latest 는 최신순, Most Popular 첫 줄은 오늘 조회가 있는 기사
    await expect(page.locator('[data-card="latest"]')).toHaveCount(10, { timeout: 30_000 });
    expect(await slugs(page, "latest")).toEqual(WEEKLY.slice(0, 10).map((a) => a.slug));
    const popular = await slugs(page, "popular");
    expect(popular).toHaveLength(10);
    expect(popular[0]).toBe("w12");
    await expect(page.locator('[data-card="latest"]').first()).toContainText(/K-POP · \d{2}\.\d{2} 발표/);

    // 사진 150×112(휴대폰 120×90) · 날짜 줄 = 사진 바닥선
    const geo = await page.locator('[data-card="latest"]').evaluateAll((cards) =>
      cards.map((c) => {
        const img = (c.querySelector("[data-thumb]") as HTMLElement).getBoundingClientRect();
        const meta = (c.querySelector("[data-meta]") as HTMLElement).getBoundingClientRect();
        return { size: `${Math.round(img.width)}x${Math.round(img.height)}`, diff: Math.abs(img.bottom - meta.bottom) };
      }),
    );
    for (const g of geo) {
      expect(g.size).toBe(wide ? "150x112" : "120x90");
      expect(g.diff).toBeLessThanOrEqual(1);
    }

    // 쪽 번호 — 지금 쪽 1 · [다음 ›] · 첫 쪽에는 [‹ 이전] 없음
    const pager = page.getByTestId("section-pager-latest");
    await expect(pager.locator('[aria-current="page"]')).toHaveText("1");
    await expect(pager.getByTestId("section-pager-latest-next")).toHaveText("다음 ›");
    await expect(pager.getByTestId("section-pager-latest-prev")).toHaveCount(0);
    await expect(pager.getByTestId("section-pager-latest-page-2")).toHaveAttribute("aria-label", "2쪽");
    await expect(pager.getByTestId("section-pager-latest-page-2")).toHaveAttribute("href", "/news/section/weekly?p=2&lang=ko");

    await expect(page.locator('[data-banner-slot="news-section-below"]')).toBeVisible();
    expect(await bannerSize(page, "news-section-below")).toBe(wide ? "728x90" : "320x100");
    if (wide) expect(await bannerSize(page, "news-side-tall")).toBe("300x600");
    else await expect(page.locator('[data-banner-slot="news-side-tall"]')).toHaveCount(0);
    await expect(page.getByTestId("newsroom-tours")).toBeVisible();
    expect(await noOverflow(page)).toBe(true);
    await expectNoForbiddenWords(page);
    await page.screenshot({ path: `${SHOTS}/section-${vp.name}.png`, fullPage: true });

    // [다음 ›] — Latest 만 2쪽으로(11 · 12번째 기사) · Most Popular 는 그대로 1쪽
    await pager.getByTestId("section-pager-latest-next").click();
    await expect(page).toHaveURL(/\/news\/section\/weekly\?p=2&lang=ko$/);
    expect(await slugs(page, "latest")).toEqual(["w11", "w12"]);
    await expect(page.locator('[data-card="popular"]')).toHaveCount(10);
    await expect(pager.locator('[aria-current="page"]')).toHaveText("2");
    await expect(pager.getByTestId("section-pager-latest-prev")).toHaveText("‹ 이전");
    await expect(pager.getByTestId("section-pager-latest-next")).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/section-page2-${vp.name}.png`, fullPage: true });

    // 주소로 바로 열어도 같은 쪽 — Most Popular 2쪽
    await open(page, "/news/section/weekly?pp=2&lang=ko", "news-section");
    await expect(page.locator('[data-card="popular"]')).toHaveCount(2, { timeout: 30_000 });
    await expect(page.locator('[data-card="latest"]')).toHaveCount(10);
    await expectNoConsoleErrors(errors);
  });
}

test("② 옛 발행 기사 — 숫자 칸 · VS 칸은 지금처럼 · 고친 시각 줄 · 차트 단추 없음", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = collectConsoleErrors(page);
  await open(page, "/news/art-old?lang=ko", "news-article");
  const card = page.getByTestId("article-card");
  await expect(page.getByTestId("news-head-sections").locator('[aria-current="page"]')).toHaveText(["개막"]);
  await expect(card.getByTestId("article-kicker")).toHaveText(/^개막 · \d{4}-\d{2}-\d{2} 발표$/);
  await expect(card).toContainText("올해의 팀 개막");
  await expect(card).toContainText("ENTRIES");
  await expect(card).toContainText("가 무대");
  await expect(card).toContainText("VS");
  await expect(card).toContainText("옛 기사의 대진 메모");
  await expect(card.getByTestId("article-infographic")).toHaveCount(0);
  await expect(card.getByTestId("article-see-chart")).toHaveCount(0);
  await expect(card.getByTestId("revised-at")).toHaveCount(0);
  await expect(card.getByTestId("article-byline")).toBeVisible();
  await expect(card.getByTestId("ai-report")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/article-old-1440.png`, fullPage: true });
  await expectNoConsoleErrors(errors);
});

test("④ 분야 탭 — 그 분야 기사만 · 10개 이하면 쪽 번호 없음", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/news/section/weekly?lang=ko", "news-section");
  await expect(page.locator('[data-card="latest"]')).toHaveCount(10, { timeout: 30_000 });
  await page.getByTestId("news-head-area-creator").click();
  await expect(page).toHaveURL(/\/news\/section\/weekly\?cat=creator&lang=ko$/);
  await expect(page.getByTestId("news-head-area-creator")).toHaveAttribute("aria-current", "page");
  expect(await slugs(page, "latest")).toEqual(WEEKLY.slice(6).map((a) => a.slug));
  await expect(page.getByTestId("section-pager-latest")).toHaveCount(0);
  await expect(page.getByTestId("section-pager-popular")).toHaveCount(0);
});

test("⑤ 기사가 없는 분류 — 안내 한 줄만(3언어) · 빈 카드 없음", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = collectConsoleErrors(page);
  for (const [lang, text, title] of [
    ["ko", "이 분류의 기사가 아직 없어요", "사설"],
    ["en", "No articles in this section yet", "Editorial"],
    ["es", "Aún no hay artículos en esta sección", "Editorial"],
  ] as const) {
    await open(page, `/news/section/editorial?lang=${lang}`, "news-section");
    await expect(page.getByTestId("section-empty")).toHaveText(text, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByTestId("section-col-latest")).toHaveCount(0);
    await expect(page.getByTestId("news-section").locator('[data-card="latest"], [data-card="popular"]')).toHaveCount(0);
    await expect(page.getByTestId("news-side")).toBeVisible();
  }
  await page.screenshot({ path: `${SHOTS}/section-empty-1440.png`, fullPage: true });
  await expectNoConsoleErrors(errors);
});

test("⑥ 모르는 분류 키 = 404", async ({ page }) => {
  const res = await page.goto("/news/section/nope");
  expect(res?.status()).toBe(404);
  await expect(page.getByTestId("news-section")).toHaveCount(0);
});

test("⑦ 공통 머리 검색창 → 뉴스룸 홈 검색", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/news/art-new?lang=ko", "news-article");
  await page.getByTestId("news-head-search-input").fill("주간 차트 기사 03");
  await page.getByTestId("news-head-search-input").press("Enter");
  await expect(page).toHaveURL(/\/news\?q=.+&lang=ko$/);
  await expect(page.getByTestId("newsroom-search-results")).toBeVisible({ timeout: 30_000 });
  expect(await slugs(page, "search")).toEqual(["w03"]);
});

test("⑧ 영어 · 스페인어 글자", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = collectConsoleErrors(page);
  for (const w of [
    { lang: "en", kicker: "K-POP · Chart · 2026-12-04 announced", chart: "See this Tournament's chart", revised: "Updated 2026-12-08 14:30 KST", next: "Next ›", prev: "‹ Previous", page2: "Page 2", h1: "Weekly Chart", fig: "Artist of the Year · this week's Crown Score" },
    { lang: "es", kicker: "K-POP · Chart · 2026-12-04 publicado", chart: "Ver el chart de este Tournament", revised: "Actualizado 2026-12-08 14:30 KST", next: "Siguiente ›", prev: "‹ Anterior", page2: "Página 2", h1: "Chart semanal", fig: "Artista del año · Crown Score de esta semana" },
  ]) {
    await open(page, `/news/art-new?lang=${w.lang}`, "news-article");
    await expect(page.getByTestId("article-kicker")).toHaveText(w.kicker);
    await expect(page.getByTestId("article-see-chart")).toHaveText(w.chart);
    await expect(page.getByTestId("revised-at")).toHaveText(w.revised);
    await expect(page.getByTestId("article-infographic").first()).toContainText(w.fig);
    // 숫자는 세 언어가 같다
    expect(await page.getByTestId("infographic-bar").evaluateAll((els) => els.map((e) => e.getAttribute("data-pct")))).toEqual(["81.2", "74.4", "70.1"]);
    await expectNoForbiddenWords(page);
    await page.screenshot({ path: `${SHOTS}/article-${w.lang}-1440.png`, fullPage: true });

    await open(page, `/news/section/weekly?p=2&lang=${w.lang}`, "news-section");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(w.h1);
    await expect(page.getByTestId("section-pager-latest-prev")).toHaveText(w.prev, { timeout: 30_000 });
    await expect(page.getByTestId("section-pager-popular-next")).toHaveText(w.next);
    await expect(page.getByTestId("section-pager-popular-page-2")).toHaveAttribute("aria-label", w.page2);
    await expectNoForbiddenWords(page);
  }
  await expectNoConsoleErrors(errors);
});

test("⑨ 사진 없는 기사의 뉴스룸 히어로 — 왕관 마크가 밝다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/news?lang=ko", "newsroom-home");
  const hero = page.getByTestId("newsroom-hero");
  await expect(hero).toBeVisible({ timeout: 30_000 });
  const mark = hero.locator('[data-thumb="mark"] img');
  await expect(mark).toBeVisible();
  const style = await mark.evaluate((el) => ({ filter: getComputedStyle(el).filter, opacity: Number(getComputedStyle(el).opacity) }));
  expect(style.filter).toContain("invert(1)");
  expect(style.opacity).toBeGreaterThanOrEqual(0.85);
  await page.screenshot({ path: `${SHOTS}/hero-mark-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 900 } });
});
