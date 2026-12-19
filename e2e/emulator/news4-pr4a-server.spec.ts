/**
 * NEWS-4 PR 4a(원장 D-137) — 뉴스데스크 문서 편집기의 서버 쪽 E2E (에뮬레이터 · AI 가짜 127.0.0.1:9313 · 바깥 사이트를 부르지 않는다).
 * 화면(문서 편집기 · 머리의 "오늘 자동 초안 n / 10" · [템플릿 다시 적용] 단추)은 PR 4b 가 이 서버 위에 올린다.
 *
 *   ① 대회 11개가 한꺼번에 열리면 개막 초안은 10건만 · 1건은 대기 줄에 선다 · 초안에 처음 재료(draftSeed)가 남는다
 *   ② [템플릿 다시 적용] — 같은 초안의 글만 바뀐다(새 초안 없음 · 하루 한도에 세지 않음) · 3번까지 · 4번째는 AI 를 부르기 전에 거절
 *   ③ 그림 조각의 숫자가 글에 없으면 발행이 막힌다(checkBlocked · wrong_number) · 글에 그 숫자를 쓰면 풀린다
 *   ④ 설정 — 하루 한도를 바꾼다(이유 필수 · 기록) · 한도가 차면 사설 [초안 만들기]는 대기 줄에 선다
 *   ⑤ 지금 편집기에서 그림 조각이 든 초안을 열어 글을 고치고 저장해도 그림 조각은 그대로다(1440 · 390)
 * [발행] · [다시 발행]은 누르지 않는다.
 *
 * `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news4-pr4a-server.spec.ts` 로만 돈다(개막 초안이 AI 를 부른다).
 */
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, db, dismissConsent, resetEmulators, seedCategories, seedVideoTournament, signInAsAdmin } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
const SHOTS = "test-results-emulator/news4-pr4a";
mkdirSync(SHOTS, { recursive: true });
let ai: Server;
const prompts: string[] = [];
let reapplied = 0;

test.skip(!AI_ON, "개막 초안 · 다시 적용이 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

function reply(prompt: string, system: string): string {
  if (prompt.includes("교정 기자") || system.includes("교정 기자")) return JSON.stringify({ items: [] });
  if (/번역/.test(prompt) && /\((en|es)\)/.test(prompt)) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({ title: `T-${l}`, subhead: `S-${l}`, body: [{ type: "lead", text: `fans ${l}` }, { type: "closer", text: `c-${l}` }] });
  }
  if (prompt.includes("[템플릿 다시 적용]")) {
    reapplied += 1;
    return JSON.stringify({ title: `다시 쓴 제목 ${reapplied}`, subhead: "다시 쓴 부제", blocks: [{ type: "lead", text: "팬들이 다시 모였다." }, { type: "closer", text: "무대는 이어진다." }] });
  }
  return JSON.stringify({ title: "새 무대가 열렸다", subhead: "개막", blocks: [{ type: "lead", text: "팬들이 기다린 무대가 열렸다." }, { type: "closer", text: "이제 고를 차례다." }] });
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
      prompts.push(prompt);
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
  prompts.length = 0;
  reapplied = 0;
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
async function call<T>(name: string, data: unknown): Promise<{ ok: boolean; result?: T; error?: { details?: { code?: string } } }> {
  const r = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/asia-northeast3/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await idToken()}` },
    body: JSON.stringify({ data }),
  });
  const j = (await r.json()) as { result?: T; error?: { details?: { code?: string } } };
  return { ok: r.ok && !j.error, ...j };
}
const news = (slug: string) => db().collection("news").doc(slug);
const openDrafts = async () => (await db().collection("news").where("origin", "==", "event_open").get()).docs;
const queueDocs = async () => (await db().collection("news_auto_queue").get()).docs;
const usedToday = async () => (await db().collection("news_auto_usage").get()).docs.reduce((s, d) => s + Number(d.get("count") ?? 0), 0);
type Auto = { max: number; day: string; count: number; waiting: number };
type Warn = { rule: string; lang: string; field: string; match: string };

/** 대회 하나를 열고 그 개막 초안이 생길 때까지 기다린다. */
async function oneOpenDraft(id: string): Promise<string> {
  await seedVideoTournament(id);
  await expect.poll(async () => (await openDrafts()).length, { timeout: 60_000 }).toBe(1);
  return (await openDrafts())[0].id;
}

test("① 대회 11개 → 개막 초안 10건 · 1건은 대기 줄", async () => {
  test.setTimeout(300_000);
  await Promise.all(Array.from({ length: 11 }, (_, i) => seedVideoTournament(`n4a-t${i}`)));
  await expect.poll(usedToday, { timeout: 120_000 }).toBe(10);
  await expect.poll(async () => (await queueDocs()).length, { timeout: 60_000 }).toBe(1);
  await expect.poll(async () => (await openDrafts()).length, { timeout: 120_000 }).toBe(10);
  // 조금 더 기다려도 11번째 초안은 생기지 않는다.
  await new Promise((r) => setTimeout(r, 5_000));
  expect((await openDrafts()).length).toBe(10);

  const q = (await queueDocs())[0];
  expect(q.id).toMatch(/^open_n4a-t\d+$/);
  expect(q.data()).toMatchObject({ kind: "open", tournamentId: q.id.replace("open_", "") });
  // 대기 줄에 선 대회에는 초안이 없다.
  expect((await openDrafts()).some((d) => d.get("tournamentId") === q.get("tournamentId"))).toBe(false);
  // 초안에는 처음 재료가 남는다([템플릿 다시 적용]이 쓴다).
  const seed = (await openDrafts())[0].get("draftSeed") as { kind: string; data: string };
  expect(seed.kind).toBe("open");
  expect(seed.data.length).toBeGreaterThan(0);

  const s = await call<{ auto: Auto }>("getNewsSettings", {});
  expect(s.result!.auto).toMatchObject({ max: 10, count: 10, waiting: 1 });
});

test("② [템플릿 다시 적용] — 같은 초안 · 3번까지 · 4번째 거절", async () => {
  test.setTimeout(300_000);
  const slug = await oneOpenDraft("n4a-re");
  const before = (await news(slug).get()).data()!;
  for (const n of [1, 2, 3]) {
    const r = await call<{ slug: string; count: number }>("reapplyNewsTemplate", { slug });
    expect(r.ok, JSON.stringify(r.error)).toBe(true);
    expect(r.result).toEqual({ slug, count: n });
    const d = (await news(slug).get()).data()!;
    expect(d.title.ko).toBe(`다시 쓴 제목 ${n}`);
    // NEWS-10(원장 D-168) — 초안은 한국어만 · 영어 · 스페인어는 [발행] 때 번역한다(다시 적용도 비워 둔다).
    expect(d.title.en).toBe("");
    expect(d.templateApplyCount).toBe(n);
    expect(d.status).toBe("draft");
    // 처음 재료 · 근거는 그대로.
    expect(d.draftSeed).toEqual(before.draftSeed);
    expect(d.evidence).toEqual(before.evidence);
  }
  // 다시 쓰는 지시문 = 처음 재료 + 새 사실을 더하지 말라는 줄.
  const rp = prompts.filter((p) => p.includes("[템플릿 다시 적용]"));
  expect(rp).toHaveLength(3);
  expect(rp[0]).toContain("새 사실 · 새 숫자를 더하지 않는다");
  expect(rp[0]).toContain((before.draftSeed as { data: string }).data.slice(0, 40));

  const calls = prompts.length;
  const fourth = await call("reapplyNewsTemplate", { slug });
  expect(fourth.ok).toBe(false);
  expect(fourth.error?.details?.code).toBe("reapply-limit");
  expect(prompts.filter((p) => p.includes("[템플릿 다시 적용]"))).toHaveLength(3);
  expect(prompts.length).toBeGreaterThanOrEqual(calls);
  expect((await news(slug).get()).get("title").ko).toBe("다시 쓴 제목 3");
  // 새 초안은 생기지 않고 · 하루 한도에도 세지 않는다(개막 1건뿐).
  expect((await db().collection("news").get()).size).toBe(1);
  expect(await usedToday()).toBe(1);
  expect((await call("reapplyNewsTemplate", { slug: "20260101-nope01" })).error?.details?.code).toBe("not-found");
});

const FIGURE = (label: string, title: string) => ({ type: "infographic", chart: "bar", title, items: [{ label, value: 812, highlight: true }, { label: "B", value: 640 }], max: 1000 });
const figureDraft = (slug: string, leadKo: string) => {
  const text = {
    title: { ko: "차트 소식", en: "Chart news", es: "Noticias" },
    subhead: { ko: "", en: "", es: "" },
    body: {
      ko: [{ type: "lead", text: leadKo }, FIGURE("가", "Crown Score 윗자리"), { type: "closer", text: "다음 발표를 기다린다." }],
      en: [{ type: "lead", text: "The top entry reached 812 and the next 640." }, FIGURE("A", "Crown Score top"), { type: "closer", text: "More to come." }],
      es: [{ type: "lead", text: "La primera llegó a 812 y la siguiente a 640." }, FIGURE("A", "Crown Score arriba"), { type: "closer", text: "Habrá más." }],
    },
  };
  return { slug, status: "draft", template: "column", origin: "manual_ai", category: "kpop", ...text, evidence: { asOf: "", stats: [] }, createdAt: Timestamp.now(), publishedAt: null };
};
const wrongNumbers = async (slug: string) => (((await news(slug).get()).get("checkWarnings") ?? []) as Warn[]).filter((w) => w.rule === "wrong_number");

test("③ 그림 숫자가 글에 없으면 발행이 막힌다 · 글에 쓰면 풀린다", async () => {
  test.setTimeout(180_000);
  const slug = "20261211-fig001";
  // 한국어 글에는 812 만 있다 — 그림의 640 이 글에 없다.
  await news(slug).set(figureDraft(slug, "1위는 812점에 닿았다."));
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 60_000 }).toBe(true);
  expect(await wrongNumbers(slug)).toEqual([{ rule: "wrong_number", lang: "ko", field: "body.1", match: "640" }]);

  // 글에 그 숫자를 쓰면 풀린다(서버가 저장 뒤 다시 검사).
  const d = figureDraft(slug, "1위는 812점, 2위는 640점에 닿았다.");
  await news(slug).update({ body: d.body });
  await expect.poll(async () => (await wrongNumbers(slug)).length, { timeout: 60_000 }).toBe(0);
});

test("④ 설정 — 하루 한도 바꾸기 · 한도가 차면 사설 [초안 만들기]는 대기 줄", async () => {
  test.setTimeout(300_000);
  expect((await call("saveNewsSettings", { autoDraftMax: 0, reason: "E2E" })).error?.details?.code).toBe("bad-number");
  expect((await call("saveNewsSettings", { autoDraftMax: 1 })).error?.details?.code).toBe("reason-required");
  const s = await call<{ autoDraftMax: number }>("saveNewsSettings", { autoDraftMax: 1, reason: "E2E 시험" });
  expect(s.ok, JSON.stringify(s.error)).toBe(true);
  expect(s.result!.autoDraftMax).toBe(1);
  const log = await db().collection("news_settings_log").get();
  expect(log.docs[0].get("changes")).toEqual([{ key: "auto.max", from: 10, to: 1 }]);

  // 개막 초안 1건이 오늘 자리를 다 쓴다.
  await oneOpenDraft("n4a-set");
  const start = await call<{ id: string }>("startNewsPlanning", { kind: "editorial", category: "kpop", tournamentIds: ["n4a-set"], brief: "팬들이 오래 머문 무대를 사설로" });
  expect(start.ok, JSON.stringify(start.error)).toBe(true);
  const id = start.result!.id;
  const dr = await call<{ slug: string | null; queued?: boolean }>("draftFromNewsPlanning", { id });
  expect(dr.ok, JSON.stringify(dr.error)).toBe(true);
  expect(dr.result).toEqual({ slug: null, queued: true });
  expect((await db().collection("news_planning").doc(id).get()).get("status")).toBe("queued");
  const q = await queueDocs();
  expect(q.map((d) => d.id)).toEqual([`editorial_${id}`]);
  expect(q[0].data()).toMatchObject({ kind: "editorial", planningId: id });
  // 또 눌러도 줄은 하나 · 초안은 생기지 않는다.
  expect((await call<{ queued?: boolean }>("draftFromNewsPlanning", { id })).result).toEqual({ slug: null, queued: true });
  expect((await queueDocs()).length).toBe(1);
  expect((await db().collection("news").where("origin", "==", "manual_planned").get()).size).toBe(0);
  expect((await call<{ auto: Auto }>("getNewsSettings", {})).result!.auto).toMatchObject({ max: 1, count: 1, waiting: 1 });
});

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`⑤ 지금 편집기 — 그림 조각이 든 초안을 고쳐 저장해도 그림 조각은 그대로 (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const slug = `20261211-edt${vp.name}`;
    const d = figureDraft(slug, "1위는 812점, 2위는 640점에 닿았다.");
    await news(slug).set(d);
    await expect.poll(async () => (await news(slug).get()).get("proofStatus"), { timeout: 60_000 }).toBe("done");

    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/admin/newsdesk?lang=ko");
    await signInAsAdmin(page);
    await dismissConsent(page);
    await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
    await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
    // 조각 셋(리드 · 그림 · 클로저)이 보이고, 그림 조각에는 글 칸이 없다(숫자를 화면에서 바꾸지 못한다).
    await expect(page.getByTestId("edit-block")).toHaveCount(3);
    await expect(page.getByTestId("edit-block").nth(1).getByTestId("edit-block-text")).toHaveCount(0);
    await page.getByTestId("edit-block-text").first().fill("1위는 812점, 2위는 640점에 닿았다. 팬들이 반겼다.");
    await page.getByTestId("save-article").click();
    await expect.poll(async () => ((await news(slug).get()).get("body") as { ko: { text?: string }[] }).ko[0].text, { timeout: 30_000 }).toContain("팬들이 반겼다");
    const body = (await news(slug).get()).get("body") as typeof d.body;
    expect(body.ko[1]).toEqual(d.body.ko[1]);
    expect(body.en[1]).toEqual(d.body.en[1]);
    expect(body.es[1]).toEqual(d.body.es[1]);
    await page.screenshot({ path: `${SHOTS}/editor-figure-${vp.name}.png`, fullPage: true });
  });
}
