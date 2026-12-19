/**
 * NEWS-3 PR 3b — 서버 콜러블 E2E 스크립트(에뮬레이터 · AI 가짜 127.0.0.1:9313). 화면(노랑 목록 · 대화 창 · 설정창)은 A줄 newsdesk 탭이
 * 이 콜러블을 붙인 뒤 화면 E2E 를 돌린다 — 이 파일은 서버가 약속대로 움직이는지를 넘겨 주는 증거다.
 *
 *   ① 결정 Q — 개막 초안(대회를 열면 생김) → onNewsCheck 가 노랑(가짜 AI)을 적고 잠근다(proofBlocked) → [그대로 두기] → 풀림 ·
 *      새 초안 → [제안대로 고치기] → 본문에 바른 글 · 다시 검사 · 빨강 세 판 맞대기(lang_mismatch)
 *   ② 결정 R — 사설 대화 시작 → 메시지 두 번(우리 데이터 근거) → [초안 만들기] → 초안 1건(editorial · manual_planned) · 두 번째는 거절
 *   ③ 결정 S — 설정 읽기(원장 줄 🔒 · 처음 값) → 기사거리 끄기 · 숫자 바꾸기(이유 필수) → 기록
 *
 * `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news3b-server.spec.ts` 로만 돈다(노랑 검사가 AI 를 부른다).
 */
import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, db, resetEmulators, seedCategories, seedVideoTournament } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
let ai: Server;
const prompts: string[] = [];

test.skip(!AI_ON, "노랑 검사 · 대화가 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

function reply(prompt: string, system: string): string {
  if (prompt.includes("교정 기자") || system.includes("교정 기자")) {
    // 노랑 — 한국어 판 한 곳
    const lang = /\[검사할 판 · 한국어/.test(prompt) ? "ko" : "en";
    return JSON.stringify({ items: lang === "ko" ? [{ lang: "ko", field: "body.0", original: "골랐다", suggestion: "골랐습니다", reason: "기사체 높임" }] : [] });
  }
  if (system.includes("[기획 대화]")) return "근거 데이터로 보면 1위가 오래 이어졌습니다. 훅은 그 시간으로 열고, 가운데는 엔트리 여럿을 함께 비추는 구성을 제안합니다.";
  if (/번역/.test(prompt) && /\((en|es)\)/.test(prompt)) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({ title: `T-${l}`, subhead: `S-${l}`, body: [{ type: "lead", text: `fans ${l}` }, { type: "closer", text: `c-${l}` }] });
  }
  return JSON.stringify({ title: "팬들의 마음이 모인 한 주", subhead: "주간", blocks: [{ type: "lead", text: "팬들이 골랐다. 또 골랐다" }, { type: "closer", text: "다음 주가 기다려진다." }] });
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
/** 대회 하나를 열고 그 개막 초안의 주소를 돌려준다(가짜 AI 가 같은 글을 쓴다). */
async function openDraft(tid: string): Promise<string> {
  await seedVideoTournament(tid);
  const find = async () => (await db().collection("news").where("tournamentId", "==", tid).get()).docs[0]?.id;
  await expect.poll(find, { timeout: 60_000 }).toBeTruthy();
  return (await find())!;
}
type ProofItem = { id: string; lang: string; original: string; suggestion: string; state: string; by?: string };

test("① 노랑 — 잠김 → [그대로 두기] 풀림 · [제안대로 고치기] 본문 고침 · 다시 검사", async () => {
  test.setTimeout(180_000);
  // 옛 손 생성 콜러블(generateNewsDraft)은 NEWS-4 PR 4b 에서 없앴다 — 대회를 열어 생기는 개막 초안(자동 길)으로 시험한다.
  const slug = await openDraft("n3b-p1");
  await expect.poll(async () => (await news(slug).get()).get("proofStatus"), { timeout: 30_000 }).toBe("done");
  const d1 = (await news(slug).get()).data()!;
  expect(d1.proofBlocked).toBe(true);
  const item = (d1.proofItems as ProofItem[]).find((i) => i.lang === "ko" && i.original === "골랐다")!;
  expect(item).toMatchObject({ original: "골랐다", suggestion: "골랐습니다", state: "open" });
  // 원장 D-155 보충 — 코드 검사가 "-다." 문장 끝("골랐다." · "기다려진다.")도 노랑으로 적는다(AI 노랑과 따로)
  const styles = (d1.proofItems as ProofItem[]).filter((i) => i.original.endsWith("다."));
  expect(styles.map((i) => [i.original, i.suggestion, i.state])).toEqual([
    ["골랐다.", "골랐습니다.", "open"],
    ["기다려진다.", "기다려집니다.", "open"],
  ]);

  // [그대로 두기]
  const keep = await call("resolveNewsProof", { slug, itemId: item.id, action: "keep" });
  expect(keep.ok).toBe(true);
  let d2 = (await news(slug).get()).data()!;
  expect(d2.proofBlocked).toBe(true); // "-다." 노랑이 아직 남음
  expect((d2.proofItems as ProofItem[]).find((i) => i.id === item.id)).toMatchObject({ state: "kept", by: ADMIN_UID });
  for (const st of styles) expect((await call("resolveNewsProof", { slug, itemId: st.id, action: "keep" })).ok).toBe(true);
  d2 = (await news(slug).get()).data()!;
  expect(d2.proofBlocked).toBe(false);
  expect((await call("resolveNewsProof", { slug, itemId: item.id, action: "keep" })).error?.details?.code).toBe("already-resolved");

  // 새 초안 → [제안대로 고치기] · all
  const s2 = await openDraft("n3b-p2");
  await expect.poll(async () => (await news(s2).get()).get("proofStatus"), { timeout: 30_000 }).toBe("done");
  const it2 = ((await news(s2).get()).get("proofItems") as ProofItem[]).find((i) => i.lang === "ko" && i.original === "골랐다")!;
  const fix = await call("resolveNewsProof", { slug: s2, itemId: it2.id, action: "fix", all: true });
  expect(fix.ok, JSON.stringify(fix.error)).toBe(true);
  const body = (await news(s2).get()).get("body") as { ko: { text: string }[] };
  expect(body.ko[0].text).toBe("팬들이 골랐습니다. 또 골랐습니다");
  // 글이 바뀌었으니 다시 검사(검사한 한국어 판 = 고친 글)
  await expect
    .poll(async () => ((await news(s2).get()).get("proofCheckedText") as { ko?: { body: { text: string }[] } }).ko?.body[0].text, { timeout: 30_000 })
    .toBe("팬들이 골랐습니다. 또 골랐습니다");
});

test("② 사설 대화 → 초안 1건 · 두 번째 [초안 만들기] 거절", async () => {
  test.setTimeout(180_000);
  const { id: tid } = await seedVideoTournament("n3b-t");
  const start = await call<{ id: string }>("startNewsPlanning", { kind: "editorial", category: "kpop", tournamentIds: [tid], brief: "팬들이 오래 머문 무대를 사설로" });
  expect(start.ok, JSON.stringify(start.error)).toBe(true);
  const id = start.result!.id;
  for (const text of ["근거 데이터를 확인해 줘", "구성을 제안해 줘"]) {
    const m = await call<{ reply: string; messages: unknown[] }>("sendNewsPlanningMessage", { id, text });
    expect(m.ok, JSON.stringify(m.error)).toBe(true);
    expect(m.result!.reply).toContain("구성을 제안합니다");
  }
  expect(((await db().collection("news_planning").doc(id).get()).get("messages") as unknown[]).length).toBe(4);
  const dr = await call<{ slug: string }>("draftFromNewsPlanning", { id });
  expect(dr.ok, JSON.stringify(dr.error)).toBe(true);
  const d = (await news(dr.result!.slug).get()).data()!;
  expect(d).toMatchObject({ template: "editorial", origin: "manual_planned", status: "draft" });
  expect(prompts.some((p) => p.includes("[3층 · 사설]") && p.includes("구성을 제안해 줘"))).toBe(true);
  expect((await call("draftFromNewsPlanning", { id })).error?.details?.code).toBe("already-drafted");
});

test("③ 설정 — 원장 줄 🔒 · 처음 값 · 기사거리 끄기 · 숫자 바꾸기 · 기록 · 이유 없으면 거절", async () => {
  const g = await call<{ topics: Record<string, boolean>; interim: Record<string, number>; locked: { locked: boolean }[] }>("getNewsSettings", {});
  expect(g.ok).toBe(true);
  expect(g.result!.topics.weekly).toBe(true);
  expect(g.result!.interim).toEqual({ streakPublishes: 14, runawayGap: 100, runawayPublishes: 4, minRuns: 10 });
  expect(g.result!.locked.every((l) => l.locked)).toBe(true);
  expect((await call("saveNewsSettings", { topics: { weekly: false } })).error?.details?.code).toBe("reason-required");
  const s = await call<{ topics: Record<string, boolean>; interim: Record<string, number> }>("saveNewsSettings", { topics: { weekly: false }, interim: { streakPublishes: 10 }, reason: "E2E 시험" });
  expect(s.ok, JSON.stringify(s.error)).toBe(true);
  expect(s.result!.topics.weekly).toBe(false);
  expect(s.result!.interim.streakPublishes).toBe(10);
  const log = await db().collection("news_settings_log").get();
  expect(log.size).toBe(1);
  expect(log.docs[0].get("changes")).toEqual([{ key: "topics.weekly", from: true, to: false }, { key: "interim.streakPublishes", from: 14, to: 10 }]);
});
