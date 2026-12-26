/**
 * NEWS-12(원장 D-172) — 뉴스데스크 편집기 ✕: AI 가 넣은 그림(꺾은선 · 번호 목록) · 요약 띠의 오른쪽 위 ✕ 로 뺀다. 1440 · 390.
 * 에뮬레이터 · AI 를 부르지 않는다(초안은 news 문서에 바로 심는다 — AI 가 만든 모양 그대로).
 *
 *   ① 초안 — AI 그림이 보임 → ✕ → 빠짐 · "지웠습니다 · 되돌리기" → [되돌리기] → 같은 자리 · 같은 내용 → ✕ 다시 → 저장 →
 *      다시 열면 지면 그림(남은 번호 목록)만 · 고치기 칸이 열린 그림의 ✕ 는 꺼짐(− 와 같은 잠김)
 *   ② 발행된 기사 — ✕ 가 세 언어 판에서 같은 자리를 빼고 [되돌리기]가 세 판을 처음과 같게
 *
 * [발행] · [다시 발행] · [경고 풀기] · [초안 만들기] · [다시 쓰기]는 누르지 않는다.
 * `bash scripts/e2e-emulator.sh e2e/emulator/news12-figure-close.spec.ts`
 */
import { mkdirSync } from "node:fs";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, expectNoForbiddenWords, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const SHOTS = "outputs/news-12-evidence";
mkdirSync(SHOTS, { recursive: true });

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

const news = (slug: string) => db().collection("news").doc(slug);
type Block = Record<string, unknown>;
type L = "ko" | "en" | "es";
const W = (l: L, ko: string, en: string, es: string) => ({ ko, en, es })[l];
const seq = (l: L): Block[] => [
  { type: "lead", text: W(l, "팬 812점의 무대가 이어졌습니다.", "The 812-point stage went on.", "Siguió el escenario de 812.") },
  { type: "paragraph", text: W(l, "가수 A는 640점에서 812점으로 올랐습니다.", "Singer A rose from 640 to 812.", "Cantante A subió de 640 a 812.") },
  {
    type: "infographic",
    chart: "line",
    title: W(l, "발표마다 흐름", "Trend by release", "Tendencia"),
    points: [W(l, "첫 발표", "1st", "1.ª"), W(l, "둘째 발표", "2nd", "2.ª")],
    series: [{ label: "Singer A", values: [640, 812], highlight: true }],
  },
  {
    type: "infographic",
    chart: "list",
    title: W(l, "이번 주 요점", "This week", "Esta semana"),
    items: [
      { label: W(l, "첫 요점", "First", "Primero"), text: W(l, "오래 머문 무대", "A lasting stage", "Un escenario duradero") },
      { label: W(l, "둘째 요점", "Second", "Segundo") },
      { label: W(l, "셋째 요점", "Third", "Tercero") },
    ],
  },
  { type: "hero", kicker: "CHART", title: W(l, "가수 A 첫째", "Singer A first", "Cantante A primero"), subtitle: W(l, "12월 넷째 주", "Dec week 4", "Semana 4") },
  { type: "closer", text: W(l, "무대는 이어집니다.", "The stage goes on.", "El escenario sigue.") },
];

async function seed(slug: string, status: "draft" | "published"): Promise<void> {
  const body = { ko: seq("ko"), en: seq("en"), es: seq("es") };
  const text = { title: { ko: "가수 A 812점", en: "Singer A 812", es: "Cantante A 812" }, subhead: { ko: "", en: "", es: "" }, body };
  await news(slug).set({
    slug,
    status,
    template: "result",
    origin: "cron_result",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-25 09:00 KST", stats: [{ label: "엔트리", value: "48" }] },
    draftSeed: { kind: "result", data: "근거 데이터: 1위 812 · 2위 640" },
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

const paper = (page: Page) => page.getByTestId("editor-paper");
const blockAt = (page: Page, i: number) => paper(page).getByTestId("edit-block").nth(i);
const kinds = async (page: Page) =>
  paper(page)
    .getByTestId("edit-block")
    .evaluateAll((els) => els.map((e) => e.querySelector("[data-chart]")?.getAttribute("data-chart") ?? e.getAttribute("data-block-type")));
const snapshot = async (page: Page) =>
  paper(page)
    .getByTestId("edit-block")
    .evaluateAll((els) =>
      els.map((e) => {
        const ta = e.querySelector("textarea");
        return `${e.getAttribute("data-block-type")}:${ta ? ta.value : (e.textContent ?? "").trim().slice(0, 60)}`;
      }),
    );
async function allLangs(page: Page): Promise<Record<L, string[]>> {
  const out = {} as Record<L, string[]>;
  for (const l of ["en", "es", "ko"] as L[]) {
    await page.getByTestId(`lang-tab-${l}`).click();
    out[l] = await snapshot(page);
  }
  return out;
}
async function closeConsentBand(page: Page): Promise<void> {
  const reject = page.getByRole("button", { name: /Reject non-essential/ });
  await reject.click({ timeout: 5000 }).catch(() => undefined);
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 초안 — AI 그림 ✕ → 빠짐 → [되돌리기] → 살아남 → 저장 → 지면 그림 (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261225-n12a${vp.name.slice(0, 2)}`;
    await seed(slug, "draft");
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    await closeConsentBand(page);

    // AI 그림이 보인다 · ✕ 는 그림 · 요약 띠에만 · 이름 = 닫기
    expect(await kinds(page)).toEqual(["lead", "paragraph", "line", "list", "hero", "closer"]);
    await expect(paper(page).getByTestId("figure-close")).toHaveCount(3);
    const close = blockAt(page, 2).getByTestId("figure-close");
    await expect(close).toHaveAttribute("aria-label", "닫기");
    await expect(close).toBeVisible();
    await blockAt(page, 2).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/close-visible-${vp.name}.png` });
    const before = await snapshot(page);

    // ✕ → 빠짐(묻지 않음) · 되돌리기 줄
    await close.click();
    expect(await kinds(page)).toEqual(["lead", "paragraph", "list", "hero", "closer"]);
    await expect(page.getByTestId("undo-bar").getByTestId("undo-do")).toHaveText("되돌리기");
    await page.screenshot({ path: `${SHOTS}/closed-${vp.name}.png`, fullPage: true });

    // [되돌리기] → 같은 자리 · 같은 내용
    await page.getByTestId("undo-do").click();
    expect(await snapshot(page)).toEqual(before);
    await expect(page.getByTestId("undo-bar")).toHaveCount(0);

    // 고치기 칸이 열린 그림의 ✕ 는 꺼진다(− 와 같은 잠김)
    await blockAt(page, 2).getByTestId("edit-figure").click();
    await expect(page.getByTestId("figure-form")).toBeVisible();
    await expect(blockAt(page, 2).getByTestId("figure-close")).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("figure-form")).toHaveCount(0);

    // 꺾은선 · 요약 띠를 ✕ → 저장 → 다시 열면 지면 그림은 번호 목록만
    await blockAt(page, 2).getByTestId("figure-close").click();
    await blockAt(page, 3).getByTestId("figure-close").click();
    expect(await kinds(page)).toEqual(["lead", "paragraph", "list", "closer"]);
    await page.getByTestId("save-article").click();
    await expect(page.getByText("저장되었습니다.")).toBeVisible();
    await expect
      .poll(async () => ((await news(slug).get()).data()?.body?.ko ?? []).map((b: Block) => (b.type === "infographic" ? b.chart : b.type)), { timeout: 20_000 })
      .toEqual(["lead", "paragraph", "list", "closer"]);
    await page.reload();
    await expect(page.getByTestId("draft-queue-row").first()).toBeVisible({ timeout: 30_000 });
    await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
    await expect(paper(page).getByTestId("article-infographic")).toHaveCount(1);
    await expect(paper(page).getByTestId("article-infographic")).toHaveAttribute("data-chart", "list");
    await paper(page).getByTestId("article-infographic").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/saved-paper-${vp.name}.png` });
    await expectNoForbiddenWords(page);
    await expectNoConsoleErrors(errors);
  });

  test(`② 발행된 기사 — ✕ 가 세 언어 판 같은 자리 · [되돌리기]로 세 판 처음과 같음 (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261225-n12b${vp.name.slice(0, 2)}`;
    await seed(slug, "published");
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    await closeConsentBand(page);
    const start = await allLangs(page);

    await page.getByTestId("lang-tab-en").click();
    await blockAt(page, 3).getByTestId("figure-close").click(); // 영어 판에서 번호 목록
    for (const l of ["en", "es", "ko"] as L[]) {
      await page.getByTestId(`lang-tab-${l}`).click();
      expect(await kinds(page), `${l} 판`).toEqual(["lead", "paragraph", "line", "hero", "closer"]);
    }
    await page.screenshot({ path: `${SHOTS}/three-langs-closed-${vp.name}.png`, fullPage: true });
    await page.getByTestId("undo-do").click();
    expect(await allLangs(page)).toEqual(start);
    await expectNoConsoleErrors(errors);
  });
}
