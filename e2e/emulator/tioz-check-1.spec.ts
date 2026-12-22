/**
 * TIOZ-CHECK-1(2026-12-22) — 노랑 검사에 TIOZ 사실 확인. 에뮬레이터 · 바깥 사이트를 부르지 않는다(가짜 AI 127.0.0.1:9313).
 * 왜: 공개 기사 20261221-d80ba3 — 차트 발표 14번 연속(= 7일)이 "2주 · 14주 · 14 Consecutive Weeks" 로 나갔고 노랑 0 이었다.
 *
 *   ① 통합(서버) — 사실 줄(draftSeed.facts)이 있는 초안 저장 → 노랑 지시문에 [TIOZ 사실 확인] · 사실 줄 → 노랑에 기간 줄
 *      → [발행](콜러블) → 번역 지시문 이름표 맨 앞에 대회 공식 이름(en · es) · 횟수와 기간 단위 줄
 *   ② E2E(화면) — 기간이 틀린 초안을 연다 → 노랑 줄 → [제안대로 고치기] → 본문 "7일" → [발행]
 *   ③ E2E(화면) — [그대로 두기] 한 번 → 글은 그대로 · 노랑 칸 사라짐
 *   ④ 사실 줄도 근거 글도 없는 옛 초안 → 노랑 지시문에 사실 확인 장이 없다
 *
 * 실서비스 기사는 건드리지 않는다. `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/tioz-check-1.spec.ts` 로만 돈다.
 */
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, fakeArticleTranslation, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
const SHOTS = "test-results-emulator/tioz-check-1";
mkdirSync(SHOTS, { recursive: true });
let ai: Server;

test.skip(!AI_ON, "노랑 검사 · 발행 번역이 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

const FACT_DAYS = '장기 1위: "ULINE DANCE" — 차트 발표 14번 연속 1위 = 7일(차트는 하루 2번 발표한다 · 발표 횟수는 주 · 달이 아니다)';
const FACT_NAME = '대회 공식 이름: 한국어 "러브 옵션" · 영어 "Love Options" · 스페인어 "Opciones de amor"';
const WRONG = "2주 연속";
const RIGHT = "7일 연속";
const REASON = "자료: 차트 발표 14번 연속 1위 = 7일 — 2주가 아니다.";

const seen = { proof: [] as string[], translate: [] as string[] };

/** 가짜 교정 기자 — 사실 확인 장과 "= 7일" 사실이 있고 글에 "2주 연속"이 있으면 그 자리를 노랑으로 낸다. */
function proofReply(prompt: string): string {
  if (!prompt.includes("[TIOZ 사실 확인]") || !prompt.includes("= 7일")) return JSON.stringify({ items: [] });
  const section = prompt.split("[검사할 판 · 한국어 (ko)]")[1] ?? "";
  const line = section.split("\n").find((l) => l.includes(WRONG));
  if (!line) return JSON.stringify({ items: [] });
  const field = line.slice(0, line.indexOf(":"));
  return JSON.stringify({ items: [{ lang: "ko", field, original: WRONG, suggestion: RIGHT, reason: REASON }] });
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
      let text: string;
      if (prompt.includes("교정 기자") || system.includes("교정 기자")) {
        seen.proof.push(prompt);
        text = proofReply(prompt);
      } else {
        const t = fakeArticleTranslation(prompt);
        if (t) seen.translate.push(prompt);
        text = t ?? JSON.stringify({ items: [] });
      }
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
  seen.proof.length = 0;
  seen.translate.length = 0;
  await resetEmulators();
  await seedCategories();
  // 대회 문서 — 발행 때 공식 이름을 읽는다. 진행 중(active)으로 만들면 개막 초안이 생기므로 마감 상태로 둔다.
  await db().collection("tournaments").doc("t-love").set({
    title: "러브 옵션",
    titleI18n: { ko: "러브 옵션", en: "Love Options", es: "Opciones de amor" },
    category: "KPOP",
    status: "closed",
    hostUid: ADMIN_UID,
    totalContestants: 48,
  });
});

const news = (slug: string) => db().collection("news").doc(slug);
type Item = { id: string; field: string; original: string; suggestion: string; reason: string; state: string };

/** 장기 1위 초안(한국어만) — 사실 줄이 있다. facts=false 면 사실 줄도 근거 글도 없는 옛 초안. */
async function seedDraft(slug: string, facts = true): Promise<void> {
  await news(slug).set({
    slug,
    status: "draft",
    template: "streak",
    origin: "event_streak",
    tournamentId: "t-love",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-21 09:00 KST", stats: [{ label: "엔트리", value: "48" }], tournamentId: "t-love" },
    ...(facts ? { draftSeed: { kind: "streak", data: "근거 데이터 (기준시각 2026-12-21 09:00 KST):\n  - 1위 ULINE DANCE Crown Score 700", facts: [FACT_NAME, FACT_DAYS] } } : {}),
    publishedAt: null,
    createdAt: Timestamp.fromMillis(Date.now() - 600_000),
    title: { ko: "ULINE DANCE, 러브 옵션 1위 지켜", en: "", es: "" },
    subhead: { ko: "", en: "", es: "" },
    body: {
      ko: [
        { type: "lead", text: `ULINE DANCE가 ${WRONG} 1위를 지켰습니다.` },
        { type: "closer", text: "마감까지 무대는 이어집니다." },
      ],
      en: [],
      es: [],
    },
  });
}
async function proofDone(slug: string): Promise<FirebaseFirestore.DocumentData> {
  let last: FirebaseFirestore.DocumentData = {};
  await expect
    .poll(async () => {
      last = (await news(slug).get()).data() ?? {};
      const text = { title: last.title, subhead: last.subhead, body: last.body };
      return JSON.stringify(last.checkedText) === JSON.stringify(text) && last.proofStatus === "done" && JSON.stringify(last.proofCheckedText?.ko) === JSON.stringify({ title: last.title?.ko, subhead: last.subhead?.ko, body: last.body?.ko });
    }, { timeout: 45_000 })
    .toBe(true);
  return last;
}
async function idToken(): Promise<string> {
  const custom = await adminApp().auth().createCustomToken(ADMIN_UID, { admin: true });
  const r = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-api-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return ((await r.json()) as { idToken: string }).idToken;
}
async function call<T>(name: string, data: unknown): Promise<T> {
  const r = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/asia-northeast3/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await idToken()}` },
    body: JSON.stringify({ data }),
  });
  return ((await r.json()) as { result: T }).result;
}
async function openDesk(page: Page, slug: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
  // 증거 캡처가 노랑 칸을 가리지 않게 동의 띠를 숨긴다(news10 시험과 같은 방법).
  await page.addStyleTag({ content: '[aria-label="Cookie consent"], .cb-reserve { display: none !important; }' });
}

test("① 통합 — 사실 줄 → 노랑 지시문 사실 확인 장 → 기간 노랑 → 발행 번역 이름표에 대회 공식 이름", async () => {
  test.setTimeout(180_000);
  const slug = "20261222-tioz01";
  await seedDraft(slug);
  const d = await proofDone(slug);
  // 노랑 지시문 — 사실 확인 장 · 사실 줄 · 근거 글
  const p = seen.proof.at(-1) ?? "";
  expect(p).toContain("[TIOZ 사실 확인]");
  expect(p).toContain(FACT_DAYS);
  expect(p).toContain(FACT_NAME);
  expect(p).toContain("1위 ULINE DANCE Crown Score 700");
  // 노랑에 기간 줄(근거 한 문장)
  const item = (d.proofItems as Item[]).find((i) => i.original === WRONG);
  expect(item).toMatchObject({ field: "body.0", suggestion: RIGHT, reason: REASON, state: "open" });
  // 노랑은 발행을 막지 않는다(D-168) — 콜러블로 발행 → 번역 지시문 이름표 맨 앞에 대회 이름 · 단위 줄
  expect(await call<{ outcome: string }>("publishNewsArticle", { slug })).toEqual({ outcome: "published" });
  expect(seen.translate).toHaveLength(2);
  const en = seen.translate.find((t) => t.includes("(en)로"))!;
  const es = seen.translate.find((t) => t.includes("(es)로"))!;
  expect(en).toContain("  - 러브 옵션 → Love Options");
  expect(es).toContain("  - 러브 옵션 → Opciones de amor");
  for (const t of [en, es]) expect(t).toContain("횟수와 기간의 단위를 바꾸지 않는다(발표 14회는 14주가 아니다)");
  expect((await news(slug).get()).get("status")).toBe("published");
});

test("② 화면 — 기간 노랑 → [제안대로 고치기] → 본문 7일 → 발행", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261222-tioz02";
  await seedDraft(slug);
  await proofDone(slug);
  await openDesk(page, slug);
  const row = page.locator('[data-testid="proof-item"]').filter({ has: page.getByTestId("proof-original").getByText(WRONG, { exact: true }) });
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId("proof-suggestion")).toHaveText(RIGHT);
  await expect(row.getByTestId("proof-reason")).toHaveText(REASON);
  await page.screenshot({ path: `${SHOTS}/02-yellow-period.png`, fullPage: true });

  await row.getByTestId("proof-fix").click();
  await expect.poll(async () => (await news(slug).get()).get("body.ko")[0].text, { timeout: 20_000 }).toBe(`ULINE DANCE가 ${RIGHT} 1위를 지켰습니다.`);
  await expect(page.getByTestId("edit-block").first()).toContainText(`${RIGHT} 1위`, { timeout: 20_000 });
  await expect(row).toHaveCount(0, { timeout: 30_000 });
  await proofDone(slug);
  await page.screenshot({ path: `${SHOTS}/02-fixed-7days.png`, fullPage: true });

  const btn = page.getByTestId("publish-article");
  await expect(btn).toBeEnabled({ timeout: 30_000 });
  await btn.click();
  await expect(page.getByText("발행되었습니다.")).toBeVisible({ timeout: 60_000 });
  const a = (await news(slug).get()).data()!;
  expect(a.status).toBe("published");
  expect(a.body.ko[0].text).toContain(RIGHT);
  await page.screenshot({ path: `${SHOTS}/02-published.png`, fullPage: true });
  await expectNoConsoleErrors(errors);
});

test("③ 화면 — [그대로 두기] 한 번 → 글은 그대로 · 노랑 칸 사라짐", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261222-tioz03";
  await seedDraft(slug);
  await proofDone(slug);
  await openDesk(page, slug);
  const row = page.locator('[data-testid="proof-item"]').filter({ has: page.getByTestId("proof-original").getByText(WRONG, { exact: true }) });
  await expect(row).toHaveCount(1);
  await row.getByTestId("proof-keep").click();
  await expect.poll(async () => ((await news(slug).get()).get("proofItems") as Item[]).find((i) => i.original === WRONG)?.state, { timeout: 20_000 }).toBe("kept");
  await expect(row).toHaveCount(0, { timeout: 30_000 });
  expect((await news(slug).get()).get("body.ko")[0].text).toContain(WRONG);
  await page.screenshot({ path: `${SHOTS}/03-kept.png`, fullPage: true });
  await expectNoConsoleErrors(errors);
});

test("④ 사실 줄도 근거 글도 없는 옛 초안 — 사실 확인 장 없음 · 기간 노랑 없음", async () => {
  test.setTimeout(120_000);
  const slug = "20261222-tioz04";
  await seedDraft(slug, false);
  const d = await proofDone(slug);
  const p = seen.proof.at(-1) ?? "";
  expect(p).toContain("교정 기자");
  expect(p).not.toContain("[TIOZ 사실 확인]");
  expect((d.proofItems as Item[]).some((i) => i.original === WRONG)).toBe(false);
});
