/**
 * PRESS-1 PR 1 · 3-2 · 3-3 — TIO 외신 초안 알맹이(주입식 deps · AI 는 가짜).
 * 분야마다 1건 · 두 번 돌아도 1건 · 깨진 응답 저장 0 · 한도면 AI 호출 0 · 출처 거름 · 사용량 기록.
 */
import { describe, expect, it } from "vitest";
import {
  generatePressDraft,
  pressDraftsEnabled,
  runDailyPress,
  type PressAiResponse,
  type PressDeps,
  type PressUsageRecord,
} from "../core/pressDraftCore";
import type { ArticleDoc } from "../_news/articleDoc";
import type { NewsPolicyLine } from "../core/tioKnowledge";

const NOW = Date.parse("2026-11-27T06:40:00+09:00");

const lang = (t: string) => ({
  title: `${t} 제목`,
  subhead: `${t} 부제`,
  blocks: [
    { type: "lead", text: `${t} 훅` },
    { type: "paragraph", text: `${t} 사실` },
    { type: "closer", text: `${t} 끝` },
  ],
});

function reply(over: Record<string, unknown> = {}): string {
  return JSON.stringify({
    ko: lang("ko"),
    en: lang("en"),
    es: lang("es"),
    sources: [
      { outlet: "Billboard", title: "Hot 100", url: "https://www.billboard.com/a" },
      { outlet: "Fake", title: "가짜", url: "https://made-up.example/x" },
    ],
    photoKeyword: "chart",
    ...over,
  });
}

function aiResponse(text: string, over: Partial<PressAiResponse> = {}): PressAiResponse {
  return {
    content: [
      { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "kpop" } },
      {
        type: "web_search_tool_result",
        tool_use_id: "s1",
        content: [{ type: "web_search_result", url: "https://www.billboard.com/a", title: "Hot 100" }],
      },
      { type: "text", text },
    ],
    usage: { input_tokens: 40_000, output_tokens: 3_000, server_tool_use: { web_search_requests: 4 } },
    stopReason: "end_turn",
    ...over,
  };
}

interface Fake {
  deps: PressDeps;
  saved: Omit<ArticleDoc, "createdAt">[];
  usage: PressUsageRecord[];
  prompts: string[];
  maxUses: number[];
  calls: { priorContent?: unknown[]; followUp?: string }[];
  runs: Set<string>;
  errors: string[];
  infos: string[];
}

function fake(
  opts: { responses?: PressAiResponse[]; spent?: number; limit?: number; throwAi?: boolean; policy?: NewsPolicyLine[]; live?: string[] } = {},
): Fake {
  const saved: Fake["saved"] = [];
  const usage: PressUsageRecord[] = [];
  const prompts: string[] = [];
  const maxUses: number[] = [];
  const calls: Fake["calls"] = [];
  const runs = new Set<string>();
  const errors: string[] = [];
  const infos: string[] = [];
  const queue = [...(opts.responses ?? [])];
  let spent = opts.spent ?? 0;
  let n = 0;
  const deps: PressDeps = {
    now: () => NOW,
    limitUsd: opts.limit ?? 15,
    newSlug: (day) => `${day.replace(/-/g, "")}-${(n++).toString(36).padStart(6, "0")}`,
    claimRun: async (id) => {
      if (runs.has(id)) return false;
      runs.add(id);
      return true;
    },
    monthSpentUsd: async () => spent,
    addUsage: async (_month, rec) => {
      usage.push(rec);
      spent += rec.usd;
    },
    request: async ({ prompt, maxUses: m, priorContent, followUp }) => {
      prompts.push(prompt);
      maxUses.push(m);
      calls.push({ priorContent, followUp });
      if (opts.throwAi) throw new Error("network down");
      return queue.shift() ?? aiResponse(reply());
    },
    saveDraft: async (doc) => {
      saved.push(doc);
    },
    loadPolicyLines: async () => opts.policy ?? [],
    // 기본 = 실서비스 2026-12-29 모양(CELEB 은 아직 예정).
    isCategoryLive: async (c) => (opts.live ?? ["kpop", "creator"]).includes(c),
    logInfo: (m) => infos.push(m),
    logError: (m) => errors.push(m),
  };
  return { deps, saved, usage, prompts, maxUses, calls, runs, errors, infos };
}

describe("runDailyPress — 06:40 크론 한 번", () => {
  it("분야마다 초안 정확히 1건 · 3언어 · 출처는 검색 결과에 있던 주소만 · 키워드 · 초안 상태", async () => {
    const f = fake();
    const out = await runDailyPress(f.deps);
    expect(out).toEqual({ kpop: "created", creator: "created", celeb: "not_live" });
    expect(f.saved.map((d) => d.category)).toEqual(["kpop", "creator"]);
    const d = f.saved[0];
    expect(d.status).toBe("draft");
    expect(d.publishedAt).toBeNull();
    expect(d.origin).toBe("cron_press");
    expect(d.template).toBe("column");
    // NEWS-10(D-168) — 외신 초안도 한국어만(영어 · 스페인어는 [발행] 때 번역)
    expect(d.title).toEqual({ ko: "ko 제목", en: "", es: "" });
    expect(d.sources).toEqual([{ outlet: "Billboard", title: "Hot 100", url: "https://www.billboard.com/a", readAt: "2026-11-27" }]);
    expect(d.photoKeyword).toBe("chart");
    expect(d.rewriteCount).toBe(0);
    expect(d.slug.startsWith("20261127-")).toBe(true);
    // 검색 횟수와 비용이 근거 칸에 남는다(뉴스데스크에서 보임)
    expect(d.evidence.stats).toEqual([
      { label: "웹 검색", value: "4" },
      { label: "비용(USD)", value: "0.0455" },
    ]);
  });

  it("TIO 가 준 공식 영문 이름 표를 초안 sourceNames 에 남긴다(발행 때 번역이 쓴다 · 2026-12-19 이름 고침)", async () => {
    const f = fake({ responses: [aiResponse(reply({ names: [{ ko: "리센느", en: "RESCENE" }, { ko: "원이", en: "Won-i" }] })), aiResponse(reply())] });
    await runDailyPress(f.deps);
    expect(f.saved[0].sourceNames).toEqual([{ ko: "리센느", en: "RESCENE" }, { ko: "원이", en: "Won-i" }]);
    expect(f.saved[1].sourceNames).toBeUndefined();
  });

  it("검색 상한 6 을 도구에 넘긴다", async () => {
    const f = fake();
    await runDailyPress(f.deps);
    expect(f.maxUses).toEqual([6, 6]);
  });

  it("두 번 돌아도 분야마다 1건(두 번째는 AI 를 부르지 않는다)", async () => {
    const f = fake();
    await runDailyPress(f.deps);
    const second = await runDailyPress(f.deps);
    expect(second).toEqual({ kpop: "skipped_exists", creator: "skipped_exists", celeb: "not_live" });
    expect(f.saved).toHaveLength(2);
    expect(f.prompts).toHaveLength(2);
  });

  it("깨진 응답이 한 번 더 보내도 깨지면 저장 0 · 오류 기록 · 비용은 기록(돈은 이미 썼다) · 다른 분야는 계속", async () => {
    const f = fake({ responses: [aiResponse("JSON 아님"), aiResponse("또 JSON 아님"), aiResponse(reply())] });
    const out = await runDailyPress(f.deps);
    expect(out).toEqual({ kpop: "error", creator: "created", celeb: "not_live" });
    expect(f.saved.map((d) => d.category)).toEqual(["creator"]);
    expect(f.usage).toHaveLength(3);
    expect(f.errors.some((e) => e.includes("kpop"))).toBe(true);
  });

  it("응답이 잘렸으면(max_tokens) 저장 0", async () => {
    const f = fake({ responses: [aiResponse(reply(), { stopReason: "max_tokens" })] });
    expect((await runDailyPress(f.deps)).kpop).toBe("error");
    expect(f.saved.filter((d) => d.category === "kpop")).toHaveLength(0);
  });

  it("검색 결과에 있던 출처가 하나도 없으면 저장 0(지어낸 출처만 있는 기사)", async () => {
    const f = fake({ responses: [aiResponse(reply({ sources: [{ outlet: "X", title: "x", url: "https://made-up.example/x" }] }))] });
    expect((await runDailyPress(f.deps)).kpop).toBe("error");
    expect(f.saved.filter((d) => d.category === "kpop")).toHaveLength(0);
  });

  it("AI 호출이 실패해도 멈추지 않고 그 분야만 error · 비용 기록 없음", async () => {
    const f = fake({ throwAi: true });
    expect(await runDailyPress(f.deps)).toEqual({ kpop: "error", creator: "error", celeb: "not_live" });
    expect(f.saved).toHaveLength(0);
    expect(f.usage).toHaveLength(0);
  });

  it("한 달 한도에 닿았으면 AI 호출 0 · 그날 표지도 만들지 않는다(한도를 올리면 다시 돌릴 수 있게)", async () => {
    const f = fake({ spent: 15, limit: 15 });
    expect(await runDailyPress(f.deps)).toEqual({ kpop: "limit", creator: "limit", celeb: "not_live" });
    expect(f.prompts).toHaveLength(0);
    expect(f.runs.size).toBe(0);
  });

  it("첫 분야가 한도를 넘기면 둘째 분야는 AI 를 부르지 않는다", async () => {
    const f = fake({ spent: 14.98, limit: 15 });
    const out = await runDailyPress(f.deps);
    expect(out).toEqual({ kpop: "created", creator: "limit", celeb: "not_live" });
    expect(f.prompts).toHaveLength(1);
  });
});

describe("CELEB — 공개(live)된 뒤부터 하루 1건(쪽지 D-184)", () => {
  it("live 면 K-POP · CREATOR · CELEB 순서로 3건", async () => {
    const f = fake({ live: ["kpop", "creator", "celeb"] });
    expect(await runDailyPress(f.deps)).toEqual({ kpop: "created", creator: "created", celeb: "created" });
    expect(f.saved.map((d) => d.category)).toEqual(["kpop", "creator", "celeb"]);
    expect(f.saved[2].photoKeyword).toBe("default");
  });

  it("예정이면 AI 0 · 그날 표지 0 · 자동 초안 자리 0 · 건너뜀 기록 — 공개한 날 다시 돌면 만든다", async () => {
    const f = fake();
    const gated: unknown[] = [];
    await runDailyPress(f.deps, async (item) => (gated.push(item), true));
    expect(f.prompts).toHaveLength(2);
    expect([...f.runs].some((r) => r.endsWith("_celeb"))).toBe(false);
    expect(gated).toHaveLength(2);
    expect(f.infos.some((m) => m.includes("celeb") && m.includes("not live"))).toBe(true);
    expect((await runDailyPress({ ...f.deps, isCategoryLive: async () => true })).celeb).toBe("created");
  });

  it("카테고리를 읽지 못하면 그 분야만 error · 나머지는 계속", async () => {
    const f = fake();
    const deps: PressDeps = { ...f.deps, isCategoryLive: async (c) => { if (c === "celeb") throw new Error("down"); return true; } };
    expect(await runDailyPress(deps)).toEqual({ kpop: "created", creator: "created", celeb: "error" });
  });
});

describe("되묻기 — 같은 대화에 한 번만 더(대표 2026-12-03)", () => {
  const ASK = "I can't produce the article yet. Should I search more?";

  it("기사 대신 물으면 앞 답을 그대로 이어 붙여 정해진 한 줄을 보내고 · 그 답이 기사면 저장", async () => {
    const first = aiResponse(ASK, { usage: { input_tokens: 35_000, output_tokens: 900, server_tool_use: { web_search_requests: 2 } } });
    const f = fake({ responses: [first, aiResponse(reply(), { usage: { input_tokens: 38_000, output_tokens: 3_000, server_tool_use: { web_search_requests: 0 } } })] });
    const r = await generatePressDraft("kpop", f.deps, { claim: true });
    expect(r.outcome).toBe("created");
    expect(f.saved).toHaveLength(1);
    expect(f.calls).toHaveLength(2);
    expect(f.calls[0].followUp).toBeUndefined();
    expect(f.calls[1].followUp).toBe("확인된 사실만 쓴다. 모자라면 짧게 쓴다. 지어내지 않는다. 지금 기사를 끝낸다.");
    expect(f.calls[1].priorContent).toEqual(first.content);
    // 도구는 0 을 받지 않는다 — 더 찾지 않게 1 이 최소
    expect(f.maxUses[1]).toBe(1);
    expect(f.usage).toHaveLength(2);
    expect(f.saved[0].evidence.stats[0]).toEqual({ label: "웹 검색", value: "2" });
  });

  it("두 번째도 기사가 아니면 세 번째는 없다 · 저장 0 · 이유를 기록 · 그날 표지는 남아 다시 돌지 않는다", async () => {
    const f = fake({ responses: [aiResponse(ASK), aiResponse("Still need more sources.")] });
    const r = await generatePressDraft("kpop", f.deps, { claim: true });
    expect(r.outcome).toBe("error");
    expect(f.calls).toHaveLength(2);
    expect(f.saved).toHaveLength(0);
    expect(f.errors.some((e) => e.includes("kpop") && e.includes("no article after follow-up"))).toBe(true);
    expect(f.runs.has("2026-11-27_kpop")).toBe(true);
  });

  it("기사(JSON)인데 출처가 없을 때는 한 번 더 보내지 않는다(되묻기만 고친다)", async () => {
    const f = fake({ responses: [aiResponse(reply({ sources: [{ outlet: "X", title: "x", url: "https://made-up.example/x" }] }))] });
    expect((await generatePressDraft("kpop", f.deps)).outcome).toBe("error");
    expect(f.calls).toHaveLength(1);
  });
});

describe("pause_turn 이어 부르기", () => {
  it("이어 부를 때 남은 검색 수만 넘기고 사용량은 요청마다 기록", async () => {
    const f = fake({
      responses: [
        aiResponse("", { stopReason: "pause_turn", usage: { input_tokens: 10_000, output_tokens: 100, server_tool_use: { web_search_requests: 4 } } }),
        aiResponse(reply(), { usage: { input_tokens: 30_000, output_tokens: 3_000, server_tool_use: { web_search_requests: 2 } } }),
      ],
    });
    const r = await generatePressDraft("kpop", f.deps);
    expect(r.outcome).toBe("created");
    expect(f.maxUses).toEqual([6, 2]);
    expect(f.usage.map((u) => u.searches)).toEqual([4, 2]);
  });

  it("10만 토큰 넘은 요청은 기록에 표시", async () => {
    const f = fake({ responses: [aiResponse(reply(), { usage: { input_tokens: 120_000, output_tokens: 1_000, server_tool_use: { web_search_requests: 6 } } })] });
    await generatePressDraft("kpop", f.deps);
    expect(f.usage[0].overLongContext).toBe(true);
  });
});

describe("다시 쓰기(PR 2 콜러블이 쓰는 길)", () => {
  it("표지를 만들지 않고 · 지시문에 고칠 점 · rewriteCount/rewriteOf 를 싣는다", async () => {
    const f = fake();
    const r = await generatePressDraft("creator", f.deps, {
      rewrite: { of: "20261127-aaaaaa", count: 1, note: "숫자를 더", oldTitle: "옛", oldText: "옛 본문", oldSources: [] },
    });
    expect(r.outcome).toBe("created");
    expect(r.slug).toBe(f.saved[0].slug);
    expect(f.runs.size).toBe(0);
    expect(f.prompts[0]).toContain("숫자를 더");
    expect(f.saved[0].rewriteCount).toBe(1);
    expect(f.saved[0].rewriteOf).toBe("20261127-aaaaaa");
    expect(f.saved[0].rewriteNote).toBe("숫자를 더");
  });
});

describe("pressDraftsEnabled — 켜고 끄는 한 곳", () => {
  it("실서비스는 켬 · PRESS_DRAFTS=off 면 끔", () => {
    expect(pressDraftsEnabled({})).toBe(true);
    expect(pressDraftsEnabled({ PRESS_DRAFTS: "off" })).toBe(false);
    expect(pressDraftsEnabled({ PRESS_DRAFTS: " OFF " })).toBe(false);
  });
  it("시험 서버(에뮬레이터)는 가짜 AI 주소(로컬)일 때만 켬 — 진짜 AI 를 부르지 않는다", () => {
    expect(pressDraftsEnabled({ FUNCTIONS_EMULATOR: "true" })).toBe(false);
    expect(pressDraftsEnabled({ FUNCTIONS_EMULATOR: "true", ANTHROPIC_BASE_URL: "https://api.anthropic.com" })).toBe(false);
    expect(pressDraftsEnabled({ FUNCTIONS_EMULATOR: "true", ANTHROPIC_BASE_URL: "http://127.0.0.1:9313" })).toBe(true);
  });
});

// ── PRESS-1 PR 2a — 긴 기사(paragraph 7개)도 그대로 저장된다 ───────────────────
describe("runDailyPress — 7~8단락 기사(PR 2a)", () => {
  const longLang = (t: string) => ({
    title: `${t} 제목`,
    subhead: `${t} 부제`,
    blocks: [
      { type: "lead", text: `${t} 훅` },
      ...Array.from({ length: 7 }, (_, i) => ({ type: "paragraph", text: `${t} 사실 ${i + 1}` })),
      { type: "closer", text: `${t} 끝` },
    ],
  });

  it("한국어 판 lead + paragraph 7 + closer 가 끝까지 남는다(NEWS-10 — 영어 · 스페인어는 빈 판)", async () => {
    const long = reply({ ko: longLang("ko"), en: longLang("en"), es: longLang("es") });
    const f = fake({ responses: [aiResponse(long), aiResponse(long)] });
    expect((await runDailyPress(f.deps)).kpop).toBe("created");
    const d = f.saved.find((x) => x.category === "kpop")!;
    expect(d.body.ko).toHaveLength(9);
    expect(d.body.ko[8]).toEqual({ type: "closer", text: "ko 끝" });
    expect(d.body.en).toEqual([]);
    expect(d.body.es).toEqual([]);
  });
});

// ── PRESS-1 PR 2-1 — 손 생성 · 편집 방침 · 새 분야 ──────────────────────────────
describe("generatePressDraft — 손 생성(PR 2-1 · 결정 F)", () => {
  it("표지를 쓰지 않는다 — 같은 날 크론 초안이 있어도 또 만든다 · slug 를 돌려준다", async () => {
    const f = fake();
    await runDailyPress(f.deps);
    const r = await generatePressDraft("kpop", f.deps);
    expect(r.outcome).toBe("created");
    expect(f.saved.filter((d) => d.category === "kpop")).toHaveLength(2);
    expect(r.slug).toBe(f.saved[f.saved.length - 1].slug);
  });

  it("편집 방침 — 외신 줄 · 전체 줄은 지시문에 · 개막 줄은 빠진다", async () => {
    const f = fake({
      policy: [
        { text: "외신 줄", reason: "r", addedAt: "2026-12-01", kinds: ["press"] },
        { text: "전체 줄", reason: "r", addedAt: "2026-12-01" },
        { text: "개막 줄", reason: "r", addedAt: "2026-12-01", kinds: ["open"] },
      ],
    });
    await generatePressDraft("kpop", f.deps);
    expect(f.prompts[0]).toContain("- 외신 줄");
    expect(f.prompts[0]).toContain("- 전체 줄");
    expect(f.prompts[0]).not.toContain("개막 줄");
  });

  it("새 분야 — 라벨이 지시문에 · 사진 키워드는 default 로 저장", async () => {
    const f = fake();
    const r = await generatePressDraft("kdrama", f.deps, { label: "K-DRAMA(케이드라마)" });
    expect(r.outcome).toBe("created");
    expect(f.prompts[0]).toContain("분야: K-DRAMA(케이드라마)");
    expect(f.saved[0].category).toBe("kdrama");
    expect(f.saved[0].photoKeyword).toBe("default");
  });

  it("한도면 AI 0 · slug 없음", async () => {
    const f = fake({ spent: 15 });
    const r = await generatePressDraft("kpop", f.deps);
    expect(r).toEqual({ outcome: "limit" });
    expect(f.prompts).toHaveLength(0);
  });
});

// ── NEWS-4 PR 4a(원장 D-137) — 하루 자동 초안 한도의 문 · TIO 답 ─────────────────────────────
describe("외신 크론 — 하루 한도의 문", () => {
  it("문이 닫히면 AI 를 부르지 않고 deferred · 문에 { kind press · 분야 }", async () => {
    const f = fake();
    const asked: unknown[] = [];
    const r = await generatePressDraft("kpop", f.deps, { claim: true, gate: async (item) => { asked.push(item); return false; } });
    expect(r).toEqual({ outcome: "deferred" });
    expect(f.prompts).toHaveLength(0);
    expect(f.saved).toHaveLength(0);
    expect(asked).toEqual([{ kind: "press", category: "kpop" }]);
  });
  it("문이 열리면 지금처럼 만든다", async () => {
    const f = fake();
    expect((await generatePressDraft("kpop", f.deps, { claim: true, gate: async () => true })).outcome).toBe("created");
  });
});

describe("TIO 답 — 다시 쓰기에서 무엇을 어떻게 고쳤는지 한국어 한두 줄", () => {
  const rewrite = { of: "20261127-a1b2c3", count: 1, note: "숫자를 앞으로", oldTitle: "옛 제목", oldText: "옛 본문", oldSources: [] };
  it("다시 쓰기 지시문만 rewriteReply 를 달라고 한다", async () => {
    const f = fake({ responses: [aiResponse(reply({ rewriteReply: "숫자를 첫 문단으로 올렸습니다." })), aiResponse(reply())] });
    await generatePressDraft("kpop", f.deps, { rewrite });
    await generatePressDraft("kpop", f.deps);
    expect(f.prompts[0]).toContain('"rewriteReply"');
    expect(f.prompts[1]).not.toContain("rewriteReply");
  });
  it("답의 rewriteReply 가 새 초안에 저장된다", async () => {
    const f = fake({ responses: [aiResponse(reply({ rewriteReply: "  숫자를 첫 문단으로 올렸습니다.  " }))] });
    await generatePressDraft("kpop", f.deps, { rewrite });
    expect(f.saved[0].rewriteReply).toBe("숫자를 첫 문단으로 올렸습니다.");
    expect(f.saved[0].rewriteCount).toBe(1);
  });
  it("300자를 넘으면 자른다 · 없거나 글자가 아니면 칸을 만들지 않는다", async () => {
    const long = fake({ responses: [aiResponse(reply({ rewriteReply: "가".repeat(400) }))] });
    await generatePressDraft("kpop", long.deps, { rewrite });
    expect(long.saved[0].rewriteReply).toHaveLength(300);
    for (const v of [undefined, "", 7]) {
      const f = fake({ responses: [aiResponse(reply(v === undefined ? {} : { rewriteReply: v }))] });
      await generatePressDraft("kpop", f.deps, { rewrite });
      expect("rewriteReply" in f.saved[0]).toBe(false);
    }
  });
  it("처음 초안(다시 쓰기가 아님)은 답이 rewriteReply 를 보내도 저장하지 않는다", async () => {
    const f = fake({ responses: [aiResponse(reply({ rewriteReply: "x" }))] });
    await generatePressDraft("kpop", f.deps);
    expect("rewriteReply" in f.saved[0]).toBe(false);
  });
});

// ── 원장 D-153 — 손 생성에 주제 한 줄 ─────────────────────────────────────────────
describe("generatePressDraft — 주제와 방향(D-153)", () => {
  it("주제가 지시문에 들어가고 초안 근거 칸에 남는다", async () => {
    const f = fake();
    const r = await generatePressDraft("kpop", f.deps, { topic: "블랙핑크 서울 공연" });
    expect(r.outcome).toBe("created");
    expect(f.prompts[0]).toContain("주제와 방향(발행인이 짚은 것): 블랙핑크 서울 공연");
    expect(f.saved[0].evidence.stats).toContainEqual({ label: "주제와 방향", value: "블랙핑크 서울 공연" });
  });
  it("주제가 없으면 근거 칸은 지금 그대로(웹 검색 · 비용)", async () => {
    const f = fake();
    await generatePressDraft("kpop", f.deps);
    expect(f.saved[0].evidence.stats.map((s) => s.label)).toEqual(["웹 검색", "비용(USD)"]);
    expect(f.prompts[0]).not.toContain("주제와 방향");
  });
  it("주제가 있어도 검색 상한 · 한 달 한도는 같다", async () => {
    const f = fake({ spent: 15 });
    expect(await generatePressDraft("kpop", f.deps, { topic: "x" })).toEqual({ outcome: "limit" });
    expect(f.prompts).toHaveLength(0);
    const g = fake();
    await generatePressDraft("kpop", g.deps, { topic: "x" });
    const h = fake();
    await generatePressDraft("kpop", h.deps);
    expect(g.maxUses).toEqual(h.maxUses);
  });
});
