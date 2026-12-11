/**
 * ND-1 §3 #4 — generateNewsDraft cores: rate limit 20/KST일 + draft assembly
 * (origin 기록 · draft-only). AC 7 · AC 1.
 *
 * The callable itself is a thin Firestore/Anthropic adapter (emulator-integration
 * tested in Phase 7); its DECISIONS live in these injected-dep cores:
 *   - newsRateLimit: pure "count < 20 today?" + docId + error-code contract
 *   - assembleLocalizedDraft: Haiku reply → parse → translate → 3-lang DRAFT
 */
import { describe, expect, it, vi } from "vitest";
import {
  NEWS_DAILY_LIMIT,
  NEWS_ERROR_CODES,
  decideNewsGeneration,
  newsRateDocId,
} from "../core/newsRateLimit";
import { assembleLocalizedDraft } from "../core/newsDraftPipeline";
import { NewsDraftParseError, parseNewsDraftReply } from "../core/newsDraftAssembly";

describe("newsRateLimit — 20/KST일 (AC 7)", () => {
  it("allows below the limit, rejects at/above it", () => {
    expect(decideNewsGeneration(0).status).toBe("allowed");
    expect(decideNewsGeneration(19).status).toBe("allowed");
    expect(decideNewsGeneration(20).status).toBe("limit_reached");
    expect(decideNewsGeneration(21).status).toBe("limit_reached");
  });
  it("exposes the limit as 20 and a stable error code", () => {
    expect(NEWS_DAILY_LIMIT).toBe(20);
    expect(NEWS_ERROR_CODES.DAILY_LIMIT).toBe("news_daily_limit");
  });
  it("keys the counter per uid + KST day", () => {
    expect(newsRateDocId("admin1", "2026-07-22")).toBe("admin1_2026-07-22");
  });
});

// A fake createMessage that answers BOTH the draft prompt and the per-language
// translation prompts (translation prompts carry a "(en)"/"(es)" + 번역 marker).
function fakeMessage(prompt: string): string {
  const isTranslate = /번역/.test(prompt) && /\((en|es)\)/.test(prompt);
  if (isTranslate) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({
      title: `T-${l}`,
      subhead: `S-${l}`,
      body: [{ type: "lead", text: `lead-${l}` }],
    });
  }
  // draft reply — OUTPUT_SPEC uses "blocks"
  return JSON.stringify({
    title: "여름 차트가 움직였다",
    subhead: "48곡이 한 무대에",
    blocks: [{ type: "lead", text: "지난주 순위는 세 번 바뀌었다." }],
  });
}

describe("assembleLocalizedDraft — draft-only + origin 기록 (AC 1)", () => {
  const args = {
    slug: "20260722-a1b2c3",
    template: "open" as const,
    origin: "manual_ai" as const,
    sourceLang: "ko" as const,
    prompt: "[오픈 기사] ... 스타일가이드 ...",
    evidence: { asOf: "2026-07-22 08:00 KST", stats: [{ label: "C", value: "48" }] },
    tournamentId: "t1",
  };

  it("produces a DRAFT (never published) with the origin recorded", async () => {
    const doc = await assembleLocalizedDraft(args, {
      createMessage: vi.fn(fakeMessage),
    });
    expect(doc.status).toBe("draft");
    expect(doc.publishedAt).toBeNull();
    expect(doc.origin).toBe("manual_ai");
    expect(doc.tournamentId).toBe("t1");
  });

  it("lands 3-language (source authored + en/es translated)", async () => {
    const doc = await assembleLocalizedDraft(args, {
      createMessage: vi.fn(fakeMessage),
    });
    expect(doc.title.ko).toBe("여름 차트가 움직였다");
    expect(doc.title.en).toBe("T-en");
    expect(doc.title.es).toBe("T-es");
    expect(doc.body.ko[0]).toEqual({ type: "lead", text: "지난주 순위는 세 번 바뀌었다." });
    expect((doc.body.en[0] as { text: string }).text).toBe("lead-en");
  });

  it("carries the evidence snapshot into the doc", async () => {
    const doc = await assembleLocalizedDraft(args, {
      createMessage: vi.fn(fakeMessage),
    });
    expect(doc.evidence.stats[0]).toEqual({ label: "C", value: "48" });
    expect(doc.evidence.asOf).toBe("2026-07-22 08:00 KST");
  });

  // NAME-I18N-1 (원장 D-61) — 이름 표가 번역 호출까지 닿아야 en·es 기사가 공식 철자를 쓴다.
  it("names 를 en·es 번역 호출에 넘긴다", async () => {
    const seen: string[] = [];
    await assembleLocalizedDraft(
      { ...args, names: [{ ko: "뉴진스", en: "NewJeans" }] },
      {
        createMessage: vi.fn(async (p: string) => {
          seen.push(p);
          return fakeMessage(p);
        }),
      },
    );
    const translates = seen.filter((p) => /번역/.test(p) && /\((en|es)\)/.test(p));
    expect(translates).toHaveLength(2);
    for (const p of translates) expect(p).toContain("뉴진스 → NewJeans");
  });

  it("throws when the draft reply has no usable blocks", async () => {
    const createMessage = vi.fn(async (p: string) =>
      /번역/.test(p) ? fakeMessage(p) : JSON.stringify({ title: "x", subhead: "y", blocks: [] }),
    );
    await expect(assembleLocalizedDraft(args, { createMessage })).rejects.toThrow();
  });
});

/** NEWS-4 PR 4a — 템플릿 그물: hero 는 뺌 · lead 가 없으면 첫 문단을 lead 로 · 그림 조각은 옳은 것만 2개까지. */
describe("parseNewsDraftReply — 템플릿 그물", () => {
  const fig = (title: string) => ({ type: "infographic", chart: "bar", title, items: [{ label: "A", value: 812 }] });
  const reply = (blocks: unknown[]) => JSON.stringify({ title: "제목", subhead: "부제", blocks });
  const types = (blocks: unknown[]) => parseNewsDraftReply(reply(blocks)).body.map((b) => b.type);

  it("hero 는 빼고 나머지 순서는 그대로", () => {
    expect(types([{ type: "hero", kicker: "k", title: "t", subtitle: "s" }, { type: "lead", text: "훅" }, { type: "paragraph", text: "812" }, fig("그림"), { type: "closer", text: "끝" }])).toEqual([
      "lead",
      "paragraph",
      "infographic",
      "closer",
    ]);
  });
  it("그림 조각이 셋이면 앞의 둘만 남긴다", () => {
    const body = parseNewsDraftReply(reply([{ type: "lead", text: "훅" }, fig("1"), fig("2"), fig("3"), { type: "closer", text: "끝" }])).body;
    expect(body.filter((b) => b.type === "infographic").map((b) => (b as { title: string }).title)).toEqual(["1", "2"]);
  });
  it("모양이 틀린 그림 조각은 빼고 초안은 만든다", () => {
    expect(types([{ type: "lead", text: "훅" }, { type: "infographic", chart: "timeline", title: "x", items: [] }, { type: "closer", text: "끝" }])).toEqual(["lead", "closer"]);
  });
  it("lead 가 없으면 첫 문단을 lead 로 바로잡는다(초안을 버리지 않는다)", () => {
    expect(types([{ type: "paragraph", text: "문단 1" }, { type: "paragraph", text: "문단 2" }, { type: "closer", text: "끝" }])).toEqual(["lead", "paragraph", "closer"]);
  });
  it("글 조각이 하나도 없으면 거절한다", () => {
    expect(() => parseNewsDraftReply(reply([fig("그림만")]))).toThrow(NewsDraftParseError);
  });
});

describe("assembleLocalizedDraft — 처음 재료(draftSeed)를 초안에 남긴다", () => {
  const msg = (prompt: string) =>
    /번역/.test(prompt)
      ? JSON.stringify({ title: "T", subhead: "S", body: [{ type: "lead", text: "l" }, { type: "closer", text: "c" }] })
      : JSON.stringify({ title: "제목", subhead: "부제", blocks: [{ type: "lead", text: "훅" }, { type: "closer", text: "끝" }] });
  const base = { slug: "20261211-a1b2c3", template: "open" as const, origin: "event_open" as const, sourceLang: "ko" as const, prompt: "p", evidence: { asOf: "x", stats: [] } };

  it("seed 를 넘기면 draftSeed 칸에 그대로", async () => {
    const doc = await assembleLocalizedDraft({ ...base, seed: { kind: "open", data: "근거 데이터 …" } }, { createMessage: vi.fn(msg) });
    expect(doc.draftSeed).toEqual({ kind: "open", data: "근거 데이터 …" });
  });
  it("seed 가 없으면 칸도 없다", async () => {
    const doc = await assembleLocalizedDraft(base, { createMessage: vi.fn(msg) });
    expect("draftSeed" in doc).toBe(false);
  });
});
