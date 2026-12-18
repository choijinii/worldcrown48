/**
 * NEWS-8 PR 2 — 저장 기록 · [다시 쓰기]를 모든 초안에 (지시서 §4 · §8 · §11 · 문구 §5 3 · 4번). 1440 · 390.
 * 에뮬레이터 · 바깥 사이트를 부르지 않는다(가짜 AI 127.0.0.1:9313 — 노랑 검사 · [템플릿 다시 적용] · [다시 쓰기] · 번역).
 *
 *   ① 저장 3번 → [기록 열기]에 3줄 · 가운데 것 미리 보기 → [이 저장으로 되돌리기] → 편집기에 그 글(저장 전) → 저장
 *   ② 21번째 저장 → 가장 오래된 기록이 빠짐(기사마다 20번)
 *   ③ [템플릿 다시 적용] 직전 글이 기록에 있음
 *   ④ 차트 초안 · 사설 초안 [다시 쓰기] — 고칠 점 → 새 초안 · TIO 답 · 옛 초안 보관함 · 2번 뒤 꺼짐 · 대표 그림 · 띠 · 사진이 남음
 *
 * [발행] · [다시 발행] · [경고 풀기] · [초안 만들기]는 누르지 않는다. 외신 초안 [다시 쓰기]는 press2-desk-screen 이 그대로 본다.
 * `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news8-history-rewrite.spec.ts` 로만 돈다.
 */
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, expectNoForbiddenWords, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
const SHOTS = "outputs/news-8-pr2-evidence";
mkdirSync(SHOTS, { recursive: true });
let ai: Server;
const aiPrompts: string[] = [];

test.skip(!AI_ON, "[템플릿 다시 적용] · [다시 쓰기]가 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

function reply(prompt: string, system: string): string {
  if (prompt.includes("교정 기자") || system.includes("교정 기자")) return JSON.stringify({ items: [] });
  if (/번역/.test(prompt) && /\((en|es)\)/.test(prompt)) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({ title: `T-${l}`, subhead: `S-${l}`, body: [{ type: "lead", text: `812 fans ${l}` }, { type: "paragraph", text: `640 ${l}` }, { type: "closer", text: `c-${l}` }] });
  }
  const re = prompt.includes("[다시 쓰기]");
  return JSON.stringify({
    title: re ? "다시 쓴 제목" : "다시 적용한 제목",
    subhead: "부제",
    blocks: [{ type: "lead", text: "팬 812명이 다시 모였습니다." }, { type: "paragraph", text: "2위는 640점입니다." }, { type: "closer", text: "무대는 이어집니다." }],
    ...(re ? { rewriteReply: "리드를 더 짧게 고쳤습니다." } : {}),
  });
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
      aiPrompts.push(prompt);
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
const history = (slug: string) => news(slug).collection("textHistory");
type Block = Record<string, unknown>;
type L = "ko" | "en" | "es";
const FIG: Block = { type: "infographic", chart: "bar", title: "점수", items: [{ label: "가수 A", value: 812, highlight: true }, { label: "가수 B", value: 640 }] };
const BAND: Block = { type: "hero", kicker: "CHART", title: "가수 A 1위", subtitle: "" };
const seq = (l: L, withFigs: boolean): Block[] => [
  { type: "lead", text: { ko: "팬 812명이 모였습니다.", en: "812 fans gathered.", es: "Se reunieron 812 fans." }[l] },
  ...(withFigs ? [{ ...BAND, title: { ko: "가수 A 1위", en: "Singer A first", es: "Cantante A primero" }[l] }] : []),
  { type: "paragraph", text: { ko: "1위는 812점, 2위는 640점입니다.", en: "First 812, second 640.", es: "Primero 812, segundo 640." }[l] },
  ...(withFigs ? [{ ...FIG, title: { ko: "점수", en: "Score", es: "Puntuación" }[l] }] : []),
  { type: "closer", text: { ko: "무대는 이어집니다.", en: "The stage goes on.", es: "El escenario sigue." }[l] },
];

async function seed(slug: string, over: Record<string, unknown> = {}, withFigs = false): Promise<void> {
  const body = { ko: seq("ko", withFigs), en: seq("en", withFigs), es: seq("es", withFigs) };
  const text = { title: { ko: "가수 A 812점으로 1위", en: "Singer A tops with 812", es: "Cantante A lidera con 812" }, subhead: { ko: "", en: "", es: "" }, body };
  await news(slug).set({
    slug,
    status: "draft",
    template: "result",
    origin: "event_deadline",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-15 09:00 KST", stats: [{ label: "엔트리", value: "48" }] },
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
  });
}

async function openDesk(page: Page, slug: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("draft-queue-row").first()).toBeVisible({ timeout: 30_000 });
  await pickDraft(page, slug);
}
async function pickDraft(page: Page, slug: string): Promise<void> {
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
}
const titleBox = (page: Page) => page.getByTestId("edit-title");
async function saveTitle(page: Page, slug: string, t: string, expectRows: number): Promise<void> {
  await titleBox(page).fill(t);
  await page.getByTestId("save-article").click();
  await expect(page.getByText("저장되었습니다.").first()).toBeVisible();
  await expect.poll(async () => (await history(slug).get()).size, { timeout: 30_000 }).toBe(expectRows);
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 저장 3번 → [기록 열기] 3줄 → 가운데 미리 보기 → [이 저장으로 되돌리기] → 저장 (${vp.name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261215-h1a${vp.name.slice(0, 3)}`;
    await seed(slug);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);

    // 저장할 때마다 저장 직전 글이 하나씩 — 처음 글 · 첫째 · 둘째
    await saveTitle(page, slug, "첫째 저장 제목", 1);
    await saveTitle(page, slug, "둘째 저장 제목", 2);
    await saveTitle(page, slug, "셋째 저장 제목", 3);

    await expect(page.getByTestId("history-open")).toHaveText("기록 열기");
    await page.getByTestId("history-open").click();
    const panel = page.getByTestId("history-panel");
    await expect(panel).toContainText("기록 열기");
    await expect(panel.getByTestId("history-row")).toHaveCount(3);
    await expect(panel.getByTestId("history-row").first()).toHaveText(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2} KST$/);
    // 최신이 위: 둘째 → 첫째 → 처음 글. 가운데 = 첫째 저장 제목
    await panel.getByTestId("history-row").nth(1).click();
    await expect(panel.getByTestId("history-preview-title")).toHaveText("첫째 저장 제목");
    await expect(panel.getByTestId("history-restore")).toHaveText("이 저장으로 되돌리기");
    await page.screenshot({ path: `${SHOTS}/history-preview-${vp.name}.png`, fullPage: true });
    await panel.getByTestId("history-restore").click();
    await expect(page.getByTestId("history-panel")).toHaveCount(0);
    await expect(titleBox(page)).toHaveValue("첫째 저장 제목");
    // 아직 저장 전 — 서버 글은 그대로
    expect((await news(slug).get()).data()!.title.ko).toBe("셋째 저장 제목");
    await page.getByTestId("save-article").click();
    await expect.poll(async () => (await news(slug).get()).data()!.title.ko, { timeout: 30_000 }).toBe("첫째 저장 제목");
    // 되돌리기도 한 번의 고침 — 그 직전 글(셋째)이 기록에 남아 다시 되돌릴 수 있다
    await expect.poll(async () => (await history(slug).get()).size, { timeout: 30_000 }).toBe(4);
    await page.getByTestId("history-open").click();
    await page.getByTestId("history-row").first().click();
    await expect(page.getByTestId("history-preview-title")).toHaveText("셋째 저장 제목");
    await expectNoForbiddenWords(page);
    await expectNoConsoleErrors(errors);
  });
}

test("② 21번째 저장 → 가장 오래된 기록이 빠진다(기사마다 20번)", async () => {
  test.setTimeout(240_000);
  const slug = "20261215-h2aaaa";
  await seed(slug);
  for (let i = 1; i <= 21; i++) {
    await news(slug).update({ "title.ko": `제목 ${i}` });
    await expect.poll(async () => (await history(slug).get()).size, { timeout: 30_000 }).toBe(Math.min(i, 20));
  }
  // 21번째 트리거가 끝나 가장 오래된 기록(처음 글)이 빠질 때까지
  const oldest = async () => (await history(slug).orderBy("savedAtMs", "asc").get()).docs.map((d) => d.data().title.ko as string);
  await expect.poll(async () => (await oldest())[0], { timeout: 30_000 }).toBe("제목 1");
  const rows = await oldest();
  expect(rows).toHaveLength(20);
  // 처음 글(가수 A 812점으로 1위)이 빠지고 "제목 1"부터 "제목 20"
  expect(rows[0]).toBe("제목 1");
  expect(rows[19]).toBe("제목 20");
});

test("③ [템플릿 다시 적용] 직전 글이 기록에 있다", async ({ page }) => {
  test.setTimeout(240_000);
  const slug = "20261215-h3aaaa";
  await seed(slug);
  await openDesk(page, slug);
  await page.getByTestId("reapply-template").click();
  await expect(titleBox(page)).toHaveValue("다시 적용한 제목", { timeout: 60_000 });
  await expect.poll(async () => (await history(slug).get()).size, { timeout: 30_000 }).toBeGreaterThanOrEqual(1);
  await page.getByTestId("history-open").click();
  await page.getByTestId("history-row").last().click();
  await expect(page.getByTestId("history-preview-title")).toHaveText("가수 A 812점으로 1위");
});

for (const kind of [
  { name: "차트", slug: "20261215-r1aaaa", over: { template: "result", origin: "event_deadline" } },
  { name: "사설", slug: "20261215-r2aaaa", over: { template: "editorial", origin: "manual_ai", draftSeed: { kind: "editorial", data: "사설 재료: 팬 812명" } } },
]) {
  for (const vp of [
    { name: "1440", width: 1440, height: 900 },
    { name: "390", width: 390, height: 844 },
  ]) {
    test(`④ ${kind.name} 초안 [다시 쓰기] — 새 초안 · TIO 답 · 옛 초안 보관 · 2번 뒤 꺼짐 · 그림 · 띠 · 사진 남음 (${vp.name})`, async ({ page }) => {
      test.setTimeout(300_000);
      const errors = collectConsoleErrors(page);
      const slug = `${kind.slug.slice(0, -3)}${vp.name.slice(0, 3)}`;
      const photo = { url: "https://example.invalid/p.jpg", author: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, kind: "upload", credit: "대표 사진" };
      await seed(slug, { ...kind.over, photo }, true);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openDesk(page, slug);

      const panel = page.getByTestId("rewrite-panel");
      await expect(panel).toBeVisible();
      await expect(page.getByTestId("rewrite-count")).toHaveText("다시 쓰기 0/2");
      await expect(page.getByTestId("rewrite-draft")).toBeDisabled();
      await page.getByTestId("rewrite-note").fill("리드를 더 짧게");
      await page.screenshot({ path: `${SHOTS}/rewrite-${kind.over.template}-${vp.name}.png`, fullPage: true });
      const before = aiPrompts.length;
      await page.getByTestId("rewrite-draft").click();
      await expect(page.getByTestId("rewrite-count")).toHaveText("다시 쓰기 1/2", { timeout: 60_000 });
      await expect(page.getByTestId("rewrite-reply-text")).toHaveText("리드를 더 짧게 고쳤습니다.");
      // 지시문: 고칠 점 · 재료 · 검색 없음
      const asked = aiPrompts.slice(before).find((p) => p.includes("[다시 쓰기]"))!;
      expect(asked).toContain("리드를 더 짧게");
      expect(asked).toContain((kind.over as { draftSeed?: { data: string } }).draftSeed?.data ?? "근거 데이터: 1위 812 · 2위 640");
      expect(asked).toContain("웹 검색을 하지 않는다");

      // 옛 초안은 보관함 · 새 초안에 대표 그림 · 띠 · 사진
      expect((await news(slug).get()).data()!.status).toBe("archived");
      const fresh = (await db().collection("news").where("rewriteOf", "==", slug).get()).docs[0].data();
      expect(fresh.status).toBe("draft");
      expect(fresh.template).toBe(kind.over.template);
      expect(fresh.rewriteCount).toBe(1);
      // NEWS-10(D-168) — 다시 쓴 초안은 한국어만(영어 · 스페인어는 [발행] 때 번역)
      const types = (fresh.body.ko as Block[]).map((b) => b.type);
      expect(types).toContain("infographic");
      expect(types).toContain("hero");
      expect(fresh.body.en).toEqual([]);
      expect(fresh.body.es).toEqual([]);
      await expect.poll(async () => (await news(fresh.slug).get()).data()?.photo?.credit, { timeout: 30_000 }).toBe("대표 사진");
      await page.screenshot({ path: `${SHOTS}/rewritten-${kind.over.template}-${vp.name}.png`, fullPage: true });

      // 두 번째 → 2/2 · 세 번째는 꺼짐
      await page.getByTestId("rewrite-note").fill("끝 문장을 바꿔");
      await page.getByTestId("rewrite-draft").click();
      await expect(page.getByTestId("rewrite-count")).toHaveText("다시 쓰기 2/2", { timeout: 60_000 });
      await page.getByTestId("rewrite-note").fill("한 번 더");
      await expect(page.getByTestId("rewrite-draft")).toBeDisabled();
      await expectNoForbiddenWords(page);
      // 시험 사진은 없는 주소(사진 칸이 넘어가는지만 본다) — 그 그림을 못 불러온 오류는 뺀다.
      await expectNoConsoleErrors(errors.filter((e) => !e.includes("ERR_NAME_NOT_RESOLVED")));
    });
  }
}
