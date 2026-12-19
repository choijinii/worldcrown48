/**
 * 원장 D-155 보충(대표 결정 2026-12-19) — 2층 문체 스킬 8번 끝맺음 줄이 모든 기사 종류 · [다시 쓰기] · [템플릿 다시 적용] ·
 * 사설 · 기획 대화 · 외신 지시문에 들어간다.
 */
import { describe, expect, it } from "vitest";
import { TIO_ENDING_RULE_LINES, TIO_KIND_SKILLS, TIO_STYLE_SKILL, buildTioPrompt, type NewsKind } from "../core/tioKnowledge";
import { buildNewsRewritePrompt } from "../core/newsRewriteCore";
import { buildReapplyPrompt } from "../core/newsReapplyCore";
import { buildPlanningSystem } from "../core/newsPlanningCore";
import { buildPressPrompt } from "../core/pressPrompt";

const RULE =
  "8. 끝맺음 — 한국어 본문(리드 · 문단 · 킥 · 클로저 · 요약 띠 · 인포그래픽 설명)의 모든 문장은 '-습니다 · -ㅂ니다'로 끝낸다.";
const TITLE_RULE = "제목 · 부제는 '-다' · '-습니다'로 끝내지 않는 짧은 꼴로 쓴다.";

const article = {
  title: { ko: "제목", en: "", es: "" },
  subhead: { ko: "부제", en: "", es: "" },
  body: { ko: [{ type: "lead", text: "리드입니다." }], en: [], es: [] },
  draftSeed: { evidence: "근거" },
};

describe("2층 8번 끝맺음 줄", () => {
  it("대표 글 그대로 · 2층 안 · 8개 지침", () => {
    expect(TIO_ENDING_RULE_LINES[0]).toBe(RULE);
    expect(TIO_ENDING_RULE_LINES[1].trim()).toBe(TITLE_RULE);
    expect(TIO_STYLE_SKILL).toContain(RULE);
    expect(TIO_STYLE_SKILL).toContain(TITLE_RULE);
    expect(TIO_STYLE_SKILL).toContain("다음 8개 지침");
  });
  it.each(Object.keys(TIO_KIND_SKILLS) as NewsKind[])("기사 종류 %s 의 지시문에 들어간다", (kind) => {
    expect(buildTioPrompt({ kind, task: "할 일", policyLines: [], data: "" })).toContain(RULE);
  });
  it("[다시 쓰기] · [템플릿 다시 적용] · 외신 지시문에 들어간다", () => {
    expect(buildNewsRewritePrompt({ kind: "result", article, note: "짧게", policyLines: [] })).toContain(RULE);
    expect(buildReapplyPrompt({ kind: "result", article, policyLines: [] })).toContain(RULE);
    expect(buildReapplyPrompt({ kind: "press", article, policyLines: [] })).toContain(RULE);
    expect(buildPressPrompt({ category: "kpop", todayKst: "2026-12-19", policyLines: [] })).toContain(RULE);
  });
  it("사설 · 기획 대화 지시문에 들어간다", () => {
    const doc = { kind: "editorial", category: "kpop", brief: "주제", messages: [], status: "open" } as unknown as Parameters<typeof buildPlanningSystem>[0];
    expect(buildPlanningSystem(doc, "")).toContain(RULE);
  });
});
