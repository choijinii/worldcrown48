/**
 * PRESS-1 PR 2-1 — 뉴스데스크가 부르는 외신 서버 기능의 판단(손 생성 분야 · 다시 쓰기 · 금액).
 * 원래 지시서 3-8 · 3-9 · 본 지시서 결정 F. AI 는 가짜 deps.
 */
import { describe, expect, it } from "vitest";
import {
  PRESS_TOPIC_MAX,
  PressDeskError,
  normalizePressTopic,
  planRewrite,
  pressUsageView,
  resolveManualCategory,
  rewritePressDraftCore,
  type RewriteDeps,
} from "../core/pressDeskCore";
import type { PressAiResponse } from "../core/pressDraftCore";

const NOW = Date.parse("2026-12-01T10:00:00+09:00");

function code(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof PressDeskError) return e.code;
    throw e;
  }
  return "(no error)";
}

describe("resolveManualCategory — 손 생성 분야(카테고리 데이터 · 공개 상태만)", () => {
  it("live 카테고리 → id 소문자 + 라벨", () => {
    expect(resolveManualCategory("KPOP", { status: "live", name: { ko: "K-POP", en: "K-POP" } })).toEqual({
      category: "kpop",
      label: "K-POP(케이팝 가수 · 그룹 · 음악 산업)",
    });
    expect(resolveManualCategory("KDRAMA", { status: "live", name: { ko: "케이드라마", en: "K-Drama" } })).toEqual({
      category: "kdrama",
      label: "K-DRAMA(케이드라마)",
    });
  });
  it("없음 · live 아님 · id 모양 틀림 → category-not-live", () => {
    expect(code(() => resolveManualCategory("KPOP", null))).toBe("category-not-live");
    expect(code(() => resolveManualCategory("FOOTBALL", { status: "hidden", name: { ko: "축구", en: "Football" } }))).toBe(
      "category-not-live",
    );
    expect(code(() => resolveManualCategory("K POP", { status: "live" }))).toBe("category-not-live");
    expect(code(() => resolveManualCategory(42, { status: "live" }))).toBe("category-not-live");
  });
});

const pressDraft = (over: Record<string, unknown> = {}) => ({
  slug: "20261201-aaaaaa",
  status: "draft",
  origin: "cron_press",
  category: "creator",
  rewriteCount: 0,
  title: { ko: "옛 제목", en: "Old", es: "Viejo" },
  body: {
    ko: [
      { type: "lead", text: "훅 문장" },
      { type: "paragraph", text: "사실 문장" },
      { type: "closer", text: "끝 문장" },
    ],
  },
  sources: [{ outlet: "BBC", title: "기사", url: "https://bbc.com/a", readAt: "2026-12-01" }],
  ...over,
});

describe("planRewrite — 다시 쓰기 판단(3-8)", () => {
  it("외신 초안 → 옛 본문(한국어 블록 글) · 옛 출처 · 횟수 + 1", () => {
    expect(planRewrite(pressDraft(), "  첫 문장을 짧게  ")).toEqual({
      category: "creator",
      rewrite: {
        of: "20261201-aaaaaa",
        count: 1,
        note: "첫 문장을 짧게",
        oldTitle: "옛 제목",
        oldText: "훅 문장\n사실 문장\n끝 문장",
        oldSources: [{ outlet: "BBC", title: "기사", url: "https://bbc.com/a", readAt: "2026-12-01" }],
      },
    });
    expect(planRewrite(pressDraft({ rewriteCount: 1 }), "x").rewrite.count).toBe(2);
  });
  it("없음 → not-found · 발행된 기사 · 외신 아님 → not-press-draft", () => {
    expect(code(() => planRewrite(null, "x"))).toBe("not-found");
    expect(code(() => planRewrite(pressDraft({ status: "published" }), "x"))).toBe("not-press-draft");
    expect(code(() => planRewrite(pressDraft({ origin: "cron_weekly" }), "x"))).toBe("not-press-draft");
  });
  it("2번 다 썼으면 rewrite-limit", () => {
    expect(code(() => planRewrite(pressDraft({ rewriteCount: 2 }), "x"))).toBe("rewrite-limit");
  });
  it("고칠 점이 비었거나 300자를 넘으면 bad-note", () => {
    expect(code(() => planRewrite(pressDraft(), "   "))).toBe("bad-note");
    expect(code(() => planRewrite(pressDraft(), 3))).toBe("bad-note");
    expect(code(() => planRewrite(pressDraft(), "가".repeat(301)))).toBe("bad-note");
    expect(planRewrite(pressDraft(), "가".repeat(300)).rewrite.note).toHaveLength(300);
  });
});

const lang = (t: string) => ({
  title: `${t} 제목`,
  subhead: `${t} 부제`,
  blocks: [
    { type: "lead", text: `${t} 훅` },
    { type: "paragraph", text: `${t} 사실` },
    { type: "closer", text: `${t} 끝` },
  ],
});
const okResponse = (): PressAiResponse => ({
  content: [
    {
      type: "web_search_tool_result",
      tool_use_id: "s1",
      content: [{ type: "web_search_result", url: "https://bbc.com/a", title: "t" }],
    },
    {
      type: "text",
      text: JSON.stringify({
        ko: lang("ko"),
        en: lang("en"),
        es: lang("es"),
        sources: [{ outlet: "BBC", title: "기사", url: "https://bbc.com/a" }],
        photoKeyword: "default",
      }),
    },
  ],
  usage: { input_tokens: 1000, output_tokens: 100, server_tool_use: { web_search_requests: 1 } },
  stopReason: "end_turn",
});

function rewriteDeps(opts: { article?: Record<string, unknown> | null; spent?: number; aiFails?: boolean } = {}) {
  const archived: string[] = [];
  const saved: Record<string, unknown>[] = [];
  const copied: string[] = [];
  let aiCalls = 0;
  const deps: RewriteDeps = {
    now: () => NOW,
    limitUsd: 15,
    newSlug: () => "20261201-bbbbbb",
    claimRun: async () => true,
    monthSpentUsd: async () => opts.spent ?? 0,
    addUsage: async () => {},
    request: async () => {
      aiCalls++;
      if (opts.aiFails) throw new Error("down");
      return okResponse();
    },
    saveDraft: async (d) => {
      saved.push(d as unknown as Record<string, unknown>);
    },
    loadPolicyLines: async () => [],
    logInfo: () => {},
    logError: () => {},
    getArticle: async () => (opts.article === undefined ? pressDraft() : opts.article),
    archive: async (slug) => {
      archived.push(slug);
    },
    copyPhoto: async (from, to) => {
      copied.push(`${from}>${to}`);
    },
  };
  return { deps, archived, saved, copied, calls: () => aiCalls };
}

describe("rewritePressDraftCore — 옛 초안은 새 초안이 생겼을 때만 보관", () => {
  it("성공 → 새 초안(rewriteCount 1 · rewriteOf 옛) · 옛 초안 archived", async () => {
    const f = rewriteDeps();
    expect(await rewritePressDraftCore("20261201-aaaaaa", "짧게", f.deps)).toEqual({ outcome: "created", slug: "20261201-bbbbbb" });
    expect(f.saved[0]).toMatchObject({ rewriteCount: 1, rewriteOf: "20261201-aaaaaa", rewriteNote: "짧게", category: "creator" });
    expect(f.archived).toEqual(["20261201-aaaaaa"]);
  });
  it("PR 3 — 새 초안이 생기면 옛 초안의 사진을 새 초안으로 넘긴다 · 못 만들었으면 넘기지 않는다", async () => {
    const f = rewriteDeps();
    await rewritePressDraftCore("20261201-aaaaaa", "짧게", f.deps);
    expect(f.copied).toEqual(["20261201-aaaaaa>20261201-bbbbbb"]);
    const a = rewriteDeps({ aiFails: true });
    await rewritePressDraftCore("20261201-aaaaaa", "짧게", a.deps);
    expect(a.copied).toEqual([]);
  });
  it("NEWS-5 — 옛 초안에 대표가 넣은 요약 띠 · 그림은 새 초안의 같은 자리로 옮겨 저장한다", async () => {
    const band = { type: "hero", kicker: "WORLD", title: "띠", subtitle: "s" };
    const fig = { type: "infographic", chart: "bar", title: "숫자", items: [{ label: "a", value: 3 }, { label: "b", value: 4 }] };
    const old = pressDraft();
    const ko = [band, { type: "lead", text: "옛 훅" }, fig, { type: "closer", text: "옛 끝" }];
    const f = rewriteDeps({ article: { ...old, body: { ko, en: ko, es: [] } } });
    await rewritePressDraftCore("20261201-aaaaaa", "짧게", f.deps);
    const body = f.saved[0].body as Record<string, { type: string }[]>;
    expect(body.ko.map((b) => b.type)).toEqual(["hero", "lead", "infographic", "paragraph", "closer"]);
    expect(body.es.map((b) => b.type)).toEqual(["hero", "lead", "infographic", "paragraph", "closer"]);
  });
  it("AI 실패 · 한도 → 옛 초안 그대로(보관 0)", async () => {
    const a = rewriteDeps({ aiFails: true });
    expect((await rewritePressDraftCore("20261201-aaaaaa", "짧게", a.deps)).outcome).toBe("error");
    expect(a.archived).toEqual([]);
    const b = rewriteDeps({ spent: 99 });
    expect((await rewritePressDraftCore("20261201-aaaaaa", "짧게", b.deps)).outcome).toBe("limit");
    expect(b.archived).toEqual([]);
    expect(b.calls()).toBe(0);
  });
  it("거절(2번 다 씀 · 발행 기사 · 없음)이면 AI 0 · 보관 0", async () => {
    for (const article of [pressDraft({ rewriteCount: 2 }), pressDraft({ status: "published" }), null]) {
      const f = rewriteDeps({ article });
      await expect(rewritePressDraftCore("20261201-aaaaaa", "짧게", f.deps)).rejects.toBeInstanceOf(PressDeskError);
      expect(f.calls()).toBe(0);
      expect(f.archived).toEqual([]);
    }
  });
});

describe("pressUsageView — 한 달 한도 알림 숫자(3-9)", () => {
  it("이번 달 금액은 소수 둘째 자리 · 한도에 닿았는지", () => {
    expect(pressUsageView("2026-12", 0.1245, 15)).toEqual({ month: "2026-12", usd: 0.12, limitUsd: 15, limited: false });
    expect(pressUsageView("2026-12", 15, 15).limited).toBe(true);
    expect(pressUsageView("2026-12", 15.004, 15).usd).toBe(15);
  });
});

// ── 원장 D-153 — 주제와 방향 한 줄 ────────────────────────────────────────────────
describe("normalizePressTopic — 주제 한 줄(D-153)", () => {
  it("없음 · 빈 글자 → 빈 글자(분야 전체)", () => {
    expect(normalizePressTopic(undefined)).toBe("");
    expect(normalizePressTopic(null)).toBe("");
    expect(normalizePressTopic("   ")).toBe("");
  });
  it("앞뒤 빈칸을 지우고 줄바꿈 · 겹친 빈칸은 한 칸으로 — 한 줄", () => {
    expect(normalizePressTopic("  블랙핑크\n서울  공연 ")).toBe("블랙핑크 서울 공연");
  });
  it(`${PRESS_TOPIC_MAX}자까지 · 넘거나 글자가 아니면 bad-topic`, () => {
    expect(normalizePressTopic("가".repeat(PRESS_TOPIC_MAX))).toHaveLength(PRESS_TOPIC_MAX);
    expect(code(() => normalizePressTopic("가".repeat(PRESS_TOPIC_MAX + 1)))).toBe("bad-topic");
    expect(code(() => normalizePressTopic(3))).toBe("bad-topic");
  });
});

describe("다시 쓰기는 옛 초안의 주제를 이어 간다(D-153)", () => {
  it("옛 초안 근거 칸의 주제 → 판단 결과에 topic", () => {
    const withTopic = pressDraft({ evidence: { asOf: "", stats: [{ label: "주제와 방향", value: "서울 공연" }] } });
    expect(planRewrite(withTopic, "짧게").topic).toBe("서울 공연");
    expect(planRewrite(pressDraft(), "짧게")).not.toHaveProperty("topic");
  });
});
