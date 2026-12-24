/**
 * ENTRY-NAME-2 (원장 D-170) — 공식 이름 찾기 서버 끝까지: 진짜 함수 lookupOfficialNames(에뮬레이터) · 진짜 Firestore.
 *
 * 바깥을 부르지 않는다: 가짜 Brave(9311 · /res/v1/web/search)와 가짜 AI(9313 · /v1/messages)를 띄운다(lab-websearch 와 같은 자리).
 * 위키데이터는 에뮬레이터에서 부르지 않는다(WIKIDATA_API_BASE 없음).
 *
 *   ① 사전 → 검색 없이 · AI 칸(장리인 🔎 IVE Leeseo) → 웹 근거로 이서 / Leeseo · 링크 칸(은상 🔎 THE BOYZ Eric) → 덮지 않고 확인 필요
 *      · 검색 2번이 이번 달 사용량에 남는다 · 검색 글은 Firestore 어디에도 없다
 *   ② 월 한도(설정 1번어치) → 1번만 검색 · 관리자 알림 한 번 · 나머지는 못 찾음
 *   ③ 관리자가 아니면 부를 수 없다
 *   ④ 본명 · 예명 둘 다 맞음(대표 2026-12-22) — 링크로 들어온 본명(이현서)은 같은 사람 · 지금 영어 칸이 본명이면 그대로
 */
import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, db, resetEmulators } from "./helpers";

const BRAVE_PORT = 9311;
const AI_PORT = 9313;
const MARK = "SNIPMARK";

let brave: Server;
let ai: Server;
const braveQueries: string[] = [];

const SNIPPETS: Record<string, { title: string; description: string }[]> = {
  "IVE Leeseo 프로필": [{ title: "Leeseo (IVE) Profile", description: `${MARK} Stage Name: Leeseo (이서) Birth Name: Lee Hyun Seo (이현서)` }],
  "THE BOYZ Eric 프로필": [{ title: "에릭(더보이즈) - 나무위키", description: `${MARK} Stage Name: Eric (에릭)` }],
};

test.beforeAll(async () => {
  brave = createServer((req, res) => {
    const u = new URL(req.url ?? "/", `http://127.0.0.1:${BRAVE_PORT}`);
    if (u.pathname !== "/res/v1/web/search" || req.headers["x-subscription-token"] !== "e2e-dummy") {
      res.writeHead(404);
      res.end();
      return;
    }
    const q = u.searchParams.get("q") ?? "";
    braveQueries.push(`${q}|${u.searchParams.get("search_lang")}`);
    const results = (SNIPPETS[q] ?? []).map((s) => ({ ...s, url: "https://example.test" }));
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ web: { results } }));
  });
  ai = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const prompt = (JSON.parse(body || "{}") as { messages?: { content: string }[] }).messages?.[0]?.content ?? "";
      // 목록의 "N. 이름" 줄과 그 아래 근거로 고른 척 — 근거에 있는 이름만.
      const names: { i: number; ko: string; en: string; legalKo?: string; legalEn?: string }[] = [];
      for (const block of prompt.split(/\n(?=\d+\. )/)) {
        const i = Number(block.match(/^(\d+)\. /)?.[1]);
        if (!i) continue;
        if (block.includes("Leeseo")) names.push({ i, ko: "이서", en: "Leeseo", legalKo: "이현서", legalEn: "Lee Hyun Seo" });
        else if (block.includes("Eric")) names.push({ i, ko: "에릭", en: "Eric" });
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "msg_e2e",
          type: "message",
          role: "assistant",
          model: "claude-haiku-4-5",
          content: [{ type: "text", text: JSON.stringify({ names }) }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 10, output_tokens: 10 },
        }),
      );
    });
  });
  await Promise.all([
    new Promise<void>((r) => brave.listen(BRAVE_PORT, "127.0.0.1", r)),
    new Promise<void>((r) => ai.listen(AI_PORT, "127.0.0.1", r)),
  ]);
});

test.afterAll(async () => {
  await Promise.all([new Promise((r) => brave.close(r)), new Promise((r) => ai.close(r))]);
});

test.beforeEach(async () => {
  await resetEmulators();
  braveQueries.length = 0;
});

async function idToken(uid: string, claims: Record<string, unknown>): Promise<string> {
  const custom = await adminApp().auth().createCustomToken(uid, claims);
  const r = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-api-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return ((await r.json()) as { idToken: string }).idToken;
}

async function call(data: unknown, uid = ADMIN_UID): Promise<{ status: number; body: { result?: Out; error?: { status?: string } } }> {
  const r = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/asia-northeast3/lookupOfficialNames`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await idToken(uid, uid === ADMIN_UID ? { admin: true } : {})}` },
    body: JSON.stringify({ data }),
  });
  return { status: r.status, body: (await r.json()) as { result?: Out; error?: { status?: string } } };
}

type Out = { results: Record<string, unknown>[]; budgetReached: boolean };

const ENTRIES = [
  { name: "방탄소년단", affiliation: "HYBE Labels", imageSearchKeyword: "BTS stage", nameSource: "manual" },
  { name: "장리인", affiliation: "IVE", imageSearchKeyword: "IVE Leeseo stage performance", nameSource: "ai" },
  { name: "은상", affiliation: "THE BOYZ", imageSearchKeyword: "THE BOYZ Eric stage performance", nameSource: "paste" },
];

const month = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 7);

test("① 사전 · 웹 근거 · 덮지 않는 칸 · 사용량 · 검색 글은 저장하지 않는다", async () => {
  await db().doc("official_names/방탄소년단|").set({ ko: "방탄소년단", en: "BTS", affiliation: "", source: "confirmed" });

  const { status, body } = await call({ entries: ENTRIES, entryUnit: "individual" });
  expect(status).toBe(200);
  const out = body.result!;
  expect(out.budgetReached).toBe(false);
  expect(out.results[0]).toEqual({ ko: "방탄소년단", en: "BTS", status: "found", source: "dictionary" });
  expect(out.results[1]).toEqual({ ko: "이서", en: "Leeseo", status: "found", source: "web", renamed: true, aiName: "장리인" });
  expect(out.results[2]).toEqual({ ko: "은상", en: "", status: "check", source: "web", reason: "kept-name", found: { ko: "에릭", en: "Eric" } });

  // 사전 칸은 검색하지 않는다 · 한국어 검색
  expect(braveQueries.sort()).toEqual(["IVE Leeseo 프로필|ko", "THE BOYZ Eric 프로필|ko"]);
  const usage = (await db().doc(`name_search_usage/${month()}`).get()).data()!;
  expect(usage.queries).toBe(2);

  // Brave 약관 — 검색 글은 메모리에서만
  for (const c of await db().listCollections()) {
    for (const d of (await c.get()).docs) expect(JSON.stringify(d.data())).not.toContain(MARK);
  }
});

test("② 월 한도 — 1번어치만 검색 · 알림 한 번 · 나머지는 못 찾음", async () => {
  await db().doc("config/name_lookup").set({ monthlyBudgetUsd: 0.005, usdPer1000: 5 }); // 1번

  const first = (await call({ entries: ENTRIES.slice(1), entryUnit: "individual" })).body.result!;
  expect(first.budgetReached).toBe(true);
  expect(braveQueries).toHaveLength(1);
  expect(first.results.filter((r) => r.status === "check" && r.reason === "not-found")).toHaveLength(1);

  const again = (await call({ entries: ENTRIES.slice(1), entryUnit: "individual" })).body.result!;
  expect(again.budgetReached).toBe(true);
  expect(braveQueries).toHaveLength(1); // 더 검색하지 않는다

  const alerts = (await db().collection("admin_alerts").where("type", "==", "name_search_budget").get()).docs;
  expect(alerts).toHaveLength(1);
  expect(alerts[0].data().detail).toContain("이름 검색비 한도(0.005달러)");
});

test("③ 관리자가 아니면 부를 수 없다", async () => {
  const { body } = await call({ entries: ENTRIES, entryUnit: "individual" }, "someone");
  expect(body.error?.status).toBe("PERMISSION_DENIED");
  expect(braveQueries).toHaveLength(0);
});

test("④ 본명 · 예명 둘 다 맞음 — 쓴 이름 · 지금 영어 칸이 근거의 본명이면 바꾸지 않는다", async () => {
  const { body } = await call({
    entries: [
      { name: "이현서", affiliation: "IVE", imageSearchKeyword: "IVE Leeseo stage performance", nameSource: "paste" },
      { name: "이서", affiliation: "IVE", imageSearchKeyword: "IVE Leeseo stage performance", nameSource: "ai", currentEn: "Lee Hyun-seo" },
    ],
    entryUnit: "individual",
  });
  expect(body.result!.results).toEqual([
    { ko: "이현서", en: "Leeseo", status: "found", source: "web" },
    { ko: "이서", en: "Lee Hyun-seo", status: "found", source: "web" },
  ]);
});

// ENTRY-NAME-4 (대표 2026-12-23) — 영상 제목을 먼저 본다. 사전의 틀린 짝(지원 = Jiwon)도 영상(지우)과 다르면 쓰지 않는다.
test("⑤ 영상 제목 먼저 — 제목에 없는 이름은 이름 확인 필요 · 그룹 무대 영상도 · 한 글자 이름(V)은 낱말로 비교", async () => {
  await db().doc("official_names/지원|nmixx").set({ ko: "지원", en: "Jiwon", affiliation: "NMIXX", source: "e2e" });
  await db().doc("official_names/뷔|bts").set({ ko: "뷔", en: "V", affiliation: "BTS", source: "e2e" });
  await db().doc("official_names/키|shinee").set({ ko: "키", en: "Key", affiliation: "SHINee", source: "e2e" });
  await db().doc("official_names/진|bts").set({ ko: "진", en: "Jin", affiliation: "BTS", source: "e2e" });
  const { body } = await call({
    entries: [
      { name: "지원", affiliation: "NMIXX", imageSearchKeyword: "NMIXX 지원 stage", nameSource: "ai",
        videoTitle: "[안방1열 직캠4K] 엔믹스 지우 '긴 소원' (NMIXX JIWOO 'Birthday Wish' FanCam)" },
      { name: "뷔", affiliation: "BTS", imageSearchKeyword: "BTS V stage", nameSource: "ai", videoTitle: "V of BTS: Tiny Desk Korea" },
      { name: "키", affiliation: "SHINee", imageSearchKeyword: "SHINee Key stage", nameSource: "ai",
        videoTitle: "[4K/공간음향] 샤이니 - 셜록, HARD, Lucifer, 링딩동 (현장중계 풀버전) / SHINEE" },
      // ENTRY-NAME-5 — 줄표로 붙은 낱말도 낱말 하나(BTS JIN-EPIPHANY).
      { name: "진", affiliation: "BTS", imageSearchKeyword: "BTS Jin stage", nameSource: "ai", videoTitle: "BTS JIN-EPIPHANY live performance | english lyrics" },
    ],
    entryUnit: "individual",
  });
  expect(body.result!.results).toEqual([
    { ko: "지원", en: "", status: "check", source: "dictionary", reason: "mismatch", found: { ko: "지원", en: "Jiwon" } },
    { ko: "뷔", en: "V", status: "found", source: "dictionary" },
    { ko: "키", en: "", status: "check", source: "dictionary", reason: "mismatch", found: { ko: "키", en: "Key" } },
    { ko: "진", en: "Jin", status: "found", source: "dictionary" },
  ]);
  expect(braveQueries).toHaveLength(0);
  // 이름 찾기는 사전에 쓰지 않는다 — 틀린 짝이 늘지 않는다.
  expect((await db().collection("official_names").get()).size).toBe(4);
});
