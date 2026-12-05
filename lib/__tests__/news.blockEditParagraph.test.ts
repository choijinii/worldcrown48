/**
 * PRESS-1 PR 2-2 — 단락 ＋/− · 빈 단락 버리기 · 세 언어 함께(대표 2026-12-06 (가): 세 언어 단락 순서가 같을 때만 함께, 다르면 보는 언어만).
 */
import { describe, expect, it } from "vitest";
import {
  insertParagraphAfter,
  removeParagraph,
  canRemoveBlock,
  dropEmptyParagraphs,
  applyAcrossLangs,
} from "../news/blockEdit";
import type { ArticleBlock, LocalizedBlocks } from "../news/articleDoc";

const seq = (): ArticleBlock[] => [
  { type: "lead", text: "L" },
  { type: "paragraph", text: "P1" },
  { type: "closer", text: "C" },
];

describe("insertParagraphAfter / removeParagraph", () => {
  it("inserts an empty paragraph right after the index, immutably", () => {
    const b = seq();
    const next = insertParagraphAfter(b, 0);
    expect(next.map((x) => x.type)).toEqual(["lead", "paragraph", "paragraph", "closer"]);
    expect(next[1]).toEqual({ type: "paragraph", text: "" });
    expect(b).toHaveLength(3);
  });
  it("removes only paragraphs — lead · closer · stats · matchups are a no-op", () => {
    const b: ArticleBlock[] = [...seq(), { type: "stats", items: [] }, { type: "matchups", pairs: [], note: "" }];
    expect(removeParagraph(b, 0)).toBe(b);
    expect(removeParagraph(b, 2)).toBe(b);
    expect(removeParagraph(b, 3)).toBe(b);
    expect(removeParagraph(b, 4)).toBe(b);
  });
  it("allows removing the only paragraph (lead and closer remain)", () => {
    expect(removeParagraph(seq(), 1).map((x) => x.type)).toEqual(["lead", "closer"]);
  });
  it("canRemoveBlock is true only for paragraph", () => {
    expect(seq().map(canRemoveBlock)).toEqual([false, true, false]);
  });
});

describe("dropEmptyParagraphs", () => {
  it("drops blank/whitespace paragraphs in every language, keeps other empty blocks", () => {
    const body: LocalizedBlocks = {
      ko: [{ type: "lead", text: "" }, { type: "paragraph", text: "  " }, { type: "paragraph", text: "x" }],
      en: [{ type: "paragraph", text: "" }],
      es: [],
    };
    const out = dropEmptyParagraphs(body);
    expect(out.ko).toEqual([{ type: "lead", text: "" }, { type: "paragraph", text: "x" }]);
    expect(out.en).toEqual([]);
    expect(out.es).toEqual([]);
  });
});

describe("applyAcrossLangs — 세 언어 순서가 같을 때만 함께", () => {
  const same = (): LocalizedBlocks => ({ ko: seq(), en: seq(), es: seq() });
  it("＋ adds an empty paragraph at the same place in all three when structures match", () => {
    const out = applyAcrossLangs(same(), "ko", (b) => insertParagraphAfter(b, 1));
    for (const l of ["ko", "en", "es"] as const) {
      expect(out.body[l].map((x) => x.type)).toEqual(["lead", "paragraph", "paragraph", "closer"]);
    }
    expect(out.together).toBe(true);
  });
  it("− removes the same paragraph in all three when structures match", () => {
    const out = applyAcrossLangs(same(), "en", (b) => removeParagraph(b, 1));
    for (const l of ["ko", "en", "es"] as const) expect(out.body[l].map((x) => x.type)).toEqual(["lead", "closer"]);
  });
  it("only the current language changes when the block order differs", () => {
    const body: LocalizedBlocks = { ko: seq(), en: [{ type: "lead", text: "L" }, { type: "closer", text: "C" }], es: seq() };
    const out = applyAcrossLangs(body, "ko", (b) => removeParagraph(b, 1));
    expect(out.together).toBe(false);
    expect(out.body.ko.map((x) => x.type)).toEqual(["lead", "closer"]);
    expect(out.body.es).toBe(body.es);
    expect(out.body.en).toBe(body.en);
  });
  it("an empty other language counts as different (only the current one changes)", () => {
    const body: LocalizedBlocks = { ko: seq(), en: seq(), es: [] };
    const out = applyAcrossLangs(body, "ko", (b) => insertParagraphAfter(b, 0));
    expect(out.together).toBe(false);
    expect(out.body.en).toBe(body.en);
  });
  it("other languages keep their own text (only structure is mirrored)", () => {
    const body = same();
    body.en = [{ type: "lead", text: "EL" }, { type: "paragraph", text: "EP" }, { type: "closer", text: "EC" }];
    const out = applyAcrossLangs(body, "ko", (b) => insertParagraphAfter(b, 1));
    expect(out.body.en.map((x) => (x as { text: string }).text)).toEqual(["EL", "EP", "", "EC"]);
  });
});
