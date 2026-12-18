/**
 * NEWS-10 — 번역은 발행 직전에 한 번(원장 D-168 · 지시서 §10). 1440 · 390.
 * 에뮬레이터 · 바깥 사이트를 부르지 않는다(가짜 AI 127.0.0.1:9313 — 기사 번역 · 노랑 검사 · 부른 횟수를 센다).
 *
 *   ① 한국어만 있는 초안 — EN · ES 탭은 안내 한 줄 · 노랑이 남아도 [발행] 켜짐 → 누르면 "번역 중…" → 번역 2번(영어 · 스페인어)
 *      → 발행 · /news 영어 · 스페인어 페이지에 번역 · 마지막 번역에 쓴 한국어(translatedKo) 기록
 *   ② 번역본에서 빨강 → 발행하지 않고 "번역본에서 고칠 곳이 나와 발행을 멈췄습니다"([발행] 꺼짐)
 *      · 한국어를 고쳐 저장한 뒤 누르면 다시 번역 2번 → 발행
 *   (한국어가 그대로면 번역 0번은 [발행]이 꺼져 화면으로 못 누른다 — functions/src/__tests__/newsPublishCore.test.ts 가 횟수로 확인)
 *   ③ [다시 발행]도 같은 길 — 영어 제목만 고치면 번역 0번(한국어 그대로) · 한국어를 고쳐 저장 → [다시 발행] "번역 중…"
 *      → 번역 2번 → 지면 영어 판에 새 번역
 *
 * 실서비스의 [발행] · [다시 발행] · [경고 풀기] · [초안 만들기]는 누르지 않는다(이 시험은 에뮬레이터만).
 * `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news10-translate-on-publish.spec.ts` 로만 돈다.
 */
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, fakeArticleTranslation, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
const SHOTS = "test-results-emulator/news10-translate";
mkdirSync(SHOTS, { recursive: true });
let ai: Server;

test.skip(!AI_ON, "발행 때 번역 · 노랑 검사가 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

/** 시험마다 바꾸는 가짜 AI 상태 — 번역 횟수 · 번역본에서 숫자 빼기 · 노랑 한 줄. */
const fake = { translations: 0, dropNumbers: false, yellow: false };
const STOPPED = "번역본에서 고칠 곳이 나와 발행을 멈췄습니다";
const NOTE = "발행할 때 한국어 최종본으로 번역됩니다";
const TRANSLATING = "번역 중…";

function reply(prompt: string, system: string): string {
  if (prompt.includes("교정 기자") || system.includes("교정 기자")) {
    // 한국어 판만 검사한다(NEWS-10) — 노랑 한 줄을 일부러 낼 때는 제목의 "모였습니다"를 고치자고 한다.
    return JSON.stringify({
      items: fake.yellow && prompt.includes("모였습니다") ? [{ lang: "ko", field: "title", original: "모였습니다", suggestion: "모였어요", reason: "시험" }] : [],
    });
  }
  const t = fakeArticleTranslation(prompt, { dropNumbers: fake.dropNumbers });
  if (t) {
    fake.translations += 1;
    return t;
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
      const text = reply(prompt, system);
      // 번역은 1.5초 늦게 — 그동안 단추의 "번역 중…"이 보이게.
      const wait = /다음 뉴스 기사를/.test(prompt) ? 1_500 : 0;
      setTimeout(() => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "claude-haiku-4-5", content: [{ type: "text", text }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }));
      }, wait);
    });
  });
  await new Promise<void>((r) => ai.listen(AI_PORT, "127.0.0.1", r));
});
test.afterAll(async () => {
  if (ai) await new Promise<void>((r) => ai.close(() => r()));
});
test.beforeEach(async () => {
  Object.assign(fake, { translations: 0, dropNumbers: false, yellow: false });
  await resetEmulators();
  await seedCategories();
});

const news = (slug: string) => db().collection("news").doc(slug);
const revision = (slug: string) => db().collection("news_revisions").doc(slug);
type Block = Record<string, unknown>;
type Body = { ko: Block[]; en: Block[]; es: Block[] };
const KO_BODY: Block[] = [
  { type: "lead", text: "팬 812명이 모였습니다." },
  { type: "paragraph", text: "1위는 812점, 2위는 640점입니다." },
  { type: "closer", text: "무대는 이어집니다." },
];
const TITLE = "엔트리 A 812점 · 팬 812명이 모였습니다";

/** 새 초안처럼 한국어만(EN · ES 빈칸). 검사는 저장 트리거(onNewsCheck)가 한다. */
async function seedDraft(slug: string): Promise<void> {
  await news(slug).set({
    slug,
    status: "draft",
    template: "result",
    origin: "cron_result",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-18 09:00 KST", stats: [{ label: "엔트리", value: "48" }] },
    publishedAt: null,
    createdAt: Timestamp.fromMillis(Date.now() - 600_000),
    title: { ko: TITLE, en: "", es: "" },
    subhead: { ko: "", en: "", es: "" },
    body: { ko: KO_BODY, en: [], es: [] },
  });
}
/** 서버 검사(빨강 · 노랑)가 지금 글에 대해 끝났는가. */
async function checked(slug: string, col = news, proof = true): Promise<FirebaseFirestore.DocumentData> {
  let last: FirebaseFirestore.DocumentData = {};
  await expect
    .poll(async () => {
      const s = await col(slug).get();
      if (!s.exists) return false;
      last = s.data()!;
      const text = { title: last.title, subhead: last.subhead, body: last.body };
      return JSON.stringify(last.checkedText) === JSON.stringify(text) && (!proof || last.proofStatus === "done");
    }, { timeout: 45_000 })
    .toBe(true);
  return last;
}
async function openDesk(page: Page, slug: string, status: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("draft-queue-row").first()).toBeVisible({ timeout: 30_000 });
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug} · ${status}`)).toBeVisible();
  await page.addStyleTag({ content: '[aria-label="Cookie consent"], .cb-reserve, header.wc-nav { display: none !important; }' });
}
async function save(page: Page): Promise<void> {
  await expect(page.getByText("저장되었습니다.")).toHaveCount(0, { timeout: 15_000 });
  await page.getByTestId("save-article").click();
  await expect(page.getByText("저장되었습니다.")).toBeVisible();
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 한국어만 초안 · 노랑이 남아도 [발행] → 번역 2번 → 발행 · 영어 · 스페인어 지면 (${vp.name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261218-n10a${vp.name.slice(0, 2)}`;
    fake.yellow = true;
    await seedDraft(slug);
    const d = await checked(slug);
    expect(d.proofBlocked).toBe(true); // 노랑 1 남음
    expect(d.checkBlocked).toBe(false);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug, "draft");

    // EN · ES 탭은 안내 한 줄만
    for (const l of ["en", "es"] as const) {
      await page.getByTestId(`lang-tab-${l}`).click();
      await expect(page.getByTestId("translate-on-publish-note")).toHaveText(NOTE);
      await expect(page.getByTestId("edit-title")).toHaveCount(0);
    }
    await page.screenshot({ path: `${SHOTS}/draft-en-note-${vp.name}.png`, fullPage: true });
    await page.getByTestId("lang-tab-ko").click();

    // 노랑이 남아도 [발행] 켜짐 → 누르면 "번역 중…"
    const btn = page.getByTestId("publish-article");
    await expect(btn).toBeEnabled({ timeout: 30_000 });
    await btn.click();
    await expect(btn).toHaveText(TRANSLATING);
    await page.screenshot({ path: `${SHOTS}/translating-${vp.name}.png` });
    await expect(page.getByText("발행되었습니다.")).toBeVisible({ timeout: 60_000 });
    expect(fake.translations).toBe(2);

    const a = (await news(slug).get()).data()!;
    expect(a.status).toBe("published");
    expect(a.publishedAt).toBeTruthy();
    expect(a.title).toEqual({ ko: TITLE, en: `EN:${TITLE}`, es: `ES:${TITLE}` });
    expect((a.body as Body).es[1]).toMatchObject({ type: "paragraph", text: "ES:1위는 812점, 2위는 640점입니다." });
    expect(a.translatedKo).toMatchObject({ title: TITLE });
    expect(a.checkBlocked).toBe(false);
    for (const l of ["en", "es"] as const) {
      const reader = await page.context().newPage();
      await reader.goto(`/news/${slug}?lang=${l}`);
      await expect(reader.locator("h1")).toHaveText(`${l.toUpperCase()}:${TITLE}`, { timeout: 30_000 });
      await reader.screenshot({ path: `${SHOTS}/published-${l}-${vp.name}.png`, fullPage: true });
      await reader.close();
    }
    await expectNoConsoleErrors(errors);
  });
}

test("② 번역본 빨강 → 멈춤 한 줄 · 한국어를 고치면 다시 번역 → 발행", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261218-n10red";
  await seedDraft(slug);
  await checked(slug);
  await openDesk(page, slug, "draft");

  // 번역본에서 숫자가 빠짐 → 세 언어 맞대기 빨강 → 발행하지 않음
  fake.dropNumbers = true;
  await page.getByTestId("publish-article").click();
  await expect(page.getByTestId("translation-stopped")).toHaveText(STOPPED, { timeout: 60_000 });
  expect(fake.translations).toBe(2);
  let a = (await news(slug).get()).data()!;
  expect(a.status).toBe("draft");
  expect(a.checkBlocked).toBe(true);
  expect((a.checkWarnings as { lang: string }[]).some((w) => w.lang !== "ko")).toBe(true);
  expect(a.translatedKo).toMatchObject({ title: TITLE }); // 번역은 남는다(다음 비교의 기준)
  await expect(page.getByTestId("publish-article")).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/stopped.png`, fullPage: true });

  // 한국어를 고쳐 저장(빨강을 낸 숫자 줄을 고침) → 다시 [발행] → 번역 2번 → 발행
  fake.dropNumbers = false;
  fake.translations = 0;
  await page.getByTestId("edit-title").fill("엔트리 A 812점으로 1위");
  await save(page);
  await expect.poll(async () => ((await news(slug).get()).get("checkedText") as { title: { ko: string } } | undefined)?.title.ko, { timeout: 45_000 }).toBe("엔트리 A 812점으로 1위");
  // 저장 뒤 검사는 한국어 판만 — 옛 번역본의 빨강이 [발행]을 잠그지 않는다
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByTestId("translation-stopped")).toHaveCount(0);
  await page.getByTestId("publish-article").click();
  await expect(page.getByText("발행되었습니다.")).toBeVisible({ timeout: 60_000 });
  expect(fake.translations).toBe(2);
  a = (await news(slug).get()).data()!;
  expect(a.status).toBe("published");
  expect(a.title.en).toBe("EN:엔트리 A 812점으로 1위");
  await expectNoConsoleErrors(errors);
});

test("③ [다시 발행]도 같은 길 — 한국어를 고쳐 저장 → 번역 2번 → 지면 영어 판에 새 번역", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261218-n10rep";
  await seedDraft(slug);
  await checked(slug);
  await openDesk(page, slug, "draft");
  await page.getByTestId("publish-article").click();
  await expect(page.getByText("발행되었습니다.")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(`편집기 · ${slug} · published`)).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("lang-tab-ko").click();

  // 한국어는 그대로 · 영어 제목만 손으로 고쳐 [다시 발행] → 번역 0번 · 손으로 고친 영어 그대로 지면에
  fake.translations = 0;
  await page.getByTestId("lang-tab-en").click();
  await page.getByTestId("edit-title").fill("Entry A tops with 812");
  await save(page);
  await checked(slug, revision, false); // 영어만 바뀜 — 노랑(한국어만)은 돌지 않는다
  await expect(page.getByTestId("republish-article")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("republish-article").click();
  await expect.poll(async () => ((await news(slug).get()).get("title") as { en: string }).en, { timeout: 60_000 }).toBe("Entry A tops with 812");
  expect(fake.translations).toBe(0);
  await expect.poll(async () => (await revision(slug).get()).exists, { timeout: 20_000 }).toBe(false);
  await page.getByTestId("lang-tab-ko").click();

  // 한국어를 고쳐 저장 → [다시 발행] → 번역 2번(손으로 고친 영어도 새 번역으로 바뀐다)
  await page.getByTestId("edit-title").fill("엔트리 A 812점으로 다시 1위");
  await save(page);
  await checked(slug, revision, false);
  // 고친 판의 영어 판은 그 전 영어 그대로(저장 때 번역 없음)
  expect(((await revision(slug).get()).get("title") as { en: string }).en).toBe("Entry A tops with 812");
  const rbtn = page.getByTestId("republish-article");
  await expect(rbtn).toBeEnabled({ timeout: 30_000 });
  await rbtn.click();
  await expect(rbtn).toHaveText(TRANSLATING);
  await expect.poll(async () => ((await news(slug).get()).get("title") as { en: string }).en, { timeout: 60_000 }).toBe("EN:엔트리 A 812점으로 다시 1위");
  expect(fake.translations).toBe(2);
  await expect.poll(async () => (await revision(slug).get()).exists, { timeout: 20_000 }).toBe(false);
  const a = (await news(slug).get()).data()!;
  expect(a.revisedAt).toBeTruthy();
  expect(a.translatedKo).toMatchObject({ title: "엔트리 A 812점으로 다시 1위" });
  await page.goto(`/news/${slug}?lang=en`);
  await expect(page.locator("h1")).toHaveText("EN:엔트리 A 812점으로 다시 1위", { timeout: 30_000 });
  await page.screenshot({ path: `${SHOTS}/republished-en.png`, fullPage: true });
  await expectNoConsoleErrors(errors);
});
