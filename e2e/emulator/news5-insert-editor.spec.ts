/**
 * NEWS-5 — 뉴스데스크 편집기에서 인포그래픽 · 요약 띠를 글 사이에 넣고 빼기 (지시서 §9 · §11 · 문구 §6). 1440 · 390.
 * 에뮬레이터 · 바깥 사이트를 부르지 않는다(가짜 AI 127.0.0.1:9313 — 노랑 검사 · [템플릿 다시 적용] · 번역).
 *
 *   ① 넣기 · 빼기 · 고치기 — 막대 넣기 → 그 자리 → − · 원 + 강조 · 3개째 꺼짐 + 안내 · AI 그림 고치기 · 요약 띠 넣기 · 2개째 꺼짐
 *      → 저장 → 세 언어 같은 자리 · 숫자 · 종류 · 강조 같음 → 서버 검사 통과 · [발행] 켜짐(누르지 않는다)
 *   ② 글에 없는 숫자를 그림에 넣으면 빨강 · [발행] 잠김
 *   ③ [템플릿 다시 적용] 뒤에도 대표가 넣은 그림 · 요약 띠가 같은 자리에 남는다
 *   ④ 발행된 기사 — 지금 규칙(글 고침은 바로 저장 · D-133 번호 메모) · 지면에서 띠 · 그림이 편집기와 같은 자리
 *
 * [발행] · [다시 발행] · [경고 풀기] · [초안 만들기]는 누르지 않는다. 발행 상태는 시험 서버에서 관리자 SDK 로 심는다.
 * `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news5-insert-editor.spec.ts` 로만 돈다.
 */
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { clickRepublish, collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, expectNoForbiddenWords, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
const SHOTS = "test-results-emulator/news5";
mkdirSync(SHOTS, { recursive: true });
let ai: Server;

test.skip(!AI_ON, "노랑 검사 · [템플릿 다시 적용]이 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

function reply(prompt: string, system: string): string {
  if (prompt.includes("교정 기자") || system.includes("교정 기자")) return JSON.stringify({ items: [] });
  if (/번역/.test(prompt) && /\((en|es)\)/.test(prompt)) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({ title: `T-${l}`, subhead: `S-${l}`, body: [{ type: "lead", text: `812 fans ${l}` }, { type: "paragraph", text: `640 ${l}` }, { type: "closer", text: `c-${l}` }] });
  }
  return JSON.stringify({ title: "다시 쓴 제목", subhead: "다시 쓴 부제", blocks: [{ type: "lead", text: "팬 812명이 다시 모였습니다." }, { type: "paragraph", text: "2위는 640점입니다." }, { type: "closer", text: "무대는 이어집니다." }] });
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
      res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [{ type: "text", text: reply(prompt, system) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }));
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
type Block = Record<string, unknown>;
type Body = { ko: Block[]; en: Block[]; es: Block[] };
const AI_FIG: Block = { type: "infographic", chart: "bar", title: "Crown Score", items: [{ label: "가수 A", value: 812, highlight: true }, { label: "가수 B", value: 640 }] };
const seq = (l: "ko" | "en" | "es"): Block[] => [
  { type: "lead", text: { ko: "팬 812명이 모였습니다.", en: "812 fans gathered.", es: "Se reunieron 812 fans." }[l] },
  { type: "paragraph", text: { ko: "1위는 812점, 2위는 640점입니다.", en: "First 812, second 640.", es: "Primero 812, segundo 640." }[l] },
  { ...AI_FIG, title: { ko: "점수", en: "Score", es: "Puntuación" }[l] },
  { type: "paragraph", text: { ko: "차이는 172점입니다.", en: "The gap is 172.", es: "La diferencia es 172." }[l] },
  { type: "closer", text: { ko: "무대는 이어집니다.", en: "The stage goes on.", es: "El escenario sigue." }[l] },
];
const BODY: Body = { ko: seq("ko"), en: seq("en"), es: seq("es") };

async function seed(slug: string, over: Record<string, unknown> = {}): Promise<void> {
  const text = {
    title: (over.title as object) ?? { ko: "가수 A 812점으로 1위", en: "Singer A tops with 812", es: "Cantante A lidera con 812" },
    subhead: (over.subhead as object) ?? { ko: "", en: "", es: "" },
    body: (over.body as Body) ?? BODY,
  };
  const lang = (l: "ko" | "en" | "es") => ({ title: (text.title as Record<string, string>)[l], subhead: (text.subhead as Record<string, string>)[l], body: text.body[l] });
  await news(slug).set({
    slug,
    status: "draft",
    template: "result",
    origin: "cron_result",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-14 09:00 KST", stats: [{ label: "엔트리", value: "48" }] },
    draftSeed: { kind: "result", data: "근거 데이터: 1위 812 · 2위 640" },
    checkWarnings: [],
    checkBlocked: false,
    proofItems: [],
    proofBlocked: false,
    proofStatus: "done",
    publishedAt: null,
    createdAt: Timestamp.fromMillis(Date.now()),
    ...over,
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
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
}

const types = async (page: Page) => page.getByTestId("editor-paper").getByTestId("edit-block").evaluateAll((els) => els.map((e) => e.getAttribute("data-block-type")));
const blockAt = (page: Page, i: number) => page.getByTestId("editor-paper").getByTestId("edit-block").nth(i);

async function openMenu(page: Page, i: number): Promise<void> {
  await blockAt(page, i).getByTestId("para-add").click();
  await expect(page.getByTestId("insert-menu")).toBeVisible();
}
async function fillFigure(page: Page, f: { chart?: "bar" | "pie"; title: string; desc?: string; items: [string, string, boolean][] }): Promise<void> {
  const form = page.getByTestId("figure-form");
  if (f.chart) await form.getByTestId(`figure-chart-${f.chart}`).click();
  await form.getByTestId("figure-title").fill(f.title);
  if (f.desc) await form.getByTestId("figure-desc").fill(f.desc);
  for (let i = 0; i < f.items.length; i++) {
    if (i >= 2) await form.getByTestId("figure-add-item").click();
    const row = form.getByTestId("figure-item").nth(i);
    await row.getByTestId("figure-item-label").fill(f.items[i][0]);
    await row.getByTestId("figure-item-value").fill(f.items[i][1]);
    if (f.items[i][2]) await row.getByTestId("figure-item-highlight").check();
  }
}
async function saveAndSettle(page: Page, slug: string): Promise<void> {
  await page.getByTestId("save-article").click();
  await expect(page.getByText("저장되었습니다.")).toBeVisible();
  // 서버(onNewsCheck)가 저장한 글을 검사할 때까지
  await expect
    .poll(async () => {
      const d = (await news(slug).get()).data()!;
      return JSON.stringify(d.checkedText?.body) === JSON.stringify(d.body);
    }, { timeout: 30_000 })
    .toBe(true);
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 넣기 · 빼기 · 고치기 · 상한 · 저장 뒤 세 언어 같은 자리 (${vp.name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261214-n5a${vp.name.slice(0, 3)}`;
    await seed(slug);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "paragraph", "closer"]);

    // ＋ → 고르기 셋(§6 1번)
    await openMenu(page, 1);
    await expect(page.getByTestId("insert-menu").locator("button")).toHaveText(["문단", "인포그래픽", "요약 띠", "닫기"]); // NEWS-8 — 오른쪽 끝 [닫기]
    await page.getByTestId("insert-infographic").click();
    await expect(page.getByTestId("insert-menu")).toHaveCount(0);
    const form = page.getByTestId("figure-form");
    await expect(form.getByTestId("figure-chart-bar")).toHaveText("막대");
    await expect(form.getByTestId("figure-chart-pie")).toHaveText("원");
    await expect(form.getByTestId("figure-add-item")).toHaveText("항목 더하기");
    await expect(form.getByTestId("insert-do")).toHaveText("넣기");
    await expect(form).toContainText("제목");
    await expect(form).toContainText("설명 한 줄");
    await expect(form.getByTestId("insert-do")).toBeDisabled();
    // 항목 1개로는 [넣기]가 꺼져 있다
    await form.getByTestId("figure-title").fill("1위와 2위");
    await form.getByTestId("figure-item").nth(0).getByTestId("figure-item-label").fill("가수 A");
    await form.getByTestId("figure-item").nth(0).getByTestId("figure-item-value").fill("812");
    await expect(form.getByTestId("insert-do")).toBeDisabled();
    await fillFigure(page, { title: "1위와 2위", desc: "12월 14일 발표", items: [["가수 A", "812", true], ["가수 B", "640", false]] });
    await expect(form.getByTestId("figure-preview").getByTestId("article-infographic")).toHaveAttribute("data-chart", "bar");
    await page.screenshot({ path: `${SHOTS}/figure-form-${vp.name}.png`, fullPage: true });
    await form.getByTestId("insert-do").click();
    // 그 조각(첫 문단) 바로 아래 — 세 언어 함께
    expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "infographic", "paragraph", "closer"]);
    await expect(blockAt(page, 2).getByTestId("article-infographic")).toContainText("1위와 2위");
    // 3개째는 꺼짐 + 안내 8번
    await openMenu(page, 4);
    await expect(page.getByTestId("insert-infographic")).toBeDisabled();
    await expect(page.getByTestId("insert-figure-limit")).toHaveText("인포그래픽은 기사 한 건에 2개까지입니다");
    await page.screenshot({ path: `${SHOTS}/limit-${vp.name}.png`, fullPage: true });
    await blockAt(page, 4).getByTestId("para-add").click(); // 다시 누르면 닫힌다
    await expect(page.getByTestId("insert-menu")).toHaveCount(0);
    // − 로 빠진다
    await blockAt(page, 2).getByTestId("para-remove").click();
    expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "paragraph", "closer"]);

    // 원 · 강조 항목 — 킥 문단 아래
    await openMenu(page, 3);
    await page.getByTestId("insert-infographic").click();
    await fillFigure(page, { chart: "pie", title: "나뉜 선택", items: [["가수 A", "812", true], ["가수 B", "640", false], ["그 밖", "172", false]] });
    await expect(page.getByTestId("figure-preview").getByTestId("infographic-slice")).toHaveCount(3);
    await page.getByTestId("insert-do").click();
    expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "paragraph", "infographic", "closer"]);
    await expect(blockAt(page, 4).getByTestId("article-infographic")).toHaveAttribute("data-chart", "pie");

    // AI 가 만든 그림을 열어 고침 — 같은 입력 칸 · 값이 채워져 있다
    await blockAt(page, 2).getByTestId("edit-figure").click();
    const edit = page.getByTestId("figure-form");
    await expect(edit.getByTestId("figure-title")).toHaveValue("점수");
    await expect(edit.getByTestId("figure-item").nth(0).getByTestId("figure-item-value")).toHaveValue("812");
    await expect(edit.getByTestId("figure-item").nth(0).getByTestId("figure-item-highlight")).toBeChecked();
    await edit.getByTestId("figure-title").fill("두 엔트리 점수");
    await edit.getByTestId("insert-do").click();
    await expect(page.getByTestId("figure-form")).toHaveCount(0);
    await expect(blockAt(page, 2).getByTestId("article-infographic")).toContainText("두 엔트리 점수");

    // 검토 지적 — 위쪽에서 Enter 로 조각 자리가 밀리면 열린 고치기 칸은 닫힌다(엉뚱한 그림을 덮지 않게)
    await blockAt(page, 2).getByTestId("edit-figure").click();
    await expect(page.getByTestId("figure-form")).toBeVisible();
    await blockAt(page, 0).getByTestId("edit-block-text").evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("figure-form")).toHaveCount(0);
    await blockAt(page, 1).getByTestId("para-remove").click();
    expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "paragraph", "infographic", "closer"]);

    // 요약 띠 — 리드 위가 아니라 고른 조각(리드) 바로 아래 · 2개째는 꺼짐
    await openMenu(page, 0);
    await page.getByTestId("insert-band").click();
    const band = page.getByTestId("band-form");
    await expect(band).toContainText("머리 글자");
    await band.getByTestId("band-kicker").fill("CHART");
    await band.getByTestId("band-title").fill("가수 A, 812점으로 1위");
    await band.getByTestId("band-subtitle").fill("12월 둘째 주 차트");
    await expect(band.getByTestId("band-preview").getByTestId("article-summary-band")).toContainText("가수 A, 812점으로 1위");
    await band.getByTestId("insert-do").click();
    expect(await types(page)).toEqual(["lead", "hero", "paragraph", "infographic", "paragraph", "infographic", "closer"]);
    await openMenu(page, 2);
    await expect(page.getByTestId("insert-band")).toBeDisabled();
    await expect(page.getByTestId("insert-paragraph")).toBeEnabled();
    await blockAt(page, 2).getByTestId("para-add").click();
    // − 로 빠지고 다시 넣을 수 있다
    await blockAt(page, 1).getByTestId("para-remove").click();
    expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "paragraph", "infographic", "closer"]);
    await openMenu(page, 0);
    await expect(page.getByTestId("insert-band")).toBeEnabled();
    await page.getByTestId("insert-band").click();
    await page.getByTestId("band-form").getByTestId("band-kicker").fill("CHART");
    await page.getByTestId("band-form").getByTestId("band-title").fill("가수 A, 812점으로 1위");
    await page.getByTestId("band-form").getByTestId("insert-do").click();
    await page.screenshot({ path: `${SHOTS}/inserted-${vp.name}.png`, fullPage: true });

    // 영어 판 — 같은 자리 · 같은 숫자(글자는 영어 판에서 고친다)
    await page.getByTestId("lang-tab-en").click();
    expect(await types(page)).toEqual(["lead", "hero", "paragraph", "infographic", "paragraph", "infographic", "closer"]);
    await blockAt(page, 5).getByTestId("edit-figure").click();
    await page.getByTestId("figure-form").getByTestId("figure-title").fill("Split of picks");
    await page.getByTestId("figure-form").getByTestId("figure-item").nth(2).getByTestId("figure-item-label").fill("Others");
    await page.getByTestId("figure-form").getByTestId("insert-do").click();
    await page.getByTestId("lang-tab-ko").click();

    await saveAndSettle(page, slug);
    const d = (await news(slug).get()).data()!;
    const b = d.body as Body;
    for (const l of ["ko", "en", "es"] as const) {
      expect(b[l].map((x) => x.type), l).toEqual(["lead", "hero", "paragraph", "infographic", "paragraph", "infographic", "closer"]);
      expect(b[l][5]).toMatchObject({ chart: "pie", items: [{ value: 812, highlight: true }, { value: 640 }, { value: 172 }] });
      expect(b[l][3]).toMatchObject({ chart: "bar", items: [{ value: 812, highlight: true }, { value: 640 }] });
    }
    expect(b.en[5]).toMatchObject({ title: "Split of picks", items: [{ label: "가수 A" }, { label: "가수 B" }, { label: "Others" }] });
    expect(b.ko[5]).toMatchObject({ title: "나뉜 선택", items: [{ label: "가수 A" }, { label: "가수 B" }, { label: "그 밖" }] });
    expect(b.ko[1]).toEqual({ type: "hero", kicker: "CHART", title: "가수 A, 812점으로 1위", subtitle: "" });
    // 세 언어 판 숫자 · 이름 맞대기(lang_mismatch)도 지난다 — 그림 글자는 각 판 글자 그대로
    expect(d.checkWarnings).toEqual([]);
    expect(d.checkBlocked).toBe(false);
    // [발행] 켜짐 — 누르지 않는다
    await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
    expect((await news(slug).get()).get("status")).toBe("draft");
    await page.screenshot({ path: `${SHOTS}/saved-${vp.name}.png`, fullPage: true });
    await expectNoForbiddenWords(page);
    await expectNoConsoleErrors(errors);
  });

  test(`④ 발행된 기사 — 넣은 띠 · 그림이 지면에서 편집기와 같은 자리 (${vp.name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261214-n5d${vp.name.slice(0, 3)}`;
    await seed(slug, { status: "published", publishedAt: Timestamp.fromMillis(Date.now() - 3_600_000) });
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    await openMenu(page, 0);
    await page.getByTestId("insert-band").click();
    await page.getByTestId("band-form").getByTestId("band-kicker").fill("CHART");
    await page.getByTestId("band-form").getByTestId("band-title").fill("가수 A, 812점으로 1위");
    await page.getByTestId("band-form").getByTestId("band-subtitle").fill("12월 둘째 주");
    await page.getByTestId("band-form").getByTestId("insert-do").click();
    const editorOrder = await types(page);
    await saveAndSettle(page, slug);
    // NEWS-7 ③(D-133 덧붙임) — 발행된 기사의 고침은 고친 판에 저장되고 지면은 옛 판 그대로다 → [다시 발행](에뮬레이터에서만) 뒤 지면에.
    expect(((await news(slug).get()).data()!.body as Body).ko.map((x) => x.type)).not.toContain("hero");
    const rev = db().collection("news_revisions").doc(slug);
    await expect.poll(async () => ((await rev.get()).get("body") as Body | undefined)?.ko.map((x) => x.type), { timeout: 30_000 }).toEqual(editorOrder);
    await expect(page.getByTestId("republish-article")).toBeEnabled({ timeout: 45_000 });
    await clickRepublish(page);
    await expect.poll(async () => ((await news(slug).get()).data()!.body as Body).ko.map((x) => x.type), { timeout: 20_000 }).toEqual(editorOrder);

    const reader = await page.context().newPage();
    await reader.setViewportSize({ width: vp.width, height: vp.height });
    await reader.goto(`/news/${slug}?lang=ko`);
    const card = reader.getByTestId("article-card");
    await expect(card.getByTestId("article-summary-band")).toContainText("가수 A, 812점으로 1위");
    // 지면의 차례(위 → 아래) = 편집기 차례: 리드 → 띠 → 첫 문단 → 그림 → 둘째 문단 → 클로저
    const y = async (l: ReturnType<typeof card.locator>) => (await l.first().boundingBox())!.y;
    const ys = [
      await y(card.getByText("팬 812명이 모였습니다.")),
      await y(card.getByTestId("article-summary-band")),
      await y(card.getByText("1위는 812점, 2위는 640점입니다.")),
      await y(card.getByTestId("article-infographic")),
      await y(card.getByText("차이는 172점입니다.")),
      await y(card.getByText("무대는 이어집니다.")),
    ];
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    expect(editorOrder).toEqual(["lead", "hero", "paragraph", "infographic", "paragraph", "closer"]);
    await reader.screenshot({ path: `${SHOTS}/article-${vp.name}.png`, fullPage: true });
    await reader.close();
    await expectNoConsoleErrors(errors);
  });
}

test("② 글에 없는 숫자를 그림에 넣으면 빨강 · [발행] 잠김", async ({ page }) => {
  test.setTimeout(240_000);
  const slug = "20261214-n5bred";
  await seed(slug);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDesk(page, slug);
  await openMenu(page, 1);
  await page.getByTestId("insert-infographic").click();
  await fillFigure(page, { title: "없는 숫자", items: [["가수 A", "812", false], ["가수 C", "999", false]] });
  await page.getByTestId("insert-do").click();
  await saveAndSettle(page, slug);
  const d = (await news(slug).get()).data()!;
  expect(d.checkBlocked).toBe(true);
  expect(d.checkWarnings).toContainEqual({ rule: "wrong_number", lang: "ko", field: "body.2", match: "999" });
  await expect(page.getByTestId("editor-warnings")).toContainText("999");
  await expect(page.getByTestId("publish-article")).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/red-1440.png`, fullPage: true });
});

test("③ [템플릿 다시 적용] 뒤에도 대표가 넣은 그림 · 요약 띠가 같은 자리에 남는다", async ({ page }) => {
  test.setTimeout(240_000);
  const slug = "20261214-n5crea";
  const band = { type: "hero", kicker: "CHART", title: "가수 A, 812점으로 1위", subtitle: "" };
  const body: Body = { ko: [band, ...seq("ko")], en: [{ ...band, title: "Singer A tops with 812" }, ...seq("en")], es: [band, ...seq("es")] };
  await seed(slug, { body, templateApplyCount: 0 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDesk(page, slug);
  expect(await types(page)).toEqual(["hero", "lead", "paragraph", "infographic", "paragraph", "closer"]);
  await page.getByTestId("reapply-template").click();
  await expect(page.getByTestId("reapply-template")).toHaveText("템플릿 다시 적용 1/3", { timeout: 60_000 });
  await expect(page.getByTestId("edit-title")).toHaveValue("다시 쓴 제목");
  // 새 글(리드 · 문단 · 클로저) 사이에 옛 띠 · 그림이 같은 글 조각 뒤 자리로
  expect(await types(page)).toEqual(["hero", "lead", "paragraph", "infographic", "closer"]);
  const b = (await news(slug).get()).data()!.body as Body;
  expect(b.ko.map((x) => x.type)).toEqual(["hero", "lead", "paragraph", "infographic", "closer"]);
  expect(b.en[0]).toMatchObject({ type: "hero", title: "Singer A tops with 812" });
  expect(b.en[3]).toMatchObject({ type: "infographic", title: "Score" });
  await page.screenshot({ path: `${SHOTS}/reapply-1440.png`, fullPage: true });
});
