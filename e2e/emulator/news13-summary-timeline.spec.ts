/**
 * NEWS-13(쪽지 D-182 · D-183) — ＋ 줄에 인포그래픽 없음 · AI 그림 두 그릇(요약 카드 · 타임라인) 보임 → 눌러서 고치기 →
 * ✕ → [되돌리기] → 저장 → 지면(1440 · 390 · 한국어 · 영어). 에뮬레이터 · AI 를 부르지 않는다(초안은 AI 가 만든 모양 그대로 심는다).
 *
 *   ① 초안 — ＋ 줄 = 문단 · 요약 띠 · 사진 · 닫기 → 요약 카드를 눌러 단위 고치기 → 타임라인 날짜 모양을 섞으면 [넣기] 꺼짐(보탬 ②)
 *      → 타임라인 ✕ → [되돌리기] → 저장 → 서버 검사 빨강 0
 *   ② 발행된 기사 지면 — 요약 카드(강조 칸 하나 · 390 2열) · 타임라인(시간 순서 · 마지막 점 · 390 세로 · 영어 월 이름) · 폭 안
 *
 * [발행] · [다시 발행] · [경고 풀기] · [초안 만들기]는 누르지 않는다.
 * `bash scripts/e2e-emulator.sh e2e/emulator/news13-summary-timeline.spec.ts`
 */
import { mkdirSync } from "node:fs";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, expectNoForbiddenWords, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const SHOTS = "outputs/news-13-evidence";
mkdirSync(SHOTS, { recursive: true });

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

const news = (slug: string) => db().collection("news").doc(slug);
type Block = Record<string, unknown>;
type L = "ko" | "en" | "es";
const W = (l: L, ko: string, en: string, es: string) => ({ ko, en, es })[l];
const SUMMARY = (l: L): Block => ({
  type: "infographic",
  chart: "summary",
  title: W(l, "가수 A 한눈에", "Singer A at a glance", "Cantante A de un vistazo"),
  items: [
    { value: 1, unit: W(l, "위", "st", "º"), label: W(l, "이번 주 차트", "This week's chart", "Lista de esta semana"), highlight: true },
    { value: 11, unit: W(l, "회", "times", "veces"), label: W(l, "연속 발표", "Releases in a row", "Anuncios seguidos"), note: W(l, "발표 기준", "By release", "Por anuncio") },
    { value: 812, unit: W(l, "점", "pts", "pts"), label: "Crown Score" },
  ],
});
const TIMELINE = (l: L): Block => ({
  type: "infographic",
  chart: "timeline",
  title: W(l, "대회 흐름", "Tournament flow", "Flujo del torneo"),
  events: [
    { date: { y: 2026, m: 11, d: 26 }, title: W(l, "런칭", "Launch", "Lanzamiento") },
    { date: { y: 2026, m: 12, d: 3 }, title: W(l, "첫 발표", "First release", "Primer anuncio"), note: W(l, "48강", "Round of 48", "Ronda de 48") },
    { date: { y: 2026, m: 12, d: 17 }, title: W(l, "11회째 1위", "11th straight", "11.º seguido") },
    { date: { y: 2026, m: 12, d: 31 }, title: W(l, "마감", "Close", "Cierre") },
  ],
});
const seq = (l: L): Block[] => [
  { type: "lead", text: W(l, "가수 A가 이번 주 차트 1위입니다.", "Singer A is No. 1 this week.", "Cantante A es n.º 1 esta semana.") },
  {
    type: "paragraph",
    text: W(
      l,
      "가수 A는 11회 연속 발표에서 1위였고 Crown Score 812점입니다. 2026년 11월 26일 런칭, 12월 3일 첫 발표, 12월 17일 11회째 1위, 12월 31일 마감입니다.",
      "Singer A led 11 releases in a row with a Crown Score of 812. Launched November 26, 2026; first release December 3; 11th straight on December 17; closes December 31.",
      "Cantante A lideró 11 anuncios seguidos con un Crown Score de 812. Lanzamiento el 26 de noviembre de 2026; primer anuncio el 3 de diciembre; 11.º seguido el 17 de diciembre; cierre el 31 de diciembre.",
    ),
  },
  SUMMARY(l),
  { type: "paragraph", text: W(l, "흐름은 이어집니다.", "The run goes on.", "La racha sigue.") },
  TIMELINE(l),
  { type: "closer", text: W(l, "무대는 이어집니다.", "The stage goes on.", "El escenario sigue.") },
];

async function seed(slug: string, status: "draft" | "published"): Promise<void> {
  const body = { ko: seq("ko"), en: seq("en"), es: seq("es") };
  const text = { title: { ko: "가수 A 812점으로 1위", en: "Singer A tops with 812", es: "Cantante A lidera con 812" }, subhead: { ko: "", en: "", es: "" }, body };
  await news(slug).set({
    slug,
    status,
    template: "result",
    origin: "cron_result",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-29 09:00 KST", stats: [{ label: "엔트리", value: "48" }] },
    draftSeed: { kind: "result", data: "근거 데이터: 1위 812" },
    checkWarnings: [],
    checkBlocked: false,
    proofItems: [],
    proofBlocked: false,
    proofStatus: "done",
    publishedAt: status === "published" ? Timestamp.fromMillis(Date.now() - 60_000) : null,
    createdAt: Timestamp.fromMillis(Date.now()),
    ...text,
    checkedText: text,
  });
}

async function openDesk(page: Page, slug: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("draft-queue-row").first()).toBeVisible({ timeout: 30_000 });
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
}
async function closeConsentBand(page: Page): Promise<void> {
  await page.getByRole("button", { name: /Reject non-essential/ }).click({ timeout: 5000 }).catch(() => undefined);
}
/** 캡처용 — 위에 떠 있는 동의 바 · 메뉴바를 치운다(기능은 그대로). */
async function hideOverlays(page: Page): Promise<void> {
  await page.addStyleTag({ content: '[aria-label="Cookie consent"], .cb-reserve, header.wc-nav { display: none !important; }' });
}

const paper = (page: Page) => page.getByTestId("editor-paper");
const blockAt = (page: Page, i: number) => paper(page).getByTestId("edit-block").nth(i);
const kinds = async (page: Page) =>
  paper(page)
    .getByTestId("edit-block")
    .evaluateAll((els) => els.map((e) => e.querySelector("[data-chart]")?.getAttribute("data-chart") ?? e.getAttribute("data-block-type")));

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 초안 — ＋ 줄 · 두 그릇 고치기 · 날짜 모양 섞임 막힘 · ✕ · 되돌리기 · 저장 (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261229-n13a${vp.name.slice(0, 2)}`;
    await seed(slug, "draft");
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    await closeConsentBand(page);

    // AI 그림 두 그릇이 보인다 · ✕ 가 붙는다
    expect(await kinds(page)).toEqual(["lead", "paragraph", "summary", "paragraph", "timeline", "closer"]);
    await expect(paper(page).getByTestId("figure-close")).toHaveCount(2);
    await expect(blockAt(page, 2).getByTestId("infographic-card")).toHaveCount(3);
    await expect(blockAt(page, 4).getByTestId("infographic-event")).toHaveCount(4);

    // ＋ 줄 = 문단 · 요약 띠 · 사진 · 닫기(인포그래픽 없음 · 2개 상한 안내 없음)
    await blockAt(page, 1).getByTestId("para-add").click();
    await expect(page.getByTestId("insert-menu").locator("button")).toHaveText(["문단", "요약 띠", "사진", "닫기"]);
    await expect(page.getByTestId("insert-figure-limit")).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/insert-menu-${vp.name}.png`, fullPage: true });
    await page.getByTestId("insert-close").click();

    // 요약 카드를 눌러 고치기 — 줄 = 항목 이름 · 숫자 · 단위 · 덧붙이는 글 · 강조 · 단위를 고쳐 [넣기]
    await blockAt(page, 2).getByTestId("edit-figure").click();
    let form = page.getByTestId("figure-form");
    await expect(form.getByTestId("figure-chart-summary")).toHaveText("요약 카드");
    await expect(form.getByTestId("figure-chart-timeline")).toHaveText("타임라인");
    await expect(form.getByTestId("figure-chart-summary")).toHaveAttribute("aria-pressed", "true");
    await expect(form.getByTestId("figure-item-unit").nth(0)).toHaveValue("위");
    await expect(form.getByTestId("figure-item-unit").nth(0)).toHaveAttribute("aria-label", "단위");
    await form.getByTestId("figure-item-unit").nth(2).fill("점수");
    await expect(form.getByTestId("figure-preview").getByTestId("infographic-card")).toHaveCount(3);
    await page.screenshot({ path: `${SHOTS}/form-summary-${vp.name}.png`, fullPage: true });
    await form.getByTestId("insert-do").click();
    await expect(form).toHaveCount(0);
    await expect(blockAt(page, 2).getByTestId("infographic-card").nth(2)).toContainText("812점수");

    // 타임라인을 눌러 고치기 — 날짜 칸 이름 = 날짜 · 날짜 모양이 섞이면 [넣기] 꺼짐(보탬 ②) · 되돌리면 켜짐
    await blockAt(page, 4).getByTestId("edit-figure").click();
    form = page.getByTestId("figure-form");
    await expect(form.getByTestId("figure-item-date")).toHaveCount(4);
    await expect(form.getByTestId("figure-item-date").nth(1)).toHaveValue("2026.12.3");
    await expect(form.getByTestId("figure-item-date").nth(1)).toHaveAttribute("aria-label", "날짜");
    await form.getByTestId("figure-item-date").nth(1).fill("12.3");
    await expect(form.getByTestId("insert-do")).toBeDisabled();
    await page.screenshot({ path: `${SHOTS}/form-timeline-mixed-${vp.name}.png`, fullPage: true });
    await form.getByTestId("figure-item-date").nth(1).fill("2026.12.4");
    await expect(form.getByTestId("insert-do")).toBeEnabled();
    await form.getByTestId("insert-do").click();
    await expect(blockAt(page, 4).getByTestId("infographic-event-date").nth(1)).toHaveText("2026년 12월 4일");

    // ✕ → 빠짐 → [되돌리기] → 같은 자리
    await blockAt(page, 4).getByTestId("figure-close").click();
    expect(await kinds(page)).toEqual(["lead", "paragraph", "summary", "paragraph", "closer"]);
    await expect(page.getByTestId("undo-bar").getByTestId("undo-do")).toHaveText("되돌리기");
    await page.getByTestId("undo-do").click();
    expect(await kinds(page)).toEqual(["lead", "paragraph", "summary", "paragraph", "timeline", "closer"]);

    // 날짜를 글에 있는 날로 되돌리고 저장 → 서버 검사 빨강 0
    await blockAt(page, 4).getByTestId("edit-figure").click();
    await page.getByTestId("figure-form").getByTestId("figure-item-date").nth(1).fill("2026.12.3");
    await page.getByTestId("figure-form").getByTestId("insert-do").click();
    await page.getByTestId("save-article").click();
    await expect(page.getByText("저장되었습니다.")).toBeVisible();
    await expect
      .poll(async () => {
        const d = (await news(slug).get()).data()!;
        return JSON.stringify(d.checkedText?.body) === JSON.stringify(d.body);
      }, { timeout: 30_000 })
      .toBe(true);
    const d = (await news(slug).get()).data()!;
    expect(d.checkWarnings).toEqual([]);
    expect(d.checkBlocked).toBe(false);
    expect(d.body.ko[2]).toMatchObject({ chart: "summary", items: [{ unit: "위", highlight: true }, { unit: "회" }, { unit: "점수", value: 812 }] });
    expect(d.body.ko[4].events.map((e: Block) => e.date)).toEqual([{ y: 2026, m: 11, d: 26 }, { y: 2026, m: 12, d: 3 }, { y: 2026, m: 12, d: 17 }, { y: 2026, m: 12, d: 31 }]);
    await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
    await hideOverlays(page);
    await blockAt(page, 2).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/saved-editor-${vp.name}.png`, fullPage: true });
    await expectNoForbiddenWords(page);
    await expectNoConsoleErrors(errors);
  });

  test(`② 발행된 기사 지면 — 요약 카드 · 타임라인 (한국어 · 영어 · ${vp.name})`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261229-n13b${vp.name.slice(0, 2)}`;
    await seed(slug, "published");
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const l of ["ko", "en"] as const) {
      await page.goto(`/news/${slug}?lang=${l}`);
      await expect(page.locator("h1")).toBeVisible({ timeout: 30_000 });
      await closeConsentBand(page);
      await hideOverlays(page);
      const card = page.getByTestId("article-card");
      const sum = card.locator('[data-chart="summary"]');
      const tl = card.locator('[data-chart="timeline"]');
      await expect(sum.getByTestId("infographic-card")).toHaveCount(3);
      await expect(sum.locator('[data-highlight="true"]')).toHaveCount(1);
      await expect(tl.getByTestId("infographic-event-date")).toHaveText(
        l === "ko" ? ["2026년 11월 26일", "2026년 12월 3일", "2026년 12월 17일", "2026년 12월 31일"] : ["November 26, 2026", "December 3, 2026", "December 17, 2026", "December 31, 2026"],
      );
      await expect(tl.locator('[data-last="true"]')).toHaveCount(1);
      // 390 — 요약 카드는 2열 · 타임라인은 세로(사건이 위에서 아래로)
      const cardBoxes = await sum.getByTestId("infographic-card").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
      const evBoxes = await tl.getByTestId("infographic-event").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
      if (vp.width < 600) {
        expect(new Set(cardBoxes.map(Math.round)).size).toBe(2);
        for (let i = 1; i < evBoxes.length; i++) expect(evBoxes[i]).toBeGreaterThan(evBoxes[i - 1]);
      } else {
        expect(new Set(cardBoxes.map(Math.round)).size).toBe(1);
        expect(new Set(evBoxes.map(Math.round)).size).toBe(1);
      }
      // 한 화면 폭 안 · 그림 칸 넘침 없음
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width);
      const over = await card.getByTestId("article-infographic").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
      expect(over).toBe(0);
      if (l === "en") expect(await card.locator('[data-testid="article-infographic"]').allInnerTexts()).not.toEqual(expect.arrayContaining([expect.stringMatching(/[\uAC00-\uD7A3]/)]));
      await sum.screenshot({ path: `${SHOTS}/paper-summary-${l}-${vp.name}.png` });
      await tl.screenshot({ path: `${SHOTS}/paper-timeline-${l}-${vp.name}.png` });
    }
    await expectNoConsoleErrors(errors);
  });
}
