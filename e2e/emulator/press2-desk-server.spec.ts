/**
 * PRESS-1 PR 2-1 — 뉴스데스크 외신 서버 기능(에뮬레이터 · AI 가짜 · 본 지시서 §11 통합 · 추가지시1 §3).
 *
 *   ① 편집 방침에 외신 줄 저장 → "외신 종합" 손 생성(generatePressNow · KPOP) → 초안 1건 · 분야 kpop ·
 *      지시문 = 1층 사실표로 시작 · 3층 외신 장 · 그 편집 방침 줄 · "단락마다 한국어 180~250자." · 개막 줄은 빠짐
 *   ② 같은 날 한 번 더 → 또 1건(손 생성은 그날 표지를 쓰지 않는다 · 결정 F)
 *   ③ 공개 상태가 아닌 분야 → 거절 code category-not-live · AI 호출 0
 *   ④ [다시 쓰기] → 옛 초안 archived · 새 초안 rewriteCount 1 → 두 번 더 → 세 번째는 거절 code rewrite-limit
 *   ⑤ 이번 달 금액(getPressUsage) — 쓴 금액 > 0 · 한도 15
 *
 * 가짜 AI 는 127.0.0.1:9313(scripts/e2e-emulator.sh 의 ANTHROPIC_BASE_URL — 외신 스위치 pressDraftsEnabled 도 이 주소일 때만 켠다).
 */
import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, db, resetEmulators, seedCategories } from "./helpers";

const AI_PORT = 9313;
const PRESS_POLICY = "[E2E 외신 방침] 외신 기사는 첫 문장에 날짜를 쓴다.";
const OPEN_POLICY = "[E2E 개막 방침] 개막 기사에만 쓰는 줄.";
const SOURCE_URL = "https://www.example-news.com/kpop/1";

let ai: Server;
const prompts: string[] = [];

const lang = (t: string) => ({
  title: `${t} 외신 시험 제목`,
  subhead: `${t} 부제`,
  blocks: [
    { type: "lead", text: `${t} 훅` },
    ...Array.from({ length: 6 }, (_, i) => ({ type: "paragraph", text: `${t} 사실 ${i + 1}` })),
    { type: "closer", text: `${t} 끝` },
  ],
});

test.beforeAll(async () => {
  ai = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const prompt = (JSON.parse(body || "{}") as { messages?: { content: string }[] }).messages?.[0]?.content ?? "";
      prompts.push(prompt);
      const text = JSON.stringify({
        ko: lang("ko"),
        en: lang("en"),
        es: lang("es"),
        sources: [{ outlet: "Example News", title: "K-pop story", url: SOURCE_URL }],
        photoKeyword: "chart",
        // NEWS-4 PR 4a — 다시 쓰기에만 TIO 답(첫 생성의 답에 있어도 저장하지 않는다).
        rewriteReply: "첫 문단을 고쳤습니다.",
      });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "msg_e2e_press",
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
            { type: "text", text },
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
  await db().collection("categories").doc("FOOTBALL").set({ name: { ko: "축구", en: "Football", es: "Fútbol" }, status: "hidden", phase: 9, order: 9 });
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

async function callFn(name: string, data: unknown): Promise<{ ok: boolean; result?: unknown; error?: { details?: { code?: string } } }> {
  const r = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/asia-northeast3/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await idToken()}` },
    body: JSON.stringify({ data }),
  });
  const j = (await r.json()) as { result?: unknown; error?: { details?: { code?: string } } };
  return { ok: r.ok && !j.error, ...j };
}

async function pressDocs(): Promise<{ slug: string; status: string; category?: string; rewriteCount?: number; rewriteOf?: string; rewriteReply?: string }[]> {
  const snap = await db().collection("news").where("origin", "==", "cron_press").get();
  return snap.docs.map((d) => ({ slug: d.id, ...(d.data() as { status: string; category?: string; rewriteCount?: number; rewriteOf?: string; rewriteReply?: string }) }));
}

test("① ② ③ 외신 종합 손 생성 — 편집 방침 · 단락 길이 · 같은 날 또 · 공개 아닌 분야 거절", async () => {
  test.setTimeout(180_000);
  const saved = await callFn("saveNewsPolicy", {
    lines: [
      { text: PRESS_POLICY, reason: "E2E", kinds: ["press"] },
      { text: OPEN_POLICY, reason: "E2E", kinds: ["open"] },
    ],
  });
  expect(saved.ok, JSON.stringify(saved.error)).toBe(true);

  // ①
  const first = await callFn("generatePressNow", { categoryId: "KPOP" });
  expect(first.ok, JSON.stringify(first.error)).toBe(true);
  const r1 = first.result as { outcome: string; slug: string };
  expect(r1.outcome).toBe("created");
  const doc = (await db().collection("news").doc(r1.slug).get()).data() as Record<string, unknown>;
  expect(doc.status).toBe("draft");
  expect(doc.category).toBe("kpop");
  expect(doc.photoKeyword).toBe("chart");
  expect((doc.sources as { url: string }[]).map((s) => s.url)).toEqual([SOURCE_URL]);
  expect(prompts).toHaveLength(1);
  const p = prompts[0];
  expect(p.startsWith("[1층 · WorldCrown48 기본 사실표")).toBe(true);
  expect(p).toContain("[3층 · 외신 종합]");
  expect(p).toContain(`- ${PRESS_POLICY}`);
  expect(p).not.toContain(OPEN_POLICY);
  expect(p).toContain("단락마다 한국어 180~250자.");
  expect(p).toContain("분야: K-POP(케이팝 가수 · 그룹 · 음악 산업)");

  // ② 같은 날 또
  const second = await callFn("generatePressNow", { categoryId: "KPOP" });
  expect((second.result as { outcome: string }).outcome).toBe("created");
  expect((await pressDocs()).filter((d) => d.status === "draft")).toHaveLength(2);

  // ③ 공개 아닌 분야 · 없는 분야
  for (const categoryId of ["FOOTBALL", "NOPE"]) {
    const bad = await callFn("generatePressNow", { categoryId });
    expect(bad.ok).toBe(false);
    expect(bad.error?.details?.code).toBe("category-not-live");
  }
  expect(prompts).toHaveLength(2);
});

test("④ ⑤ 다시 쓰기 2번까지 · 옛 초안 보관 · 이번 달 금액", async () => {
  test.setTimeout(240_000);
  const gen = await callFn("generatePressNow", { categoryId: "KPOP" });
  let slug = (gen.result as { slug: string }).slug;

  for (const n of [1, 2]) {
    const rw = await callFn("rewritePressDraft", { slug, note: `E2E 고칠 점 ${n}` });
    expect(rw.ok, JSON.stringify(rw.error)).toBe(true);
    const next = (rw.result as { outcome: string; slug: string }).slug;
    const docs = await pressDocs();
    expect(docs.find((d) => d.slug === slug)?.status).toBe("archived");
    expect(docs.find((d) => d.slug === next)).toMatchObject({ status: "draft", rewriteCount: n, rewriteOf: slug });
    // NEWS-4 PR 4a — TIO 답은 다시 쓴 초안에만 남는다(처음 만든 초안에는 없다).
    expect(docs.find((d) => d.slug === next)?.rewriteReply).toBe("첫 문단을 고쳤습니다.");
    if (n === 1) expect(docs.find((d) => d.slug === slug)?.rewriteReply).toBeUndefined();
    expect(prompts[prompts.length - 1]).toContain(`발행인의 고칠 점: E2E 고칠 점 ${n}`);
    slug = next;
  }

  const calls = prompts.length;
  const third = await callFn("rewritePressDraft", { slug, note: "세 번째" });
  expect(third.ok).toBe(false);
  expect(third.error?.details?.code).toBe("rewrite-limit");
  expect(prompts.length).toBe(calls);
  expect((await pressDocs()).find((d) => d.slug === slug)?.status).toBe("draft");

  // ⑤
  const usage = await callFn("getPressUsage", {});
  expect(usage.ok, JSON.stringify(usage.error)).toBe(true);
  const u = usage.result as { month: string; usd: number; limitUsd: number; limited: boolean };
  expect(u.month).toMatch(/^\d{4}-\d{2}$/);
  expect(u.usd).toBeGreaterThan(0);
  expect(u.limitUsd).toBe(15);
  expect(u.limited).toBe(false);
});

// ── 원장 D-153(대표 2026-12-12 18:45) — 외신 손 생성 = 분야 + 주제 한 줄 ─────────────────
test("⑥ 주제 한 줄 — 콜러블 → 지시문 · 초안 근거 칸 · 다시 쓰기도 이어 감 · 비우면 분야 전체 · 200자 넘으면 거절(AI 0)", async () => {
  test.setTimeout(180_000);
  const TOPIC = "블랙핑크 월드투어 서울 공연";

  const made = await callFn("generatePressNow", { categoryId: "KPOP", topic: `  ${TOPIC}\n` });
  expect(made.ok, JSON.stringify(made.error)).toBe(true);
  const slug = (made.result as { slug: string }).slug;
  expect(prompts).toHaveLength(1);
  expect(prompts[0]).toContain(`주제와 방향(발행인이 짚은 것): ${TOPIC}`);
  expect(prompts[0]).toContain("이 주제로 찾은 사실이 모자라면 짧게 쓰고, 지어내지 않는다.");
  type Ev = { evidence: { stats: { label: string; value: string }[] } };
  const doc = (await db().collection("news").doc(slug).get()).data() as Ev;
  expect(doc.evidence.stats).toContainEqual({ label: "주제와 방향", value: TOPIC });

  // 다시 쓰기 — 옛 초안의 주제를 이어 간다
  const re = await callFn("rewritePressDraft", { slug, note: "첫 문장을 짧게" });
  expect(re.ok, JSON.stringify(re.error)).toBe(true);
  expect(prompts[1]).toContain(`주제와 방향(발행인이 짚은 것): ${TOPIC}`);
  const reDoc = (await db().collection("news").doc((re.result as { slug: string }).slug).get()).data() as Ev;
  expect(reDoc.evidence.stats).toContainEqual({ label: "주제와 방향", value: TOPIC });

  // 비우면 분야 전체(지시문에 주제 줄 없음 · 근거 칸에도 없음)
  const plain = await callFn("generatePressNow", { categoryId: "KPOP", topic: "   " });
  expect(plain.ok, JSON.stringify(plain.error)).toBe(true);
  expect(prompts[2]).not.toContain("주제와 방향");
  const plainDoc = (await db().collection("news").doc((plain.result as { slug: string }).slug).get()).data() as Ev;
  expect(plainDoc.evidence.stats.map((s) => s.label)).toEqual(["웹 검색", "비용(USD)"]);

  // 200자 넘음 → 거절 · AI 호출 없음
  const long = await callFn("generatePressNow", { categoryId: "KPOP", topic: "가".repeat(201) });
  expect(long.ok).toBe(false);
  expect(long.error?.details?.code).toBe("bad-topic");
  expect(prompts).toHaveLength(3);
});
