/**
 * NEWS-4 PR 4a — 그림 조각(막대 · 원)이 기사 조각 묶음에 들어간다(대표 결정 2026-12-10 "가").
 */
import { describe, expect, it } from "vitest";
import { validateBlocks, type ArticleBlock } from "@/lib/news/articleDoc";

const lead: ArticleBlock = { type: "lead", text: "훅" };
const bar: ArticleBlock = { type: "infographic", chart: "bar", title: "Crown Score", items: [{ label: "A", value: 812 }, { label: "B", value: 640 }] };

describe("validateBlocks — 그림 조각", () => {
  it("옳은 막대 그림 조각은 통과한다", () => {
    expect(validateBlocks([lead, bar])).toEqual({ ok: true });
  });
  it("항목이 없는 그림 조각은 거절한다", () => {
    const bad = { type: "infographic", chart: "bar", title: "x", items: [] } as unknown as ArticleBlock;
    expect(validateBlocks([lead, bad]).ok).toBe(false);
  });
  it("항목이 하나뿐인 원 그림은 거절한다", () => {
    const bad = { type: "infographic", chart: "pie", title: "x", items: [{ label: "A", value: 1 }] } as unknown as ArticleBlock;
    expect(validateBlocks([lead, bad]).ok).toBe(false);
  });
});
