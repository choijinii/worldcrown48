/**
 * NEWS-7 ③ — 발행된 기사의 글 · 그림 고친 판(원장 D-133 남은 몫 · 대표 2026-12-14). 1440 · 390.
 * 에뮬레이터 · 바깥 사이트를 부르지 않는다(가짜 AI 127.0.0.1:9313 — 그림 글자 번역 · 노랑 검사).
 *
 *   ① 발행된 기사에서 제목을 고치고 그림을 넣어 [저장] → 고친 판(news_revisions)에만 적힘 · 지면(기사 문서 · 기사 페이지)은 옛 판 그대로
 *   ② 고친 글에 빨강 → 편집기 경고 · [다시 발행] 꺼짐 · 이유 줄 · [경고 풀기]는 고친 판의 경고만 푼다(지면 기사 칸 그대로)
 *   ③ 고쳐서 빨강 0 → [다시 발행] 켜짐 → 누르면(에뮬레이터에서만) 한국어가 바뀌었으니 번역(NEWS-10 · D-168) → 지면에 새 제목 · 그림(영어 · 스페인어 옮긴 글자) · "고친 시각" · 고친 판 지워짐
 *   ④ 지면과 같은 글로 되돌려 저장하면 고친 판의 글이 지워지고 [다시 발행]이 꺼진다
 *
 * 실서비스의 [발행] · [다시 발행] · [경고 풀기] · [초안 만들기]는 누르지 않는다(이 시험은 에뮬레이터만).
 * `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news7-revision-text.spec.ts` 로만 돈다.
 */
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { clickRepublish, collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, fakeArticleTranslation, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
const SHOTS = "test-results-emulator/news7-revision";
mkdirSync(SHOTS, { recursive: true });
let ai: Server;

test.skip(!AI_ON, "그림 글자 번역 · 노랑 검사가 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

function reply(prompt: string, system: string): string {
  if (prompt.includes("교정 기자") || system.includes("교정 기자")) return JSON.stringify({ items: [] });
  const t = fakeArticleTranslation(prompt);
  if (t) return t;
  if (prompt.includes("그림(차트 · 목록)과 요약 띠")) {
    const lines = prompt.trim().split("\n");
    const srcs = JSON.parse(lines[lines.length - 1]) as string[];
    return JSON.stringify(srcs.map((s) => `${prompt.includes("English") ? "EN" : "ES"}:${s}`));
  }
  return JSON.stringify({ items: [] });
}

test.beforeAll(async () => {
  if (!AI_ON) return;
  ai = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const j = JSON.parse(body || "{}") as { messages?: { content: string }[]; system?: string };
      const prompt = j.messages?.map((m) => m.content).join("\n") ?? "";
      const system = typeof j.system === "string" ? j.system : "";
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "claude-haiku-4-5", content: [{ type: "text", text: reply(prompt, system) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }));
    });
  });
  await new Promise<void>((r) => ai.listen(AI_PORT, "127.0.0.1", r));
});
test.afterAll(async () => {
  if (ai) await new Promise<void>((r) => ai.close(() => r()));
});
test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

const news = (slug: string) => db().collection("news").doc(slug);
const revision = (slug: string) => db().collection("news_revisions").doc(slug);
type Block = Record<string, unknown>;
type Body = { ko: Block[]; en: Block[]; es: Block[] };
type Lang = "ko" | "en" | "es";
const seq = (l: Lang): Block[] => [
  { type: "lead", text: { ko: "팬 812명이 모였습니다.", en: "812 fans gathered.", es: "Se reunieron 812 fans." }[l] },
  { type: "paragraph", text: { ko: "1위는 812점, 2위는 640점입니다.", en: "First 812, second 640.", es: "Primero 812, segundo 640." }[l] },
  // NEWS-13(쪽지 D-182) — ＋ 로는 그림을 넣지 못한다: AI 가 만든 그림이 든 기사로 시작해 그림을 눌러 고친다.
  { type: "infographic", chart: "bar", title: { ko: "AI 막대", en: "AI bar", es: "Barra IA" }[l], items: [{ label: "엔트리 A", value: 812 }, { label: "엔트리 B", value: 640 }] },
  { type: "closer", text: { ko: "무대는 이어집니다.", en: "The stage goes on.", es: "El escenario sigue." }[l] },
];
const BODY: Body = { ko: seq("ko"), en: seq("en"), es: seq("es") };
const OLD_TITLE = { ko: "엔트리 A 812점으로 1위", en: "Entry A tops with 812", es: "Entrada A lidera con 812" };

/** 발행된 기사 — 검사가 끝난 상태(빨강 0 · 노랑 0)로 심는다. */
async function seedPublished(slug: string): Promise<void> {
  const text = { title: OLD_TITLE, subhead: { ko: "", en: "", es: "" }, body: BODY };
  const lang = (l: Lang) => ({ title: text.title[l], subhead: "", body: BODY[l] });
  await news(slug).set({
    slug,
    status: "published",
    template: "result",
    origin: "cron_result",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-14 09:00 KST", stats: [{ label: "엔트리", value: "48" }] },
    checkWarnings: [],
    checkBlocked: false,
    proofItems: [],
    proofBlocked: false,
    proofStatus: "done",
    publishedAt: Timestamp.fromMillis(Date.now() - 3_600_000),
    createdAt: Timestamp.fromMillis(Date.now() - 7_200_000),
    ...text,
    checkedText: text,
    proofCheckedText: { ko: lang("ko"), en: lang("en"), es: lang("es") },
  });
}

async function openDesk(page: Page, slug: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("draft-queue-row").first()).toBeVisible({ timeout: 30_000 });
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug} · published`)).toBeVisible();
}
const blockAt = (page: Page, i: number) => page.getByTestId("editor-paper").getByTestId("edit-block").nth(i);
async function fillBar(form: Locator): Promise<void> {
  await form.getByTestId("figure-chart-bar").click();
  await form.getByTestId("figure-title").fill("상위 2개 엔트리 점수");
  const rows: [string, string][] = [["엔트리 A", "812"], ["엔트리 B", "640"]];
  for (let i = 0; i < rows.length; i++) {
    if (i >= (await form.getByTestId("figure-item").count())) await form.getByTestId("figure-add-item").click();
    await form.getByTestId("figure-item").nth(i).getByTestId("figure-item-label").fill(rows[i][0]);
    await form.getByTestId("figure-item").nth(i).getByTestId("figure-item-value").fill(rows[i][1]);
  }
  await form.getByTestId("figure-item").nth(0).getByTestId("figure-item-highlight").check();
}
async function save(page: Page): Promise<void> {
  await expect(page.getByText("저장되었습니다.")).toHaveCount(0, { timeout: 15_000 });
  await page.getByTestId("save-article").click();
  await expect(page.getByText("저장되었습니다.")).toBeVisible();
}
/** 고친 판의 검사가 지금 글에 대해 끝났는가. */
async function revisionChecked(slug: string, until?: (r: FirebaseFirestore.DocumentData) => boolean): Promise<FirebaseFirestore.DocumentData> {
  let last: FirebaseFirestore.DocumentData = {};
  await expect
    .poll(async () => {
      const s = await revision(slug).get();
      if (!s.exists) return false;
      last = s.data()!;
      const text = { title: last.title, subhead: last.subhead, body: last.body };
      return JSON.stringify(last.checkedText) === JSON.stringify(text) && (!until || until(last));
    }, { timeout: 45_000 })
    .toBe(true);
  return last;
}
async function hideOverlays(page: Page): Promise<void> {
  await page.addStyleTag({ content: '[aria-label="Cookie consent"], .cb-reserve, header.wc-nav { display: none !important; }' });
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① ~ ③ 발행된 기사 고침 → 고친 판 · 지면 그대로 · 빨강이면 잠김 · [다시 발행] 뒤 지면에 (${vp.name})`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261214-n7r${vp.name.slice(0, 3)}`;
    await seedPublished(slug);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    await hideOverlays(page);
    await expect(page.getByTestId("republish-article")).toBeDisabled(); // 고친 판 없음

    // ② 빨강이 생기는 고침 — 고친 판에만 · [다시 발행] 꺼짐 · 이유 줄
    await page.getByTestId("edit-title").fill("엔트리 A 전쟁 같은 1위");
    await save(page);
    let rev = await revisionChecked(slug, (r) => r.checkBlocked === true);
    expect(rev.title.ko).toBe("엔트리 A 전쟁 같은 1위");
    expect((await news(slug).get()).get("title")).toEqual(OLD_TITLE); // 지면 그대로
    await expect(page.getByTestId("editor-warnings")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("republish-article")).toBeDisabled();
    await expect(page.getByTestId("republish-blocked")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/red-blocked-${vp.name}.png`, fullPage: true });

    // [경고 풀기](에뮬레이터) — 고친 판의 경고만 풀린다 · 지면 기사 검사 칸은 그대로
    await page.getByTestId("clear-warnings").click();
    await expect.poll(async () => (await revision(slug).get()).get("checkBlocked"), { timeout: 20_000 }).toBe(false);
    const art = (await news(slug).get()).data()!;
    expect(art.clearedWarnings ?? []).toEqual([]);
    expect(art.checkBlocked).toBe(false);
    expect(((await revision(slug).get()).get("clearedWarnings") as unknown[]).length).toBeGreaterThan(0);

    // ③ 빨강 없는 글로 고치고 그림을 눌러 고쳐 저장 → 검사 통과(NEWS-10 — 저장 때 번역은 없다 · [다시 발행] 때 한 번)
    await page.getByTestId("edit-title").fill("엔트리 A 812점으로 다시 1위");
    await blockAt(page, 2).getByTestId("edit-figure").click();
    await fillBar(page.getByTestId("figure-form"));
    await page.getByTestId("figure-form").getByTestId("insert-do").click();
    await save(page);
    rev = await revisionChecked(slug, (r) => (r.body as Body).ko.some((b) => b.title === "상위 2개 엔트리 점수"));
    expect(rev.checkBlocked).toBe(false);
    expect(rev.proofBlocked).toBe(false);
    // 지면 — 기사 문서도 기사 페이지도 옛 판
    const live = (await news(slug).get()).data()!;
    expect(live.title).toEqual(OLD_TITLE);
    expect((live.body as Body).ko.map((b) => b.type)).toEqual(["lead", "paragraph", "infographic", "closer"]);
    expect((live.body as Body).ko[2]).toMatchObject({ title: "AI 막대" });
    const reader = await page.context().newPage();
    await reader.goto(`/news/${slug}?lang=ko`);
    await expect(reader.locator("h1")).toHaveText(OLD_TITLE.ko, { timeout: 30_000 });
    await expect(reader.getByTestId("article-infographic")).toHaveText(/AI 막대/);
    await expect(reader.getByTestId("revised-at")).toHaveCount(0);
    await reader.close();

    // 편집기는 고친 판을 보인다 · [다시 발행] 켜짐
    await expect(page.getByTestId("edit-title")).toHaveValue("엔트리 A 812점으로 다시 1위");
    await expect(page.getByTestId("republish-article")).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByTestId("republish-blocked")).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/revision-ready-${vp.name}.png`, fullPage: true });

    // [다시 발행](에뮬레이터에서만) → 지면에 새 판 · 고친 시각 · 고친 판 지워짐
    await clickRepublish(page);
    await expect.poll(async () => ((await news(slug).get()).get("title") as typeof OLD_TITLE).ko, { timeout: 20_000 }).toBe("엔트리 A 812점으로 다시 1위");
    await expect.poll(async () => (await revision(slug).get()).exists, { timeout: 20_000 }).toBe(false);
    const after = (await news(slug).get()).data()!;
    expect(after.status).toBe("published");
    expect(after.revisedAt).toBeTruthy();
    expect((after.body as Body).en[2]).toMatchObject({ title: "EN:상위 2개 엔트리 점수" });
    expect((after.body as Body).es[2]).toMatchObject({ chart: "bar", title: "ES:상위 2개 엔트리 점수", items: [{ label: "ES:엔트리 A", value: 812, highlight: true }, { label: "ES:엔트리 B", value: 640 }] });
    expect(after.translatedKo).toMatchObject({ title: "엔트리 A 812점으로 다시 1위" });
    // 옮긴 뒤 저장 트리거가 글을 다시 옮기거나 검사 칸을 바꾸지 않는다
    await new Promise((r) => setTimeout(r, 3_000));
    const settled = (await news(slug).get()).data()!;
    expect(settled.body).toEqual(after.body);
    expect(settled.checkBlocked).toBe(false);
    await expect(page.getByTestId("republish-article")).toBeDisabled();
    for (const l of ["ko", "en"] as const) {
      await page.goto(`/news/${slug}?lang=${l}`);
      await expect(page.locator("h1")).toHaveText(l === "ko" ? "엔트리 A 812점으로 다시 1위" : "EN:엔트리 A 812점으로 다시 1위", { timeout: 30_000 });
      await expect(page.getByTestId("article-infographic")).toContainText(l === "ko" ? "상위 2개 엔트리 점수" : "EN:상위 2개 엔트리 점수");
      await expect(page.getByTestId("revised-at")).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/republished-${l}-${vp.name}.png`, fullPage: true });
    }
    await expectNoConsoleErrors(errors);
  });
}

test("④ 지면과 같은 글로 되돌려 저장하면 고친 판의 글이 지워지고 [다시 발행]이 꺼진다", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261214-n7rbak";
  await seedPublished(slug);
  await openDesk(page, slug);
  await hideOverlays(page);
  await page.getByTestId("edit-title").fill("엔트리 A 812점으로 다시 1위");
  await save(page);
  await revisionChecked(slug);
  await expect(page.getByTestId("republish-article")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("edit-title").fill(OLD_TITLE.ko);
  await save(page);
  await expect.poll(async () => (await revision(slug).get()).exists, { timeout: 20_000 }).toBe(false);
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  expect((await news(slug).get()).get("title")).toEqual(OLD_TITLE);
  await expectNoConsoleErrors(errors);
});
