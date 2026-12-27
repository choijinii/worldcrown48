/**
 * TIOZ-CHECK-2(2026-12-22) — [다시 발행] 번역이 틀린 직전 판을 베끼는 문제 · 영어 · 스페인어만 고친 글이 다시 번역되는 문제.
 * 에뮬레이터 · 바깥 사이트를 부르지 않는다(가짜 AI 127.0.0.1:9313).
 * 왜: 공개 기사 20261221-d80ba3 —
 *   (가) 한국어를 "일주일 동안"으로 고쳐 [다시 발행]했는데 영어 · 스페인어가 직전 판의 "14 Consecutive Weeks" · 'Love Conditions' 를 베꼈다
 *       (직전 판 글 전체가 번역 지시문에 실렸다).
 *   (나) 영어 글과 영어 그림 설명 줄만 고쳐 [다시 발행]했는데 번역이 다시 돌아 고친 영어("in the tournament")가 바뀌었다
 *       (편집기가 그림을 세 판에 맞추며 한국어 그림의 highlight:false 를 뺐고, 서버가 "한국어가 바뀌었다"로 읽었다).
 *
 *   ①-1 E2E — 영어 글만 고침 → [저장] → [다시 발행] → 고친 글자 그대로 · 번역 0번
 *   ①-2 E2E — 영어 글 + 영어 그림 설명 줄([넣기]) 고침 → [저장] → [다시 발행] → 고친 글자 그대로 · 번역 0번
 *   ②  E2E + 통합 — 틀린 영어 판이 있는 발행 기사 → 한국어 고침 → [저장] → [다시 발행] → 번역 지시문에 직전 판 문장 없음 ·
 *      이름 철자만 · 공식 이름표 → 영어 · 스페인어 지면에 새 글
 *
 * 실서비스 기사는 건드리지 않는다. `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/tioz-check-2.spec.ts` 로만 돈다.
 */
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_UID, clickRepublish, collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, fakeArticleTranslation, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
const SHOTS = "test-results-emulator/tioz-check-2";
mkdirSync(SHOTS, { recursive: true });
let ai: Server;

test.skip(!AI_ON, "[다시 발행] 번역이 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

const seen = { translate: [] as string[] };

test.beforeAll(async () => {
  if (!AI_ON) return;
  ai = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const j = JSON.parse(body || "{}") as { messages?: { content: string }[] };
      const prompt = j.messages?.map((m) => m.content).join("\n") ?? "";
      const t = fakeArticleTranslation(prompt);
      if (t) seen.translate.push(prompt);
      const text = t ?? JSON.stringify({ items: [] });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "claude-haiku-4-5", content: [{ type: "text", text }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }));
    });
  });
  await new Promise<void>((r) => ai.listen(AI_PORT, "127.0.0.1", r));
});
test.afterAll(async () => {
  if (ai) await new Promise<void>((r) => ai.close(() => r()));
});
test.beforeEach(async () => {
  seen.translate.length = 0;
  await resetEmulators();
  await seedCategories();
  await db().collection("tournaments").doc("t-love").set({
    title: "연애의 조건 커버 댄스",
    titleI18n: { ko: "베스티 '연애의 조건' 커버 댄스 최강전 48", en: "BESTIE 'Love Options' Cover Dance Championship 48", es: "Campeonato de Cover Dance 'Love Options' de BESTIE 48" },
    category: "KPOP",
    status: "closed",
    hostUid: ADMIN_UID,
    totalContestants: 48,
  });
});

const news = (slug: string) => db().collection("news").doc(slug);
const revision = (slug: string) => db().collection("news_revisions").doc(slug);
type Block = Record<string, unknown>;
type Lang = "ko" | "en" | "es";

const fig = (l: Lang): Block => ({
  type: "infographic",
  chart: "bar",
  title: { ko: "상위 2개 엔트리", en: "Top 2 Entries", es: "Las 2 primeras entradas" }[l],
  desc: { ko: "대회 전체 참여 25번", en: "25 total Match participations in tournament", es: "25 participaciones en total" }[l],
  // 실서비스 그림처럼 강조하지 않은 줄에 highlight:false 를 적어 둔다 — 편집기가 [넣기] 때 이 칸을 뺀다.
  items: [
    { label: "ULINE DANCE", value: 482, highlight: true },
    { label: "ariscool", value: 463, highlight: false },
  ],
});
const KO: Block[] = [
  { type: "lead", text: "2주가 넘는 기간 동안 ULINE DANCE가 1위를 지켰습니다. 김선태도 응원했습니다." },
  fig("ko"),
  { type: "closer", text: "ULINE DANCE는 Crown Score 482, ariscool은 463입니다." },
];
/** 틀린 직전 판 — 실서비스 20261221-d80ba3 의 옛 영어 · 스페인어처럼 기간이 주(weeks)로 · 곡 이름이 뜻으로 옮겨져 있다. */
const EN: Block[] = [
  { type: "lead", text: "For over two weeks, ULINE DANCE held No. 1 in BESTIE's 'Love Conditions' Tournament. Kim Sun-tae cheered too." },
  fig("en"),
  { type: "closer", text: "ULINE DANCE has a Crown Score of 482 and ariscool 463." },
];
const ES: Block[] = [
  { type: "lead", text: "Durante más de dos semanas, ULINE DANCE fue n.º 1 en 'Condiciones del amor'. Kim Sun-tae también animó." },
  fig("es"),
  { type: "closer", text: "ULINE DANCE tiene un Crown Score de 482 y ariscool 463." },
];
const TITLE = { ko: "14회 연속 1위, ULINE DANCE", en: "14 Consecutive Weeks at No. 1, ULINE DANCE", es: "14 semanas consecutivas en el n.º 1" };

/** 발행된 기사 — 마지막 번역 기록(translatedKo)이 지금 한국어와 같다. 검사 끝난 상태(빨강 0 · 노랑 0). */
async function seedPublished(slug: string): Promise<void> {
  const text = { title: TITLE, subhead: { ko: "", en: "", es: "" }, body: { ko: KO, en: EN, es: ES } };
  const lang = (l: Lang) => ({ title: TITLE[l], subhead: "", body: text.body[l] });
  await news(slug).set({
    slug,
    status: "published",
    template: "streak",
    origin: "event_streak",
    tournamentId: "t-love",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-21 09:00 KST", stats: [{ label: "엔트리", value: "48" }], tournamentId: "t-love" },
    checkWarnings: [],
    checkBlocked: false,
    proofItems: [],
    proofBlocked: false,
    proofStatus: "done",
    publishedAt: Timestamp.fromMillis(Date.now() - 3_600_000),
    createdAt: Timestamp.fromMillis(Date.now() - 7_200_000),
    ...text,
    translatedKo: { title: TITLE.ko, subhead: "", body: KO },
    checkedText: text,
    proofCheckedText: { ko: lang("ko"), en: lang("en"), es: lang("es") },
  });
}

async function openDesk(page: Page, slug: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.addStyleTag({ content: '[aria-label="Cookie consent"], .cb-reserve, header.wc-nav { display: none !important; }' });
  await expect(page.getByTestId("draft-queue-row").first()).toBeVisible({ timeout: 30_000 });
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug} · published`)).toBeVisible();
}
const blockAt = (page: Page, i: number) => page.getByTestId("editor-paper").getByTestId("edit-block").nth(i);
async function save(page: Page): Promise<void> {
  await page.getByTestId("save-article").click();
  await expect(page.getByText("저장되었습니다.")).toBeVisible();
}
/** 고친 판 검사가 지금 글에 대해 끝나 [다시 발행]이 켜질 때까지. */
async function revisionReady(page: Page, slug: string): Promise<void> {
  await expect
    .poll(async () => {
      const s = await revision(slug).get();
      if (!s.exists) return false;
      const r = s.data()!;
      return JSON.stringify(r.checkedText) === JSON.stringify({ title: r.title, subhead: r.subhead, body: r.body });
    }, { timeout: 45_000 })
    .toBe(true);
  const r = (await revision(slug).get()).data()!;
  expect(r.checkBlocked, JSON.stringify(r.checkWarnings)).toBe(false);
  expect(r.proofBlocked === true).toBe(false);
  await expect(page.getByTestId("republish-article")).toBeEnabled({ timeout: 30_000 });
}
async function republished(slug: string): Promise<FirebaseFirestore.DocumentData> {
  await expect.poll(async () => (await revision(slug).get()).exists, { timeout: 30_000 }).toBe(false);
  return (await news(slug).get()).data()!;
}

const EN_LEAD = "For seven days, ULINE DANCE held No. 1 in the tournament. Kim Sun-tae cheered too.";
const EN_DESC = "25 completed runs in the tournament";

for (const withFigure of [false, true]) {
  test(`①-${withFigure ? 2 : 1} 영어 글${withFigure ? " + 영어 그림 설명 줄" : "만"} 고침 → [다시 발행] → 고친 글자 그대로 · 번역 0번`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    const slug = withFigure ? "20261222-c2fig" : "20261222-c2txt";
    await seedPublished(slug);
    await openDesk(page, slug);
    await page.getByTestId("lang-tab-en").click();
    await blockAt(page, 0).getByTestId("edit-block-text").fill(EN_LEAD);
    if (withFigure) {
      await blockAt(page, 1).getByTestId("edit-figure").click();
      const form = page.getByTestId("figure-form");
      await form.getByTestId("figure-desc").fill(EN_DESC);
      await form.getByTestId("insert-do").click();
      await expect(blockAt(page, 1).getByTestId("article-infographic")).toContainText(EN_DESC);
    }
    await save(page);
    await revisionReady(page, slug);
    const rev = (await revision(slug).get()).data()!;
    if (withFigure) {
      // 편집기가 그림을 세 판에 맞추며 한국어 그림의 highlight:false 를 뺀다 — 뜻은 같다(이번 고침은 서버 비교만).
      expect((rev.body.ko[1] as { items: Block[] }).items[1]).not.toHaveProperty("highlight");
    }
    await page.screenshot({ path: `${SHOTS}/01-${withFigure ? "fig" : "txt"}-before-republish.png`, fullPage: true });
    await clickRepublish(page);
    const after = await republished(slug);
    expect(seen.translate).toHaveLength(0);
    expect(after.body.en[0].text).toBe(EN_LEAD);
    if (withFigure) expect(after.body.en[1].desc).toBe(EN_DESC);
    else expect(after.body.en[1].desc).toBe(fig("en").desc);
    expect(after.body.es).toEqual(ES.map((b) => (b.type === "infographic" ? { ...b, items: after.body.es[1].items } : b)));
    expect(after.title.ko).toBe(TITLE.ko);
    await page.goto(`/news/${slug}?lang=en`);
    await expect(page.getByTestId("article-card")).toContainText("in the tournament", { timeout: 30_000 });
    if (withFigure) await expect(page.getByTestId("article-infographic")).toContainText(EN_DESC);
    await page.screenshot({ path: `${SHOTS}/01-${withFigure ? "fig" : "txt"}-public-en.png`, fullPage: true });
    await expectNoConsoleErrors(errors);
  });
}

test("② 틀린 영어 판이 있는 발행 기사 → 한국어 고침 → [다시 발행] → 지시문에 직전 판 문장 없음 · 이름 철자만 → 영어 · 스페인어 지면에 새 글", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261222-c2ko";
  await seedPublished(slug);
  await openDesk(page, slug);
  const KO_LEAD = "일주일 동안 ULINE DANCE가 1위를 지켰습니다. 김선태도 응원했습니다.";
  await blockAt(page, 0).getByTestId("edit-block-text").fill(KO_LEAD);
  await save(page);
  await revisionReady(page, slug);
  await clickRepublish(page);
  const after = await republished(slug);

  // 통합 — 번역에 준 재료(영어 · 스페인어 한 번씩)
  expect(seen.translate).toHaveLength(2);
  for (const p of seen.translate) {
    for (const old of ["For over two weeks", "14 Consecutive Weeks", "Love Conditions", "más de dos semanas", "14 semanas", "Condiciones del amor", "ULINE DANCE has a Crown Score", "ULINE DANCE tiene un Crown Score"]) {
      expect(p, old).not.toContain(old);
    }
    expect(p).toContain("직전 판에 쓰인 이름 철자");
    expect(p).toContain("Kim Sun-tae");
  }
  const en = seen.translate.find((p) => p.includes("(en)로"))!;
  const es = seen.translate.find((p) => p.includes("(es)로"))!;
  expect(en).toContain("  - 베스티 '연애의 조건' 커버 댄스 최강전 48 → BESTIE 'Love Options' Cover Dance Championship 48");
  expect(es).toContain("  - 베스티 '연애의 조건' 커버 댄스 최강전 48 → Campeonato de Cover Dance 'Love Options' de BESTIE 48");

  // 지면 — 새 한국어를 옮긴 글
  expect(after.body.en[0].text).toBe(`EN:${KO_LEAD}`);
  expect(after.body.es[0].text).toBe(`ES:${KO_LEAD}`);
  expect(after.translatedKo.body[0].text).toBe(KO_LEAD);
  for (const l of ["en", "es"] as const) {
    await page.goto(`/news/${slug}?lang=${l}`);
    await expect(page.getByTestId("article-card")).toContainText(`${l.toUpperCase()}:${KO_LEAD}`, { timeout: 30_000 });
    await expect(page.getByTestId("article-card")).not.toContainText(l === "en" ? "two weeks" : "dos semanas");
    await page.screenshot({ path: `${SHOTS}/02-public-${l}.png`, fullPage: true });
  }
  await expectNoConsoleErrors(errors);
});
