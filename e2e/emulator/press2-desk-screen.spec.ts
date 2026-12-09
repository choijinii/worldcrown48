/**
 * PRESS-1 PR 2-2 — 뉴스데스크 화면(에뮬레이터 · 가짜 AI 127.0.0.1:9313 · 바깥 사이트를 부르지 않는다).
 *
 *   ① "외신 종합" + 분야 → 새 초안이 열림 · 출처 목록 · 이번 달 금액 · 고쳐 저장 → "검사 중 …" 보임 → 사라짐 → [발행] 켜짐
 *      (KO · EN · ES 캡처 — 12-02 승인 문구) → 발행 → 기사 꼬리 새 AI-Report 글자(12-01)
 *   ② 발행된 기사: ＋ 단락(세 언어 같은 자리) → 채워 저장 → /news/{slug} 에 바로 보임 → − → 사라짐 · 경고가 생겨도 발행 그대로
 *   ③ 경고 초안: [발행] 꺼짐 · 편집기 · 카드에 "확인 필요: 전쟁" → [경고 풀기] → [발행] 켜짐
 *   ④ [다시 쓰기] → 새 초안이 열림 · "다시 쓰기 1/2" · 옛 초안 archived
 *   ⑤ [버리기] · 카드 ✕ → archived · 거름 "외신"은 외신만 · 카드 날짜 "MM.DD HH:mm"
 *   ⑥ 편집 방침: 규칙 더하기 → 저장 → "규칙 1/30" · 외신 종류 저장
 */
import { createServer, type Server } from "node:http";
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, collectConsoleErrors, db, dismissConsent, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const AI_PORT = 9313;
const SOURCE_URL = "https://www.example-news.com/kpop/screen";
const SHOTS = "test-results-emulator/press2-desk-screen";
mkdirSync(SHOTS, { recursive: true });

let ai: Server;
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

test("① 외신 종합 손 생성 · 출처 · 금액 · 저장 → 검사 중 … → [발행] 켜짐(KO · EN · ES) · AI-Report 꼬리", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectConsoleErrors(page);
  await openDesk(page, "ko");
  await expect(page.getByTestId("press-usage")).toHaveText(/^\$\d+\.\d\d \/ \$\d+\.\d\d$/);

  // "외신 종합" + 분야 → 새 초안이 바로 열린다
  await page.locator("#nd-template").selectOption("press");
  await expect(page.getByTestId("press-category")).toHaveValue("KPOP");
  await page.getByTestId("generate-draft").click();
  await expect(page.getByText(/편집기 · .+ · draft/)).toBeVisible({ timeout: 60_000 });
  const slug = ((await page.getByText(/편집기 · .+ · draft/).textContent()) ?? "").split(" · ")[1];
  expect(await statusOf(slug)).toBe("draft");
  await expect(page.getByTestId("sources-panel")).toContainText("TIO가 읽은 출처");
  await expect(page.getByTestId("sources-panel").locator(`a[href="${SOURCE_URL}"]`)).toHaveAttribute("target", "_blank");
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });

  for (const lang of ["ko", "en", "es"] as const) {
    if (lang !== "ko") {
      await openDesk(page, lang);
      await selectBySlug(page, slug);
    }
    await page.getByTestId(`lang-tab-${lang}`).click();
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

  // 발행은 글을 바꾸지 않는다
  const before = (await news(slug).get()).data()!;
  await page.getByTestId("publish-article").click();
  await expect.poll(() => statusOf(slug), { timeout: 20_000 }).toBe("published");
  const after = (await news(slug).get()).data()!;
  expect(after.title).toEqual(before.title);
  expect(after.body).toEqual(before.body);

  for (const lang of ["ko", "en", "es"] as const) {
    await page.goto(`/news/${slug}?lang=${lang}`);
    await expect(page.getByTestId("ai-report")).toContainText(AI_REPORT[lang]);
    await page.screenshot({ path: `${SHOTS}/1-${lang}-ai-report.png`, fullPage: true });
  }
  expect(errors).toEqual([]);
});

test("② 발행된 기사 ＋ 단락 → 바로 보임 · − → 사라짐 · 경고가 생겨도 발행 그대로", async ({ page }) => {
  test.setTimeout(240_000);
  const slug = await pressDraft();
  await news(slug).update({ status: "published", publishedAt: new Date() });
  await openDesk(page, "ko");
  await selectBySlug(page, slug);

  // ＋ — 세 언어 단락 순서가 같아서 세 언어 같은 자리(앞 훅 뒤)에 빈 단락
  await expect(page.getByTestId("edit-block")).toHaveCount(3);
  await page.getByTestId("para-add").first().click();
  await expect(page.getByTestId("edit-block")).toHaveCount(4);
  for (const l of ["en", "es", "ko"] as const) {
    await page.getByTestId(`lang-tab-${l}`).click();
    await expect(page.getByTestId("edit-block")).toHaveCount(4);
  }
  // − 는 단락에만(앞 훅 · 끝 한 줄에는 없다)
  await expect(page.getByTestId("para-remove")).toHaveCount(2);
  await page.getByTestId("edit-block-text").nth(1).fill("새로 더한 단락이다 투표");
  await page.getByTestId("save-article").click();
  // 채우지 않은 en · es 빈 단락은 저장 때 버려진다
  await expect.poll(async () => ((await news(slug).get()).get("body") as Record<string, unknown[]>).ko.length).toBe(4);
  expect(((await news(slug).get()).get("body") as Record<string, unknown[]>).en.length).toBe(3);
  expect(((await news(slug).get()).get("body") as Record<string, unknown[]>).es.length).toBe(3);

  // 경고(「투표」)가 생겨도 내리지 않고 경고만 보인다
  await expect(page.getByTestId("editor-warnings")).toContainText("확인 필요: 투표", { timeout: 30_000 });
  expect(await statusOf(slug)).toBe("published");
  await expect(page.getByTestId("unpublish-article")).toBeVisible();

  const reader = await page.context().newPage();
  await reader.goto(`/news/${slug}?lang=ko`);
  await expect(reader.getByText("새로 더한 단락이다 투표")).toBeVisible();
  await reader.screenshot({ path: `${SHOTS}/2-added.png`, fullPage: true });

  // − → 저장 → 사라짐
  await page.getByTestId("para-remove").first().click();
  await page.getByTestId("save-article").click();
  await expect.poll(async () => ((await news(slug).get()).get("body") as Record<string, unknown[]>).ko.length).toBe(3);
  await reader.reload();
  await expect(reader.getByText("팬들이 크게 반겼다.")).toBeVisible();
  await expect(reader.getByText("새로 더한 단락이다 투표")).toHaveCount(0);
});

test("③ 경고 초안 — [발행] 꺼짐 · 확인 필요 줄 · [경고 풀기] → 켜짐", async ({ page }) => {
  test.setTimeout(180_000);
  mode = "warn";
  const slug = await pressDraft();
  await openDesk(page, "ko");
  const row = page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"]`);
  await expect(row).toContainText("확인 필요: 전쟁");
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
  await page.getByTestId("para-add").first().click(); // 채우지 않은 빈 단락 → 저장 때 버려짐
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
