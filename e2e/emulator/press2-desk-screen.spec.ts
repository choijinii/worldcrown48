/**
 * PRESS-1 PR 2-2 — 뉴스데스크 화면(에뮬레이터 · 가짜 AI 127.0.0.1:9313 · 바깥 사이트를 부르지 않는다).
 *
 *   ① "외신 종합" + 분야 → 새 초안이 열림 · 출처 목록 · 이번 달 금액 · 고쳐 저장 → "검사 중 …" 보임 → 사라짐 → [발행] 켜짐
 *      (KO · EN · ES 캡처 — 12-02 승인 문구) → 발행 → 기사 꼬리 새 AI-Report 글자(12-01)
 *   ② 발행된 기사: ＋ 단락(세 언어 같은 자리) → 채워 저장 → /news/{slug} 에 바로 보임 → − → 사라짐 · 경고가 생겨도 발행 그대로
 *   ③ 경고 초안: [발행] 꺼짐 · 편집기에 "확인 필요: 전쟁" · 카드에 "빨강 1"(NEWS-4 PR 4b) → [경고 풀기] → [발행] 켜짐
 *   ④ [다시 쓰기] → 새 초안이 열림 · "다시 쓰기 1/2" · 옛 초안 archived
 *   ⑤ [버리기] · 카드 ✕ → archived · 거름 "외신"은 외신만 · 카드 날짜 "MM.DD HH:mm"
 *   ⑥ 편집 방침: 규칙 더하기 → 저장 → "규칙 1/30" · 외신 종류 저장
 *   ⑨ [외신 종합](원장 D-153): 카테고리 + 주제와 방향 → [초안 만들기] → 대기함에 1건 · 그 초안이 열림 · 지시문 · 근거 칸에 주제
 *      · 편집기 아래 "다시 쓰기 0/2"(1440 · 390 캡처)
 */
import { createServer, type Server } from "node:http";
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, collectConsoleErrors, db, dismissConsent, resetEmulators, seedCategories, signInAsAdmin, watchDeskSettingsReads } from "./helpers";

const AI_PORT = 9313;
const SOURCE_URL = "https://www.example-news.com/kpop/screen";
const SHOTS = "test-results-emulator/press2-desk-screen";
mkdirSync(SHOTS, { recursive: true });

let ai: Server;
/** 가짜 AI 가 받은 지시문(⑨ — 주제가 서버까지 갔는가). */
const prompts: string[] = [];
/** "clean" = 경고 없는 기사 · "warn" = 앞 훅에 「전쟁」(생성 뒤 검사 금지 낱말 → 잠김). */
let mode: "clean" | "warn" = "clean";

const article = (warn: boolean) => ({
  ko: {
    title: "새 음반 소식",
    subhead: "팬들이 반겼다",
    blocks: [
      { type: "lead", text: warn ? "음반 전쟁이 시작됐다." : "새 음반이 나왔다." },
      { type: "paragraph", text: "팬들이 크게 반겼다." },
      { type: "closer", text: "다음 소식을 기다린다." },
    ],
  },
  en: {
    title: "New album news",
    subhead: "Fans welcomed it",
    blocks: [
      { type: "lead", text: "A new album is out." },
      { type: "paragraph", text: "Fans welcomed it warmly." },
      { type: "closer", text: "More news is awaited." },
    ],
  },
  es: {
    title: "Noticias del nuevo álbum",
    subhead: "Los fans lo celebraron",
    blocks: [
      { type: "lead", text: "Salió un nuevo álbum." },
      { type: "paragraph", text: "Los fans lo celebraron mucho." },
      { type: "closer", text: "Se esperan más noticias." },
    ],
  },
  sources: [{ outlet: "Example News", title: "K-pop story", url: SOURCE_URL }],
  photoKeyword: "chart",
});

test.beforeAll(async () => {
  ai = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      prompts.push((JSON.parse(body || "{}") as { messages?: { content: string }[] }).messages?.[0]?.content ?? "");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "msg_e2e_press_screen",
          type: "message",
          role: "assistant",
          model: "claude-haiku-5-5",
          content: [
            { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "kpop news" } },
            {
              type: "web_search_tool_result",
              tool_use_id: "srvtoolu_1",
              content: [{ type: "web_search_result", url: SOURCE_URL, title: "K-pop story", encrypted_content: "x", page_age: null }],
            },
            { type: "text", text: JSON.stringify(article(mode === "warn")) },
          ],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 20_000, output_tokens: 3_000, server_tool_use: { web_search_requests: 1 } },
        }),
      );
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
  mode = "clean";
  prompts.length = 0;
});

async function idToken(): Promise<string> {
  const custom = await adminApp().auth().createCustomToken(ADMIN_UID, { admin: true });
  const r = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-api-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return ((await r.json()) as { idToken: string }).idToken;
}

async function callFn<T>(name: string, data: unknown): Promise<T> {
  const r = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/asia-northeast3/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await idToken()}` },
    body: JSON.stringify({ data }),
  });
  const j = (await r.json()) as { result?: T; error?: unknown };
  if (!r.ok || j.error) throw new Error(`${name} ${r.status} ${JSON.stringify(j.error)}`);
  return j.result as T;
}

const news = (slug: string) => db().collection("news").doc(slug);
const statusOf = async (slug: string) => (await news(slug).get()).get("status") as string;

async function openDesk(page: Page, lang: "ko" | "en" | "es" = "ko") {
  await page.goto(`/admin/newsdesk?lang=${lang}`);
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("draft-queue-item").first().or(page.getByText("아직 기사가 없어요."))).toBeVisible();
}

async function selectBySlug(page: Page, slug: string) {
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
}

/** 서버가 만든 깨끗한 외신 초안 하나(재검사까지 끝난 상태). */
async function pressDraft(): Promise<string> {
  const { slug } = await callFn<{ slug: string }>("generatePressNow", { categoryId: "KPOP" });
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(mode === "warn");
  return slug;
}

const CHECKING = { ko: "검사 중 …", en: "Checking…", es: "Comprobando…" } as const;
const AI_REPORT = {
  ko: "✦ AI-Report · WorldCrown48 뉴스데스크가 검수했습니다",
  en: "✦ AI-Report · reviewed by the WorldCrown48 News Desk",
  es: "✦ AI-Report · revisado por la mesa de noticias de WorldCrown48",
} as const;

test("① 외신 종합 초안 · 출처 · 금액 · 저장 → 검사 중 … → [발행] 켜짐(KO · EN · ES) · AI-Report 꼬리", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectConsoleErrors(page);
  const desk = await watchDeskSettingsReads(page);
  await openDesk(page, "ko");
  await expect(page.getByTestId("press-usage")).toHaveText(/^\$\d+\.\d\d \/ \$\d+\.\d\d$/);

  // 외신 종합 초안(서버 콜러블 — 옛 "초안 생성" 칸은 NEWS-4 PR 4b 에서 없앴다) → 대기함에서 연다
  const readsBefore = desk.started();
  const slug = await pressDraft();
  // 열린 대기함이 새 초안(0 → 1건)을 보고 "오늘 자동 초안"을 다시 읽는다 — 그 답을 받은 뒤 떠난다(FLAKY-FIX-3)
  await desk.idleAfter(readsBefore);
  await openDesk(page, "ko");
  await selectBySlug(page, slug);
  expect(await statusOf(slug)).toBe("draft");
  await expect(page.getByTestId("sources-panel")).toContainText("TIO가 읽은 출처");
  await expect(page.getByTestId("sources-panel").locator(`a[href="${SOURCE_URL}"]`)).toHaveAttribute("target", "_blank");
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });

  for (const lang of ["ko", "en", "es"] as const) {
    if (lang !== "ko") {
      await desk.idle();
      await openDesk(page, lang);
      await selectBySlug(page, slug);
      // NEWS-10(D-168) — 초안의 EN · ES 탭은 안내 한 줄만(번역은 발행 때) · 화면 글자 언어만 바꿔 한국어 판을 고친다
      await page.getByTestId(`lang-tab-${lang}`).click();
      await expect(page.getByTestId("translate-on-publish-note")).toHaveText("발행할 때 한국어 최종본으로 번역됩니다");
      await expect(page.getByTestId("edit-title")).toHaveCount(0);
    }
    await page.getByTestId("lang-tab-ko").click();
    const title = page.getByTestId("edit-title");
    await title.fill(`${await title.inputValue()} ✓`);
    // 저장 전 — 고침이 있으면 [발행] 꺼짐
    await expect(page.getByTestId("publish-article")).toBeDisabled();
    await page.getByTestId("save-article").click();
    await expect(page.getByTestId("publish-checking")).toHaveText(CHECKING[lang]);
    await page.screenshot({ path: `${SHOTS}/1-${lang}-checking.png` });
    await expect(page.getByTestId("publish-checking")).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId("publish-article")).toBeEnabled();
    await page.screenshot({ path: `${SHOTS}/1-${lang}-ready.png` });
  }

  // 발행은 한국어 판을 바꾸지 않는다(시험 서버는 AI 가 꺼져 번역 대신 빈 영어 · 스페인어 판을 한국어로 채운다 — NEWS-10)
  const before = (await news(slug).get()).data()!;
  await page.getByTestId("publish-article").click();
  await expect.poll(() => statusOf(slug), { timeout: 20_000 }).toBe("published");
  const after = (await news(slug).get()).data()!;
  expect(after.title.ko).toEqual(before.title.ko);
  expect(after.body.ko).toEqual(before.body.ko);

  await desk.idle();
  for (const lang of ["ko", "en", "es"] as const) {
    await page.goto(`/news/${slug}?lang=${lang}`);
    await expect(page.getByTestId("ai-report")).toContainText(AI_REPORT[lang]);
    await page.screenshot({ path: `${SHOTS}/1-${lang}-ai-report.png`, fullPage: true });
  }
  expect(errors).toEqual([]);
});

test("② 발행된 기사 ＋ 단락 → 고친 판에 · 지면 그대로 · 경고면 [다시 발행] 잠김 · − 로 되돌리면 고친 판 지워짐", async ({ page }) => {
  test.setTimeout(240_000);
  const slug = await pressDraft();
  // NEWS-10(D-168) — 외신 초안은 한국어만 · 발행된 기사는 세 언어 판이 있다(번역을 흉내 내 한국어를 그대로 채운다)
  const d = (await news(slug).get()).data()!;
  const three = <T,>(v: { ko: T }) => ({ ko: v.ko, en: v.ko, es: v.ko });
  const text = { title: three(d.title), subhead: three(d.subhead), body: three(d.body) };
  await news(slug).update({ status: "published", publishedAt: new Date(), ...text, checkedText: text });
  const rev = () => db().collection("news_revisions").doc(slug).get();
  await openDesk(page, "ko");
  await selectBySlug(page, slug);

  // ＋ — 세 언어 단락 순서가 같아서 세 언어 같은 자리(앞 훅 뒤)에 빈 단락
  await expect(page.getByTestId("edit-block")).toHaveCount(3);
  await page.getByTestId("para-add").first().click();
  await page.getByTestId("insert-paragraph").click(); // NEWS-5 — ＋ 는 고르기 창(문단 · 인포그래픽 · 요약 띠)을 연다
  await expect(page.getByTestId("edit-block")).toHaveCount(4);
  for (const l of ["en", "es", "ko"] as const) {
    await page.getByTestId(`lang-tab-${l}`).click();
    await expect(page.getByTestId("edit-block")).toHaveCount(4);
  }
  // − 는 단락에만(앞 훅 · 끝 한 줄에는 없다)
  await expect(page.getByTestId("para-remove")).toHaveCount(2);
  await page.getByTestId("edit-block-text").nth(1).fill("새로 더한 단락이다 투표");
  await page.getByTestId("save-article").click();
  // NEWS-7 ③(D-133 덧붙임) — 고친 판에 저장된다(채우지 않은 en · es 빈 단락은 버려진다) · 지면 기사는 그대로
  await expect.poll(async () => ((await rev()).get("body") as Record<string, unknown[]> | undefined)?.ko.length, { timeout: 20_000 }).toBe(4);
  expect(((await rev()).get("body") as Record<string, unknown[]>).en.length).toBe(3);
  expect(((await rev()).get("body") as Record<string, unknown[]>).es.length).toBe(3);
  expect(((await news(slug).get()).get("body") as Record<string, unknown[]>).ko.length).toBe(3);

  // 경고(「투표」)는 고친 글의 경고로 보이고 [다시 발행]이 잠긴다 · 기사는 내리지 않는다
  await expect(page.getByTestId("editor-warnings")).toContainText("확인 필요: 투표", { timeout: 30_000 });
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  await expect(page.getByTestId("republish-blocked")).toBeVisible();
  expect(await statusOf(slug)).toBe("published");
  await expect(page.getByTestId("unpublish-article")).toBeVisible();

  const reader = await page.context().newPage();
  await reader.goto(`/news/${slug}?lang=ko`);
  await expect(reader.getByText("팬들이 크게 반겼다.")).toBeVisible();
  await expect(reader.getByText("새로 더한 단락이다 투표")).toHaveCount(0);
  await reader.screenshot({ path: `${SHOTS}/2-added.png`, fullPage: true });
  await reader.close();

  // − → 저장 → 지면 글과 같아져 고친 판이 지워진다 · 경고도 사라진다
  await page.getByTestId("para-remove").first().click();
  await page.getByTestId("save-article").click();
  await expect.poll(async () => (await rev()).exists, { timeout: 20_000 }).toBe(false);
  await expect(page.getByTestId("editor-warnings")).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  expect(((await news(slug).get()).get("body") as Record<string, unknown[]>).ko.length).toBe(3);
});

test("③ 경고 초안 — [발행] 꺼짐 · 확인 필요 줄 · [경고 풀기] → 켜짐", async ({ page }) => {
  test.setTimeout(180_000);
  mode = "warn";
  const slug = await pressDraft();
  await openDesk(page, "ko");
  const row = page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"]`);
  // NEWS-4 PR 4b(캔버스 ④) — 카드는 경고 줄 대신 "빨강 n · 노랑 n". 걸린 말은 편집기 경고 칸에서 본다.
  await expect(row.getByTestId("queue-red")).toHaveText("빨강 1");
  await selectBySlug(page, slug);
  await expect(page.getByTestId("editor-warnings")).toContainText("확인 필요: 전쟁");
  await expect(page.getByTestId("publish-article")).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/3-blocked.png` });
  await page.getByTestId("clear-warnings").click();
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByTestId("editor-warnings")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/3-cleared.png` });
});

test("④ [다시 쓰기] → 새 초안 · 다시 쓰기 1/2 · 옛 초안 archived", async ({ page }) => {
  test.setTimeout(180_000);
  const slug = await pressDraft();
  await openDesk(page, "ko");
  await selectBySlug(page, slug);
  await expect(page.getByTestId("rewrite-count")).toHaveText("다시 쓰기 0/2");
  await expect(page.getByTestId("rewrite-draft")).toBeDisabled(); // 고칠 점이 비면 꺼짐
  await page.getByTestId("rewrite-note").fill("첫 문장을 더 짧게");
  await page.getByTestId("rewrite-draft").click();
  await expect(page.getByTestId("rewrite-count")).toHaveText("다시 쓰기 1/2", { timeout: 60_000 });
  await expect(page.getByText(`편집기 · ${slug}`)).toHaveCount(0);
  expect(await statusOf(slug)).toBe("archived");
});

test("⑤ [버리기] · 카드 ✕ · 거름 외신 · 카드 날짜", async ({ page }) => {
  test.setTimeout(180_000);
  const a = await pressDraft();
  const b = await pressDraft();
  // 외신이 아닌 초안 하나(거름 확인용)
  const other = "e2e-manual-weekly";
  await news(other).set({
    slug: other,
    template: "weekly",
    status: "draft",
    origin: "manual_blank",
    title: { ko: "외신 아님", en: "", es: "" },
    subhead: { ko: "", en: "", es: "" },
    body: { ko: [], en: [], es: [] },
    evidence: { asOf: "", stats: [] },
    createdAt: new Date(),
    publishedAt: null,
  });
  await openDesk(page, "ko");
  await expect(page.locator(`[data-testid="draft-queue-row"][data-slug="${other}"]`)).toBeVisible();
  await expect(page.getByTestId("queue-stamp").first()).toHaveText(/^\d\d\.\d\d \d\d:\d\d$/);

  await page.getByTestId("queue-filter-world").click();
  await expect(page.locator(`[data-testid="draft-queue-row"][data-slug="${other}"]`)).toHaveCount(0);
  await expect(page.locator(`[data-testid="draft-queue-row"][data-slug="${a}"]`)).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/5-filter-press.png` });

  // 카드 ✕ — 묻지 않고 바로
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${a}"] [data-testid="queue-discard"]`).click();
  await expect.poll(() => statusOf(a)).toBe("archived");
  await expect(page.locator(`[data-testid="draft-queue-row"][data-slug="${a}"] [data-testid="queue-discard"]`)).toHaveCount(0);

  // 편집기 [버리기]
  await selectBySlug(page, b);
  await page.getByTestId("discard-draft").click();
  await expect.poll(() => statusOf(b)).toBe("archived");
  await expect(page.getByText(`편집기 · ${b}`)).toHaveCount(0);
});

test("⑥ 편집 방침 — 규칙 더하기 · 외신 · 저장 → 규칙 1/30", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/admin/newsdesk/policy?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("policy-count")).toHaveText("규칙 0/30");
  await page.getByTestId("policy-add").click();
  await page.getByTestId("policy-text").fill("[E2E 화면] 외신 기사는 첫 문장에 날짜를 쓴다.");
  await page.getByTestId("policy-reason").fill("E2E");
  await page.getByTestId("policy-kind-press").check();
  await page.getByTestId("policy-save").click();
  await expect.poll(async () => (await db().doc("config/newsPolicy").get()).get("lines")).toEqual([
    expect.objectContaining({ text: "[E2E 화면] 외신 기사는 첫 문장에 날짜를 쓴다.", reason: "E2E", kinds: ["press"] }),
  ]);
  await page.reload();
  await signInAsAdmin(page);
  await expect(page.getByTestId("policy-count")).toHaveText("규칙 1/30");
  await expect(page.getByTestId("policy-text")).toHaveValue("[E2E 화면] 외신 기사는 첫 문장에 날짜를 쓴다.");
  await page.screenshot({ path: `${SHOTS}/6-policy.png`, fullPage: true });
});

test("⑦ 빈 단락째 저장한 뒤 다른 곳에서 고친 글을 받아들인다(기준이 낡지 않음)", async ({ page }) => {
  test.setTimeout(180_000);
  const slug = await pressDraft();
  await openDesk(page, "ko");
  await selectBySlug(page, slug);
  await page.getByTestId("para-add").first().click();
  await page.getByTestId("insert-paragraph").click(); // 채우지 않은 빈 단락 → 저장 때 버려짐 (NEWS-5 고르기 창)
  const title = page.getByTestId("edit-title");
  await title.fill("빈 단락째 저장");
  await page.getByTestId("save-article").click();
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
  // 다른 탭 · 다른 관리자가 부제를 고침
  const sub = (await news(slug).get()).get("subhead") as Record<string, string>;
  await news(slug).update({ subhead: { ...sub, ko: "밖에서 고친 부제" } });
  await expect(page.getByTestId("edit-subhead")).toHaveValue("밖에서 고친 부제", { timeout: 20_000 });
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
});

test("⑧ 편집 방침을 못 불러오면 [규칙 더하기] · [저장]이 꺼진다(있던 줄을 지우지 않음)", async ({ page }) => {
  test.setTimeout(120_000);
  await callFn("saveNewsPolicy", { lines: [{ text: "[E2E] 있던 줄", reason: "E2E", group: "ban", enabled: false }] });
  await page.route("**/getNewsPolicy", (r) => r.abort());
  await page.goto("/admin/newsdesk/policy?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.waitForTimeout(3_000);
  await expect(page.getByTestId("policy-add")).toBeDisabled();
  await expect(page.getByTestId("policy-save")).toBeDisabled();
  const lines = (await db().doc("config/newsPolicy").get()).get("lines") as { text: string }[];
  expect(lines.map((l) => l.text)).toEqual(["[E2E] 있던 줄"]);
});

// ── 원장 D-153(대표 2026-12-12 18:45) — 외신 손 생성 = 분야 + 주제 한 줄 ─────────────────
for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`⑨ [외신 종합] → 카테고리 + 주제와 방향 → [초안 만들기] → 대기함에 1건 (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const TOPIC = "블랙핑크 월드투어 서울 공연";
    const errors = collectConsoleErrors(page);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, "ko");
    const before = await page.getByTestId("draft-queue-row").count();

    // 머리의 [외신 종합] — 누르면 칸이 열린다(기존 승인 문구만)
    const open = page.getByTestId("press-open");
    await expect(open).toHaveText("외신 종합");
    await expect(page.getByTestId("press-now")).toHaveCount(0);
    await open.click();
    await expect(open).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("press-category-label")).toHaveText("카테고리");
    await expect(page.getByTestId("press-category").locator("option")).toHaveText(["K-POP"]);
    await expect(page.getByTestId("press-topic-label")).toHaveText("주제와 방향");
    await expect(page.getByTestId("press-create")).toHaveText("초안 만들기");
    await expect(page.getByTestId("press-create")).toBeEnabled();
    await page.getByTestId("press-category").selectOption("KPOP");
    await page.getByTestId("press-topic").fill(TOPIC);
    await page.screenshot({ path: `${SHOTS}/9-press-now-${vp.name}.png`, fullPage: true });

    await page.getByTestId("press-create").click();
    // 새 초안이 대기함에 1건 · 그 초안이 열리고 칸은 닫힌다
    await expect(page.getByTestId("draft-queue-row")).toHaveCount(before + 1, { timeout: 60_000 });
    await expect(page.getByTestId("press-now")).toHaveCount(0);
    await expect(page.getByTestId("editor-slug")).toBeVisible();
    const slug = (await page.getByTestId("editor-slug").textContent())?.match(/\d{8}-[0-9a-z]{6}/)?.[0] ?? "";
    expect(slug).not.toBe("");
    await expect(page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"]`)).toBeVisible();

    // 주제가 서버까지 갔다 — 지시문 · 초안 근거 칸(편집기 아래 근거 스냅샷)
    expect(prompts.some((p) => p.includes(`주제와 방향(발행인이 짚은 것): ${TOPIC}`))).toBe(true);
    const doc = (await news(slug).get()).data() as { origin: string; evidence: { stats: { label: string; value: string }[] } };
    expect(doc.origin).toBe("cron_press");
    expect(doc.evidence.stats).toContainEqual({ label: "주제와 방향", value: TOPIC });
    await expect(page.getByTestId("evidence-panel")).toContainText(TOPIC);
    // 편집기 아래 다시 쓰기 칸 — "다시 쓰기 0/2"
    await expect(page.getByTestId("rewrite-count")).toHaveText("다시 쓰기 0/2");
    await page.screenshot({ path: `${SHOTS}/9-press-created-${vp.name}.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}
