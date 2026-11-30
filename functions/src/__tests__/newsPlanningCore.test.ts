/**
 * NEWS-3 PR 3b · 결정 R(대표 2026-11-30) — 사설 · 기획은 대화로 기획한 뒤 만든다(자동 초안 없음).
 *   폼(종류 · 분야 · 대회 여러 개 · 주제와 방향) → 대표 ↔ TIO 대화(우리 데이터만 · 바깥 검색 없음) → [초안 만들기] 1건.
 *   상한: 대화 한 건에 대표 메시지 20개 · 하루 대화 5건 · 초안은 대화 한 건에 1번.
 */
import { describe, expect, it } from "vitest";
import {
  PLANNING_DAILY_LIMIT,
  PLANNING_MAX_MESSAGES,
  buildPlanningSystem,
  planPlanningStart,
  planPlanningMessage,
  runPlanningDraft,
} from "../core/newsPlanningCore";
import { TIO_KIND_SKILLS, TIO_FACT_SHEET } from "../core/tioKnowledge";

const form = { kind: "editorial", category: "kpop", tournamentIds: ["t1"], brief: "올해 K-pop 팬들이 오래 머문 무대가 무엇인지 사설로 쓰고 싶다" };

describe("대화 시작(폼)", () => {
  it("종류(사설 · 기획) · 분야 · 대회(0~5개) · 주제와 방향(1~2,000자)", () => {
    const r = planPlanningStart(form, "op", 1, 0);
    expect(r).toEqual({ ok: true, doc: { kind: "editorial", category: "kpop", tournamentIds: ["t1"], brief: form.brief, messages: [], status: "open", createdBy: "op", createdAt: 1 } });
    expect(planPlanningStart({ ...form, tournamentIds: [] }, "op", 1, 0).ok).toBe(true);
    expect(planPlanningStart({ ...form, kind: "column" }, "op", 1, 0)).toEqual({ ok: false, code: "bad-kind" });
    expect(planPlanningStart({ ...form, brief: " " }, "op", 1, 0)).toEqual({ ok: false, code: "brief-required" });
    expect(planPlanningStart({ ...form, tournamentIds: ["a", "b", "c", "d", "e", "f"] }, "op", 1, 0)).toEqual({ ok: false, code: "too-many-tournaments" });
  });
  it("하루 대화 5건 상한", () => {
    expect(PLANNING_DAILY_LIMIT).toBe(5);
    expect(planPlanningStart(form, "op", 1, 5)).toEqual({ ok: false, code: "daily-limit" });
  });
});

describe("메시지 보내기", () => {
  const open = { ...form, messages: [], status: "open", createdBy: "op", createdAt: 1 };
  it("대표 메시지 20개 상한 · 빈 글 · 초안을 만든 대화는 거절", () => {
    expect(PLANNING_MAX_MESSAGES).toBe(20);
    expect(planPlanningMessage(open, "구성을 제안해 줘").ok).toBe(true);
    const full = { ...open, messages: Array.from({ length: 20 }, (_, i) => [{ role: "user", text: `q${i}` }, { role: "assistant", text: `a${i}` }]).flat() };
    expect(planPlanningMessage(full, "또")).toEqual({ ok: false, code: "message-limit" });
    expect(planPlanningMessage(open, " ")).toEqual({ ok: false, code: "text-required" });
    expect(planPlanningMessage({ ...open, status: "drafted" }, "x")).toEqual({ ok: false, code: "already-drafted" });
  });
  it("TIO 대화 지시 — 사실표 · 우리 데이터만 · 바깥 검색 없음 · 폼 내용", () => {
    const sys = buildPlanningSystem(open as never, "근거 데이터: 1위 방탄소년단 Crown Score 812");
    expect(sys.startsWith(TIO_FACT_SHEET)).toBe(true);
    expect(sys).toContain("바깥 검색을 하지 않는다");
    expect(sys).toContain(form.brief);
    expect(sys).toContain("1위 방탄소년단 Crown Score 812");
  });
});

describe("[초안 만들기] — 대화 기록 + 폼 → 1~4층 + 사설 · 기획 장 → 초안 1건", () => {
  it("사설 · 기획 3층 장이 있다", () => {
    expect(TIO_KIND_SKILLS.editorial).toContain("[3층 · 사설]");
    expect(TIO_KIND_SKILLS.feature).toContain("[3층 · 기획]");
  });
  it("초안 1건(template editorial · origin manual_planned · draft) · 지시문에 대화 · 생성 뒤 검사 그대로", async () => {
    const conv = { ...form, messages: [{ role: "user", text: "구성을 제안해 줘" }, { role: "assistant", text: "세 문단으로 가자" }], status: "open", createdBy: "op", createdAt: 1 };
    const prompts: string[] = [];
    const fake = async (p: string) => {
      prompts.push(p);
      if (/번역/.test(p) && /\((en|es)\)/.test(p)) return JSON.stringify({ title: "T", subhead: "S", body: [{ type: "lead", text: "l" }] });
      return JSON.stringify({ title: "팬들이 오래 머문 무대", subhead: "부제", blocks: [{ type: "lead", text: "애정 전쟁" }] });
    };
    const d = await runPlanningDraft(conv as never, { slug: "20261201-abcdef", data: "근거 데이터", policyLines: [], createMessage: fake });
    expect(d).toMatchObject({ template: "editorial", origin: "manual_planned", status: "draft" });
    expect(prompts[0]).toContain("[3층 · 사설]");
    expect(prompts[0]).toContain("세 문단으로 가자");
    expect(prompts[0]).toContain(form.brief);
    expect(d.checkWarnings).toContainEqual({ rule: "forbidden_word", lang: "ko", field: "body.0", match: "전쟁" });
  });
  it("초안을 이미 만든 대화는 거절", async () => {
    await expect(runPlanningDraft({ ...form, messages: [], status: "drafted" } as never, { slug: "s", data: "", policyLines: [], createMessage: async () => "" })).rejects.toThrow("already-drafted");
  });
});
