/**
 * NEWS-5 — [템플릿 다시 적용] · [다시 쓰기] 뒤에도 대표가 넣은 그림 · 요약 띠가 남는다(keepDeskFigures).
 * 자리 = 그 조각 앞의 글 조각(lead · paragraph · closer) 수 · 새 글이 짧으면 클로저 앞.
 */
import { describe, expect, it } from "vitest";
import { keepDeskFigures } from "../news/deskKeep";
import type { ArticleBlock, HeroBlock, LocalizedBlocks } from "../news/articleDoc";
import type { InfographicBlock } from "../news/infographic";

const fig = (title: string): InfographicBlock => ({ type: "infographic", chart: "bar", title, items: [{ label: "A", value: 1 }, { label: "B", value: 2 }] });
const BAND: HeroBlock = { type: "hero", kicker: "K", title: "띠", subtitle: "s" };
const text = (l: string, n: number): ArticleBlock[] => [
  { type: "lead", text: `L-${l}` },
  ...Array.from({ length: n }, (_, i) => ({ type: "paragraph" as const, text: `P${i}-${l}` })),
  { type: "closer", text: `C-${l}` },
];
const types = (bs: ArticleBlock[]) => bs.map((b) => (b.type === "infographic" ? `fig:${(b as InfographicBlock).title}` : b.type));

describe("keepDeskFigures", () => {
  it("옛 판에 그림 · 띠가 없으면 새 판 그대로(AI 그림 포함)", () => {
    const old: LocalizedBlocks = { ko: text("ko", 2), en: text("en", 2), es: text("es", 2) };
    const fresh: LocalizedBlocks = { ko: [...text("ko", 1), fig("AI")], en: text("en", 1), es: text("es", 1) };
    expect(keepDeskFigures(old, fresh)).toEqual(fresh);
  });

  it("띠는 맨 위 · 그림은 같은 글 조각 뒤 · AI 의 새 그림은 버린다 · 세 언어 각자 그 판 글자", () => {
    const ko = text("ko", 3);
    ko.splice(2, 0, fig("ko1")); // 리드 · P0 뒤
    ko.unshift(BAND);
    const en = text("en", 3);
    en.splice(2, 0, fig("en1"));
    en.unshift({ ...BAND, title: "band" });
    const old: LocalizedBlocks = { ko, en, es: [] };
    const fresh: LocalizedBlocks = { ko: [...text("ko", 2), fig("AI")], en: text("en", 2), es: text("es", 2) };
    const out = keepDeskFigures(old, fresh);
    expect(types(out.ko)).toEqual(["hero", "lead", "paragraph", "fig:ko1", "paragraph", "closer"]);
    expect(types(out.en)).toEqual(["hero", "lead", "paragraph", "fig:en1", "paragraph", "closer"]);
    expect((out.en[0] as HeroBlock).title).toBe("band");
    // 옛 판이 빈 언어는 한국어 조각으로 채운다(그 판 글자가 없으니).
    expect(types(out.es)).toEqual(["hero", "lead", "paragraph", "fig:ko1", "paragraph", "closer"]);
  });

  it("새 글이 짧으면 클로저 앞으로 모은다", () => {
    const ko = text("ko", 4);
    ko.splice(5, 0, fig("late")); // P3 뒤(글 조각 5개 뒤)
    const old: LocalizedBlocks = { ko, en: [], es: [] };
    const fresh: LocalizedBlocks = { ko: text("ko", 1), en: text("en", 1), es: text("es", 1) };
    expect(types(keepDeskFigures(old, fresh).ko)).toEqual(["lead", "paragraph", "fig:late", "closer"]);
  });

  it("그림 두 개 · 순서 유지 · 상한 2 를 넘지 않는다", () => {
    const ko = [{ type: "lead", text: "L" }, fig("a"), { type: "paragraph", text: "P" }, fig("b"), { type: "closer", text: "C" }] as ArticleBlock[];
    const fresh: LocalizedBlocks = { ko: [...text("ko", 2), fig("AI1"), fig("AI2")], en: [], es: [] };
    const out = keepDeskFigures({ ko, en: [], es: [] }, fresh);
    expect(types(out.ko)).toEqual(["lead", "fig:a", "paragraph", "fig:b", "paragraph", "closer"]);
  });
});

describe("NEWS-11 — 본문 사진도 남는다", () => {
  it("문단 P0 뒤 사진이 새 글의 같은 자리에 남는다(세 언어)", () => {
    const photo = { type: "photo" as const, photo: { url: "https://img.test/p.jpg", author: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, kind: "upload" as const, credit: "c" } };
    const ko = text("ko", 3);
    ko.splice(2, 0, photo);
    const old: LocalizedBlocks = { ko, en: [], es: [] };
    const fresh: LocalizedBlocks = { ko: text("ko", 2), en: text("en", 2), es: text("es", 2) };
    const out = keepDeskFigures(old, fresh);
    for (const l of ["ko", "en", "es"] as const) expect(types(out[l])).toEqual(["lead", "paragraph", "photo", "paragraph", "closer"]);
  });
});
