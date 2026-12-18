/**
 * NEWS-4 PR 4b — 뉴스데스크 문서 편집기 화면 (원장 D-137 · 캔버스 ④ · 지시서 v1.1 §3 PR 4 · §11 E2E).
 * 에뮬레이터 · 바깥 사이트를 부르지 않는다(가짜 AI 127.0.0.1:9313). 1440 · 390 두 폭.
 *
 *   ① 화면 — 머리(오늘 자동 초안 n / 한도) · 거름 8개 · 카드의 빨강 n · 노랑 n · 대기함 칸 안에서만 스크롤 · 보관함
 *            지면(꼬리표 리드 · 훅 / 데이터 / 둘째 그림 / 킥 / 클로저 · 첫 그림 · 셋째 그림 안내 · 배너 자리 · 꼬리)
 *            노랑은 걸린 문단 바로 아래 · TIO 답은 고칠 점 입력 칸 위 · 출처와 근거 스냅샷은 그대로
 *            Enter = 새 문단 · 노랑 처리 뒤 [발행] 켜짐(누르지 않는다)
 *   ② [템플릿 다시 적용] — 도는 동안 지면 잠금 · 3/3 이 되면 꺼짐(4번째는 누를 수 없다)
 *   ③ 옛 "초안 생성" 칸이 없다 · 옛 콜러블(generateNewsDraft)은 없는 함수
 *
 * [발행] · [다시 발행]은 누르지 않는다(대표만) — 켜짐 · 꺼짐과 글자만 본다.
 * `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news4-pr4b-doc-editor.spec.ts` 로만 돈다(다시 적용이 AI 를 부른다).
 */
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, expectNoForbiddenWords, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
const SHOTS = "test-results-emulator/news4-pr4b";
mkdirSync(SHOTS, { recursive: true });
let ai: Server;

test.skip(!AI_ON, "[템플릿 다시 적용]이 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

function reply(prompt: string, system: string): string {
  if (prompt.includes("교정 기자") || system.includes("교정 기자")) return JSON.stringify({ items: [] });
  if (/번역/.test(prompt) && /\((en|es)\)/.test(prompt)) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({ title: `T-${l}`, subhead: `S-${l}`, body: [{ type: "lead", text: `fans ${l}` }, { type: "closer", text: `c-${l}` }] });
  }
  return JSON.stringify({ title: "다시 쓴 제목", subhead: "다시 쓴 부제", blocks: [{ type: "lead", text: "팬들이 다시 모였다." }, { type: "closer", text: "무대는 이어진다." }] });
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
      const send = () => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [{ type: "text", text: reply(prompt, system) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }));
      };
      // 다시 적용은 조금 늦게 답한다 — 도는 동안 지면이 잠기는 것을 화면에서 볼 수 있게.
      if (prompt.includes("[템플릿 다시 적용]")) setTimeout(send, 2500);
      else send();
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
const FIG: Block = { type: "infographic", chart: "bar", title: "Crown Score", items: [{ label: "A", value: 812, highlight: true }, { label: "B", value: 640 }] };
const body3 = (ko: Block[], en: Block[], es: Block[]) => ({ ko, en, es });
const MAIN_BODY = body3(
  [
    { type: "lead", text: "독립 이후 처음 여는 창구에 어떤 이야기가 담길까." },
    { type: "paragraph", text: "채널은 지난 4일 열렸고 공식창구로 쓰인다." },
    FIG,
    { type: "paragraph", text: "티저가 먼저 공개됐다." },
    { type: "paragraph", text: "눈여겨볼 대목은 과정을 먼저 보여 준다는 점이다." },
    { type: "closer", text: "이야기는 이제 쌓이기 시작한다." },
  ],
  [
    { type: "lead", text: "What will the first channel hold?" },
    { type: "paragraph", text: "The channel opened on the 4th." },
    FIG,
    { type: "paragraph", text: "A teaser came first." },
    { type: "paragraph", text: "It shows the process first." },
    { type: "closer", text: "The story starts to build." },
  ],
  [
    { type: "lead", text: "¿Qué tendrá el primer canal?" },
    { type: "paragraph", text: "El canal abrió el día 4." },
    FIG,
    { type: "paragraph", text: "Primero llegó un adelanto." },
    { type: "paragraph", text: "Muestra primero el proceso." },
    { type: "closer", text: "La historia empieza a crecer." },
  ],
);
const Y = { id: "ko|body.1|공식창구|공식 창구", lang: "ko", field: "body.1", original: "공식창구", suggestion: "공식 창구", reason: "띄어쓰기", state: "open" };
const RED = { rule: "banned_word", lang: "ko", field: "body.0", match: "창구" };

/** 검사가 끝난 기사 한 건 — 서버가 다시 검사하지 않도록 검사한 글을 지금 글과 같게 심는다. */
async function seed(slug: string, over: Record<string, unknown> = {}, minutesAgo = 0): Promise<void> {
  const text = {
    title: (over.title as object) ?? { ko: `시험 기사 ${slug}`, en: `Test ${slug}`, es: `Prueba ${slug}` },
    subhead: (over.subhead as object) ?? { ko: "", en: "", es: "" },
    body: (over.body as { ko: Block[]; en: Block[]; es: Block[] }) ?? body3([{ type: "lead", text: "리드." }], [{ type: "lead", text: "Lead." }], [{ type: "lead", text: "Entrada." }]),
  };
  const lang = (l: "ko" | "en" | "es") => ({ title: (text.title as Record<string, string>)[l], subhead: (text.subhead as Record<string, string>)[l], body: text.body[l] });
  await news(slug).set({
    slug,
    status: "draft",
    template: "open",
    origin: "event_open",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "", stats: [] },
    checkWarnings: [],
    checkBlocked: false,
    proofItems: [],
    proofBlocked: false,
    proofStatus: "done",
    publishedAt: null,
    createdAt: Timestamp.fromMillis(Date.now() - minutesAgo * 60_000),
    ...over,
    ...text,
    checkedText: text,
    proofCheckedText: { ko: lang("ko"), en: lang("en"), es: lang("es") },
  });
}

const MAIN = "20261212-n4bmain";
async function seedDesk(): Promise<void> {
  await seed(MAIN, {
    template: "column",
    origin: "cron_press",
    category: "kpop",
    title: { ko: "공식 채널 열고 첫 다큐 공개", en: "Official channel opens", es: "Se abre el canal oficial" },
    subhead: { ko: "본편은 7일 오후 공개", en: "Main film on the 7th", es: "El 7 llega la película" },
    body: MAIN_BODY,
    sources: [
      { outlet: "뉴시스", title: "공식 채널 개설", url: "https://news.example.com/a" },
      { outlet: "OSEN", title: "첫 다큐 공개", url: "https://news.example.com/b" },
    ],
    evidence: { asOf: "2026-12-12 09:00 KST", stats: [{ label: "웹 검색", value: "4" }, { label: "비용(USD)", value: "0.0508" }] },
    rewriteCount: 1,
    rewriteReply: "마지막 문단에 채널 이름을 넣어 고쳤습니다.",
    proofItems: [Y],
    proofBlocked: true,
    checkWarnings: [RED],
    clearedWarnings: [RED],
    templateApplyCount: 1,
  });
  // 대기함을 넘치게 — 분류마다 몇 건씩(거름 8개가 모두 걸러 낸다) + 버린 것 2건.
  const kinds: [string, string, string][] = [
    ["open", "open", "event_open"],
    ["chart", "result", "cron_result"],
    ["weekly", "weekly", "cron_weekly"],
    ["issue", "streak", "cron_streak"],
    ["edit", "editorial", "manual_planned"],
    ["feat", "feature", "manual_planned"],
    ["world", "column", "cron_press"],
  ];
  let n = 0;
  for (const [key, template, origin] of kinds) {
    for (const i of [1, 2]) {
      n += 1;
      await seed(`20261211-${key}${i}`, { template, origin, ...(origin === "cron_press" ? { category: "kpop" } : {}) }, n);
    }
  }
  await seed("20261210-gone1", { status: "archived" }, 100);
  await seed("20261210-gone2", { status: "archived" }, 101);
}

async function openDesk(page: Page, slug?: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("draft-queue-row").first()).toBeVisible({ timeout: 30_000 });
  if (!slug) return;
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
}
const top = async (page: Page, testId: string) => (await page.getByTestId(testId).first().boundingBox())!.y;

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 화면 — 머리 · 대기함 · 지면 · TIO 답 위치 · 노랑 처리 뒤 [발행] 켜짐 (${vp.name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    await seedDesk();
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page);

    // 머리 — 오늘 자동 초안 n / 한도 · 이번 달 금액. 옛 "초안 생성" 칸은 없다.
    await expect(page.getByTestId("auto-today")).toHaveText("오늘 자동 초안 0 / 10");
    await expect(page.getByTestId("press-usage")).toHaveText(/^\$\d+\.\d\d \/ \$\d+\.\d\d$/);
    await expect(page.getByTestId("generate-draft")).toHaveCount(0);
    await expect(page.getByTestId("press-category")).toHaveCount(0);

    // 대기함 — 거름 8개 · 버린 것은 보통 목록에 없다 · 보관함 n
    const filters = page.locator('[data-testid^="queue-filter-"]');
    await expect(filters).toHaveText(["전체", "개막", "마감과 최종 차트", "주간 차트", "이슈 (장기 1위 · 독주)", "사설", "기획", "외신"]);
    await expect(page.getByTestId("draft-queue-row")).toHaveCount(15);
    await expect(page.getByTestId("queue-count")).toHaveText("15건");
    await expect(page.getByTestId("queue-archive")).toHaveText("보관함 2");
    await expect(page.locator('[data-testid="draft-queue-row"][data-slug="20261210-gone1"]')).toHaveCount(0);
    const mainRow = page.locator(`[data-testid="draft-queue-row"][data-slug="${MAIN}"]`);
    await expect(mainRow.getByTestId("queue-red")).toHaveText("빨강 0");
    await expect(mainRow.getByTestId("queue-yellow")).toHaveText("노랑 1");
    // 분야 글자 = 홈 분야 탭 · 기사 머리 줄과 같은 글자(id "kpop" 이 아니라 "K-POP")
    await expect(mainRow.getByTestId("queue-area")).toHaveText("· K-POP");
    await expect(mainRow.getByTestId("queue-section")).toHaveText("외신");

    // 대기함 칸 안에서만 스크롤 — 목록을 내려도 페이지는 그대로
    const list = page.getByTestId("queue-list");
    const before = await page.evaluate(() => window.scrollY);
    const sc = await list.evaluate((el) => {
      el.scrollTop = 200;
      return { top: el.scrollTop, over: getComputedStyle(el).overflowY, tall: el.scrollHeight > el.clientHeight };
    });
    expect(sc.over).toBe("auto");
    expect(sc.tall).toBe(true);
    expect(sc.top).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await list.evaluate((el) => (el.scrollTop = 0));

    for (const [f, count] of [["open", 2], ["chart", 2], ["weekly", 2], ["issue", 2], ["editorial", 2], ["feature", 2], ["world", 3]] as const) {
      await page.getByTestId(`queue-filter-${f}`).click();
      await expect(page.getByTestId("draft-queue-row")).toHaveCount(count);
    }
    await page.getByTestId("queue-filter-all").click();
    await page.getByTestId("queue-archive").click();
    await expect(page.getByTestId("draft-queue-row")).toHaveCount(2);
    await page.getByTestId("queue-archive").click();
    await expect(page.getByTestId("draft-queue-row")).toHaveCount(15);

    // 지면
    await mainRow.getByTestId("draft-queue-item").click();
    await expect(page.getByText(`편집기 · ${MAIN}`)).toBeVisible();
    await expect(page.getByTestId("template-name")).toHaveText("템플릿: 외신 종합");
    await expect(page.getByTestId("article-kicker")).toHaveText(/^K-POP · WORLD PRESS · \d\d\.\d\d \d\d:\d\d$/);
    await expect(page.getByTestId("reapply-template")).toHaveText("템플릿 다시 적용 1/3");
    await expect(page.getByTestId("edit-hint")).toHaveText("글은 그 자리에서 고칩니다 · Enter = 새 문단");
    const paper = page.getByTestId("editor-paper");
    await expect(paper.getByTestId("edit-title")).toHaveValue("공식 채널 열고 첫 다큐 공개");
    await expect(paper.getByTestId("edit-subhead")).toHaveValue("본편은 7일 오후 공개");
    await expect(paper.getByTestId("press-photo-box")).toContainText("첫 그림");
    await expect(paper.getByTestId("press-photo-choose")).toHaveText("사진 고르기");
    await expect(paper.getByTestId("press-photo-change")).toHaveCount(0); // NEWS-11 — [사진 바꾸기] 없앰
    await expect(paper.getByTestId("press-photo-upload")).toHaveText("사진 직접 넣기");
    await expect(paper.getByTestId("edit-block")).toHaveCount(6);
    expect(await paper.getByTestId("block-tag").evaluateAll((els) => els.map((e) => e.getAttribute("data-tag")))).toEqual(["lead", "data", "second", "kick", "closer"]);
    await expect(paper.getByTestId("block-tag").nth(0)).toHaveText("리드 · 훅");
    await expect(paper.getByTestId("block-tag").nth(1)).toHaveText("데이터");
    await expect(paper.getByTestId("block-tag").nth(2)).toHaveText(/둘째 그림\s*인포그래픽/);
    await expect(paper.getByTestId("block-tag").nth(3)).toHaveText("킥");
    await expect(paper.getByTestId("block-tag").nth(4)).toHaveText("클로저");
    // 둘째 그림 = 코드가 그린 그림 · 글 칸 없음
    const fig = paper.getByTestId("edit-block").nth(2);
    await expect(fig.getByTestId("article-infographic")).toBeVisible();
    await expect(fig.getByTestId("edit-block-text")).toHaveCount(0);
    await expect(fig).toContainText("그림 속 숫자도 발행 전 검사를 거칩니다 · 글자는 3언어 자동");
    await expect(paper.getByTestId("figure-third-none")).toHaveText("셋째 그림(인포그래픽 2)은 데이터가 많을 때만 생깁니다 — 이 기사는 없음");
    await expect(paper.getByTestId("banner-mark")).toBeVisible();
    await expect(paper.getByTestId("paper-sources")).toHaveText("출처: 뉴시스 · OSEN");
    await expect(paper.getByTestId("ai-report")).toBeVisible();

    // 노랑은 걸린 문단(둘째 조각) 바로 아래 — 그 문단과 다음 조각 사이
    const proof = paper.getByTestId("proof-item");
    await expect(proof).toHaveCount(1);
    await expect(proof).toHaveAttribute("data-proof-field", "body.1");
    const box = async (i: number) => (await paper.getByTestId("edit-block").nth(i).boundingBox())!;
    const py = (await proof.boundingBox())!.y;
    expect(py).toBeGreaterThanOrEqual((await box(1)).y + (await box(1)).height - 12);
    expect(py).toBeLessThan((await box(2)).y);

    // [발행] — 노랑이 남아도 켜짐(NEWS-10 · D-168 — 글자는 남은 노랑 수를 그대로 보인다)
    await expect(page.getByTestId("publish-article")).toHaveText("발행 — 노랑 1 남음");
    await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });

    // 아래 칸 차례: 다시 쓰기 n/2 → TIO 답 → 안내 한 줄 → 고칠 점 입력 칸 → [다시 쓰기] → 출처 → 근거 스냅샷
    await expect(page.getByTestId("rewrite-count")).toHaveText("다시 쓰기 1/2");
    await expect(page.getByTestId("rewrite-reply")).toContainText(/TIO 답 · \d\d\.\d\d \d\d:\d\d/);
    await expect(page.getByTestId("rewrite-reply-text")).toHaveText("마지막 문단에 채널 이름을 넣어 고쳤습니다.");
    await expect(page.getByTestId("rewrite-text-only")).toHaveText("글이 아닌 요청(사진 자리 · 지면 배치)은 다시 쓰기로 할 수 없습니다 — 위 사진 · 그림 칸에서 바꿔 주세요.");
    const order = ["editor-paper", "rewrite-count", "rewrite-reply", "rewrite-text-only", "rewrite-note", "rewrite-draft", "sources-panel", "evidence-panel"];
    const ys: number[] = [];
    for (const id of order) ys.push(await top(page, id));
    expect(ys, order.join(" → ")).toEqual([...ys].sort((a, b) => a - b));
    await expect(page.getByTestId("sources-panel")).toContainText("TIO가 읽은 출처");
    await expect(page.getByTestId("sources-panel").locator("li")).toHaveCount(2);
    await expect(page.getByTestId("evidence-panel")).toContainText("웹 검색");
    await expect(page.getByTestId("evidence-panel")).toContainText("0.0508");

    await page.screenshot({ path: `${SHOTS}/desk-${vp.name}.png`, fullPage: true });

    // Enter = 새 문단(세 언어에 같은 자리) → − 로 되돌린다
    const data = paper.getByTestId("edit-block-text").nth(1);
    await data.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
    await page.keyboard.press("Enter");
    await expect(paper.getByTestId("edit-block")).toHaveCount(7);
    await page.keyboard.type("새 문단");
    await expect(paper.getByTestId("edit-block-text").nth(2)).toHaveValue("새 문단");
    await expect(page.getByTestId("publish-article")).toBeDisabled();
    // NEWS-10 — 초안의 EN 탭은 안내 한 줄만(번역은 발행 때)
    await page.getByTestId("lang-tab-en").click();
    await expect(page.getByTestId("translate-on-publish-note")).toHaveText("발행할 때 한국어 최종본으로 번역됩니다");
    await page.getByTestId("lang-tab-ko").click();
    await paper.getByTestId("edit-block").nth(2).getByTestId("para-remove").click();
    await expect(paper.getByTestId("edit-block")).toHaveCount(6);

    // 노랑 처리 뒤 글자가 "발행"으로 — 누르지 않는다
    await proof.getByTestId("proof-keep").click();
    await expect(paper.getByTestId("proof-item")).toHaveCount(0);
    await expect(page.getByTestId("publish-article")).toHaveText("발행");
    await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
    await expect(mainRow.getByTestId("queue-yellow")).toHaveText("노랑 0");
    expect((await news(MAIN).get()).get("status")).toBe("draft");

    await page.screenshot({ path: `${SHOTS}/desk-ready-${vp.name}.png`, fullPage: true });
    await expectNoForbiddenWords(page);
    await expectNoConsoleErrors(errors);
  });

  test(`② [템플릿 다시 적용] — 도는 동안 잠금 · 3/3 이 되면 꺼짐 (${vp.name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const slug = `20261212-re${vp.name.padStart(4, "0")}`;
    await seed(slug, { templateApplyCount: 2, draftSeed: { kind: "open", data: "대회 이름: 시험 무대" }, evidence: { asOf: "2026-12-12 09:00 KST", stats: [{ label: "엔트리", value: "48" }] } });
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);

    const btn = page.getByTestId("reapply-template");
    await expect(btn).toHaveText("템플릿 다시 적용 2/3");
    await expect(btn).toBeEnabled();
    // 저장 안 한 고침이 있으면 꺼진다(덮이지 않게) — 되돌리면 켜진다
    await page.getByTestId("edit-title").fill("손으로 고친 제목");
    await expect(btn).toBeDisabled();
    await page.getByTestId("edit-title").fill(`시험 기사 ${slug}`);
    await expect(btn).toBeEnabled();

    await btn.click();
    await expect(page.getByTestId("editor-lock")).toHaveAttribute("data-locked", "1");
    await expect(page.getByTestId("edit-title")).toBeDisabled();
    await page.screenshot({ path: `${SHOTS}/reapply-locked-${vp.name}.png`, fullPage: true });

    await expect(page.getByTestId("edit-title")).toHaveValue("다시 쓴 제목", { timeout: 60_000 });
    await expect(page.getByTestId("editor-lock")).toHaveAttribute("data-locked", "0");
    await expect(btn).toHaveText("템플릿 다시 적용 3/3");
    await expect(btn).toBeDisabled();
    expect((await news(slug).get()).get("templateApplyCount")).toBe(3);
    // 근거 스냅샷은 그대로 남는다
    await expect(page.getByTestId("evidence-panel")).toContainText("엔트리");
    await page.screenshot({ path: `${SHOTS}/reapply-done-${vp.name}.png`, fullPage: true });
  });
}

test("③ 옛 손 생성 콜러블(generateNewsDraft)은 없는 함수다", async () => {
  const custom = await adminApp().auth().createCustomToken(ADMIN_UID, { admin: true });
  const s = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-api-key", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  const { idToken } = (await s.json()) as { idToken: string };
  const r = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/asia-northeast3/generateNewsDraft`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ data: { template: "weekly", sourceLang: "ko" } }),
  });
  expect(r.status).toBe(404);
  expect((await db().collection("news").get()).size).toBe(0);
});
