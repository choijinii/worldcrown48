/**
 * NEWS-7 ② — 그림 · 요약 띠 글자 자동 번역(대표 승인 2026-12-14). 1440 · 390.
 * 에뮬레이터 · 바깥 사이트를 부르지 않는다(가짜 AI 127.0.0.1:9313 — 그림 글자 번역 · 노랑 검사).
 *
 *   ① 한국어 판에서 막대 그림 · 요약 띠를 넣고 저장 → 서버가 영어 · 스페인어 판 글자만 옮긴다 ·
 *      숫자 · 종류 · 강조는 그대로 · 편집기 EN 탭에 옮긴 글자 · 서버 검사 통과
 *   ② EN 탭에서 직접 고친 글자는 그 뒤 한국어 칸을 고쳐 저장해도 그대로 · 서버가 옮긴 ES 글자는 다시 옮긴다
 *   ③ 일곱 모양 모두(가로 칸 이름 · 선 이름 · 목록 글 포함) — 저장 길(관리자 SDK 로 같은 저장)
 *   ④ 번역 실패 — 영어 판은 한국어 글자 그대로 · 스페인어는 옮김 · 화면 오류 없음
 *
 * [발행] · [다시 발행] · [경고 풀기] · [초안 만들기]는 누르지 않는다.
 * `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news7-figure-translate.spec.ts` 로만 돈다.
 */
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
const SHOTS = "test-results-emulator/news7";
mkdirSync(SHOTS, { recursive: true });
let ai: Server;
let figureCalls = 0;

test.skip(!AI_ON, "그림 글자 번역 · 노랑 검사가 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

/** 그림 글자 번역 프롬프트 = 끝 줄의 JSON 배열 → "EN:글자" · "ES:글자". 글자에 "실패"가 있으면 영어만 엉뚱한 답. */
function reply(prompt: string, system: string): string {
  if (prompt.includes("교정 기자") || system.includes("교정 기자")) return JSON.stringify({ items: [] });
  if (prompt.includes("그림(차트 · 목록)과 요약 띠")) {
    figureCalls++;
    const lines = prompt.trim().split("\n");
    const srcs = JSON.parse(lines[lines.length - 1]) as string[];
    const en = prompt.includes("English");
    if (en && srcs.some((s) => s.includes("실패"))) return "죄송합니다, 옮길 수 없습니다.";
    return JSON.stringify(srcs.map((s) => `${en ? "EN" : "ES"}:${s}`));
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
type Block = Record<string, unknown>;
type Body = { ko: Block[]; en: Block[]; es: Block[] };
type Lang = "ko" | "en" | "es";
const seq = (l: Lang): Block[] => [
  { type: "lead", text: { ko: "팬 812명이 모였습니다.", en: "812 fans gathered.", es: "Se reunieron 812 fans." }[l] },
  { type: "paragraph", text: { ko: "1위는 812점, 2위는 640점입니다.", en: "First 812, second 640.", es: "Primero 812, segundo 640." }[l] },
  { type: "closer", text: { ko: "무대는 이어집니다.", en: "The stage goes on.", es: "El escenario sigue." }[l] },
];
const BODY: Body = { ko: seq("ko"), en: seq("en"), es: seq("es") };

async function seed(slug: string, body: Body = BODY): Promise<void> {
  const text = { title: { ko: "엔트리 A 812점으로 1위", en: "Entry A tops with 812", es: "Entrada A lidera con 812" }, subhead: { ko: "", en: "", es: "" }, body };
  const lang = (l: Lang) => ({ title: text.title[l], subhead: "", body: body[l] });
  await news(slug).set({
    slug,
    status: "draft",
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
    publishedAt: null,
    createdAt: Timestamp.fromMillis(Date.now()),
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
const blockAt = (page: Page, i: number) => page.getByTestId("editor-paper").getByTestId("edit-block").nth(i);
async function openInsert(page: Page, i: number, kind: "infographic" | "band"): Promise<void> {
  await blockAt(page, i).getByTestId("para-add").click();
  await expect(page.getByTestId("insert-menu")).toBeVisible();
  await page.getByTestId(`insert-${kind}`).click();
}
async function fillBar(form: Locator, title: string, desc: string, rows: [string, string, boolean][]): Promise<void> {
  await form.getByTestId("figure-chart-bar").click();
  await form.getByTestId("figure-title").fill(title);
  await form.getByTestId("figure-desc").fill(desc);
  for (let i = 0; i < rows.length; i++) {
    if (i >= (await form.getByTestId("figure-item").count())) await form.getByTestId("figure-add-item").click();
    const row = form.getByTestId("figure-item").nth(i);
    await row.getByTestId("figure-item-label").fill(rows[i][0]);
    await row.getByTestId("figure-item-value").fill(rows[i][1]);
    if (rows[i][2]) await row.getByTestId("figure-item-highlight").check();
  }
}
/** 저장 → 서버 번역 · 검사가 끝날 때까지(검사한 글 = 본문). */
async function saveAndSettle(page: Page, slug: string, until?: (d: FirebaseFirestore.DocumentData) => boolean): Promise<FirebaseFirestore.DocumentData> {
  // 앞 저장의 알림이 사라진 뒤 누른다 — 남은 알림을 이번 저장으로 읽지 않게
  await expect(page.getByText("저장되었습니다.")).toHaveCount(0, { timeout: 15_000 });
  await page.getByTestId("save-article").click();
  await expect(page.getByText("저장되었습니다.")).toBeVisible();
  let last: FirebaseFirestore.DocumentData = {};
  await expect
    .poll(async () => {
      last = (await news(slug).get()).data()!;
      return JSON.stringify(last.checkedText?.body) === JSON.stringify(last.body) && (!until || until(last));
    }, { timeout: 45_000 })
    .toBe(true);
  return last;
}
async function hideOverlays(page: Page): Promise<void> {
  await page.addStyleTag({ content: '[aria-label="Cookie consent"], .cb-reserve, header.wc-nav { display: none !important; }' });
}
const ROWS: [string, string, boolean][] = [
  ["엔트리 A", "812", true],
  ["엔트리 B", "640", false],
];

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① · ② 넣고 저장하면 영어 · 스페인어 글자만 옮긴다 · EN 탭에서 고친 글자는 그대로 (${vp.name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261214-n7a${vp.name.slice(0, 3)}`;
    await seed(slug);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    await hideOverlays(page);

    // 첫 문단 아래 막대 그림 · 리드 아래 요약 띠
    await openInsert(page, 1, "infographic");
    await fillBar(page.getByTestId("figure-form"), "구독자 순위", "12월 둘째 주", ROWS);
    await page.getByTestId("figure-form").getByTestId("insert-do").click();
    await openInsert(page, 0, "band");
    const band = page.getByTestId("band-form");
    await band.getByTestId("band-kicker").fill("요약");
    await band.getByTestId("band-title").fill("엔트리 A 1위");
    await band.getByTestId("band-subtitle").fill("812점으로 1위");
    await band.getByTestId("insert-do").click();

    const calls0 = figureCalls;
    const d = await saveAndSettle(page, slug, (x) => (x.body as Body).en.some((b) => b.title === "EN:구독자 순위"));
    const b = d.body as Body;
    expect(b.ko.map((x) => x.type)).toEqual(["lead", "hero", "paragraph", "infographic", "closer"]);
    for (const l of ["en", "es"] as const) {
      const P = l === "en" ? "EN" : "ES";
      expect(b[l].map((x) => x.type), l).toEqual(["lead", "hero", "paragraph", "infographic", "closer"]);
      expect(b[l][3]).toEqual({
        type: "infographic",
        chart: "bar",
        title: `${P}:구독자 순위`,
        desc: `${P}:12월 둘째 주`,
        items: [
          { label: `${P}:엔트리 A`, value: 812, highlight: true },
          { label: `${P}:엔트리 B`, value: 640 },
        ],
      });
      expect(b[l][1]).toMatchObject({ type: "hero", kicker: `${P}:요약`, title: `${P}:엔트리 A 1위`, subtitle: `${P}:812점으로 1위` });
      // 그 판의 글 조각은 그대로
      expect(b[l][0]).toEqual(BODY[l][0]);
    }
    expect(b.ko[3]).toMatchObject({ title: "구독자 순위", items: [{ label: "엔트리 A", value: 812, highlight: true }, { label: "엔트리 B", value: 640 }] });
    expect(figureCalls - calls0).toBe(2); // 언어마다 한 번
    expect(d.checkBlocked).toBe(false);
    expect(d.status).toBe("draft");

    // 편집기 EN 탭 — 옮긴 글자가 보인다
    await page.getByTestId("lang-tab-en").click();
    await expect(blockAt(page, 3).getByTestId("article-infographic")).toContainText("EN:구독자 순위");
    await page.screenshot({ path: `${SHOTS}/en-translated-${vp.name}.png`, fullPage: true });

    // ② EN 탭에서 그림 제목을 직접 고쳐 저장 → 그대로
    await blockAt(page, 3).getByTestId("edit-figure").click();
    await page.getByTestId("figure-form").getByTestId("figure-title").fill("Subscriber ranking (desk)");
    await page.getByTestId("figure-form").getByTestId("insert-do").click();
    let d2 = await saveAndSettle(page, slug, (x) => (x.body as Body).en[3].title === "Subscriber ranking (desk)");
    expect((d2.body as Body).en[3].title).toBe("Subscriber ranking (desk)");

    // 한국어 제목을 고쳐 저장 → EN(사람이 고친 글자)은 그대로 · ES(서버가 옮긴 글자)는 다시 옮긴다
    await page.getByTestId("lang-tab-ko").click();
    await blockAt(page, 3).getByTestId("edit-figure").click();
    await page.getByTestId("figure-form").getByTestId("figure-title").fill("누적 구독자 순위");
    await page.getByTestId("figure-form").getByTestId("insert-do").click();
    d2 = await saveAndSettle(page, slug, (x) => (x.body as Body).es[3].title === "ES:누적 구독자 순위");
    const b2 = d2.body as Body;
    expect(b2.en[3].title).toBe("Subscriber ranking (desk)");
    expect(b2.es[3].title).toBe("ES:누적 구독자 순위");
    expect(b2.en[3].items).toEqual([{ label: "EN:엔트리 A", value: 812, highlight: true }, { label: "EN:엔트리 B", value: 640 }]);
    await page.getByTestId("lang-tab-es").click();
    await expect(blockAt(page, 3).getByTestId("article-infographic")).toContainText("ES:누적 구독자 순위");
    await page.screenshot({ path: `${SHOTS}/es-retranslated-${vp.name}.png`, fullPage: true });
    await expectNoConsoleErrors(errors);
  });
}

test("③ 일곱 모양 모두 — 가로 칸 이름 · 선 이름 · 목록 글 포함", async () => {
  test.setTimeout(120_000);
  const slug = "20261214-n7all";
  await seed(slug);
  const v = (chart: string): Block => ({ type: "infographic", chart, title: `${chart} 제목`, items: [{ label: "가나", value: 3, highlight: true }, { label: "다라", value: 1 }] });
  const line: Block = { type: "infographic", chart: "line", title: "흐름", note: "아래 설명", points: ["1주", "2주"], series: [{ label: "선택율", values: [1, 2], highlight: true }] };
  const list: Block = { type: "infographic", chart: "list", title: "정리", items: [{ label: "첫째 줄", text: "덧붙이는 글" }, { label: "둘째 줄" }] };
  const figs = [...["bar", "pie", "ribbon", "column", "donut"].map(v), line, list];
  // 한 기사 2개 상한 — 두 개씩 차례로 같은 저장 길(관리자 SDK = 브라우저 저장과 같은 문서 쓰기)로 넣는다
  for (let i = 0; i < figs.length; i += 2) {
    const pair = figs.slice(i, i + 2);
    const body = (l: Lang): Block[] => [BODY[l][0], ...pair, BODY[l][1], BODY[l][2]];
    // 그림은 세 판 모두 한국어 글자(편집기에서 넣은 그대로) · 글 조각은 그 판 글
    await news(slug).update({ body: { ko: body("ko"), en: body("en"), es: body("es") } });
    for (const P of ["EN", "ES"]) {
      const want = `"${P}:${pair[pair.length - 1].title as string}"`;
      await expect.poll(async () => JSON.stringify((await news(slug).get()).data()!.body), { timeout: 45_000 }).toContain(want);
    }
    const b = (await news(slug).get()).data()!.body as Body;
    for (let k = 0; k < pair.length; k++) {
      const ko = b.ko[1 + k];
      for (const l of ["en", "es"] as const) {
        const P = l === "en" ? "EN" : "ES";
        const got = b[l][1 + k];
        expect(got.chart).toBe(ko.chart);
        expect(got.title).toBe(`${P}:${ko.title as string}`);
        if (ko.chart === "line") {
          expect(got).toEqual({ ...ko, title: `${P}:흐름`, note: `${P}:아래 설명`, points: [`${P}:1주`, `${P}:2주`], series: [{ label: `${P}:선택율`, values: [1, 2], highlight: true }] });
        } else if (ko.chart === "list") {
          expect(got.items).toEqual([{ label: `${P}:첫째 줄`, text: `${P}:덧붙이는 글` }, { label: `${P}:둘째 줄` }]);
        } else {
          expect(got.items).toEqual([{ label: `${P}:가나`, value: 3, highlight: true }, { label: `${P}:다라`, value: 1 }]);
        }
      }
    }
  }
});

test("④ 번역 실패 — 영어 판은 한국어 글자 그대로 · 스페인어는 옮김 · 화면 오류 없음", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261214-n7fail";
  await seed(slug);
  await openDesk(page, slug);
  await hideOverlays(page);
  await openInsert(page, 1, "infographic");
  await fillBar(page.getByTestId("figure-form"), "실패 시험 순위", "12월 둘째 주", ROWS);
  await page.getByTestId("figure-form").getByTestId("insert-do").click();
  const d = await saveAndSettle(page, slug, (x) => (x.body as Body).es.some((b) => b.title === "ES:실패 시험 순위"));
  const b = d.body as Body;
  expect(b.en[2]).toMatchObject({ title: "실패 시험 순위", items: [{ label: "엔트리 A", value: 812 }, { label: "엔트리 B", value: 640 }] });
  expect(b.es[2]).toMatchObject({ title: "ES:실패 시험 순위" });
  await page.getByTestId("lang-tab-en").click();
  await expect(blockAt(page, 2).getByTestId("article-infographic")).toContainText("실패 시험 순위");
  await page.screenshot({ path: `${SHOTS}/fail-en-kept-1440.png`, fullPage: true });
  await expectNoConsoleErrors(errors);
});
