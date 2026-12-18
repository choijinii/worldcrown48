/** NEWS-10 — 번역은 발행 직전에 한 번: 한국어가 마지막 번역 뒤 바뀌었나 · 한국어만 사본. */
import { describe, expect, it } from "vitest";
import { koOnly, koOnlyView, koText, needsTranslation, translationBase } from "@/lib/news/translateOnPublish";

const body = (t: string) => ({ ko: [{ type: "lead" as const, text: t }], en: [{ type: "lead" as const, text: "EN" }], es: [{ type: "lead" as const, text: "ES" }] });
const art = (over: Record<string, unknown> = {}) => ({
  status: "draft",
  title: { ko: "제목", en: "Title", es: "Título" },
  subhead: { ko: "부제", en: "Sub", es: "Sub" },
  body: body("리드"),
  ...over,
});

describe("koText · needsTranslation", () => {
  it("한국어 판만 꺼낸다", () => {
    expect(koText(art())).toEqual({ title: "제목", subhead: "부제", body: [{ type: "lead", text: "리드" }] });
  });
  it("기록과 같으면 번역하지 않는다 · 키 순서만 다르면 같다", () => {
    const base = { subhead: "부제", body: [{ text: "리드", type: "lead" as const }], title: "제목" };
    expect(needsTranslation(art(), base)).toBe(false);
  });
  it("글자 하나라도 다르면 번역한다", () => {
    expect(needsTranslation(art({ body: body("리드.") }), koText(art()))).toBe(true);
  });
  it("기록이 없으면 번역한다(옛 세 언어 초안도 한 번)", () => {
    expect(needsTranslation(art(), null)).toBe(true);
  });
  it("영어 · 스페인어 제목이 비었으면 기록이 같아도 번역한다", () => {
    expect(needsTranslation(art({ title: { ko: "제목", en: "", es: "Título" } }), koText(art()))).toBe(true);
  });
  it("영어 · 스페인어만 바뀐 것은 번역 사유가 아니다", () => {
    expect(needsTranslation(art({ title: { ko: "제목", en: "Changed", es: "x" } }), koText(art()))).toBe(false);
  });
});

describe("translationBase", () => {
  it("초안 — 기사의 translatedKo · 없으면 null", () => {
    expect(translationBase(art())).toBeNull();
    const k = koText(art());
    expect(translationBase(art({ translatedKo: k }))).toEqual(k);
  });
  it("발행된 기사에 기록이 없으면 지면 한국어가 기준", () => {
    expect(translationBase(art({ status: "published" }))).toEqual(koText(art()));
  });
  it("고친 판의 기록이 기사의 기록을 이긴다", () => {
    const r = { title: "고친", subhead: "", body: [] };
    expect(translationBase(art({ status: "published", translatedKo: koText(art()) }), { translatedKo: r })).toEqual(r);
  });
});

describe("koOnly · koOnlyView", () => {
  it("영어 · 스페인어는 빈 글 · 빈 본문", () => {
    const t = koOnly({ title: { ko: "a", en: "b", es: "c" }, subhead: { ko: "s", en: "x", es: "y" }, body: body("z") });
    expect(t).toEqual({ title: { ko: "a", en: "", es: "" }, subhead: { ko: "s", en: "", es: "" }, body: { ko: [{ type: "lead", text: "z" }], en: [], es: [] } });
  });
  it("검사용 사본은 다른 칸을 그대로 두고 글만 한국어 판", () => {
    const v = koOnlyView(art({ slug: "s1", clearedWarnings: [1] }));
    expect(v.slug).toBe("s1");
    expect(v.clearedWarnings).toEqual([1]);
    expect((v.body as { en: unknown[] }).en).toEqual([]);
    expect((v.title as { es: string }).es).toBe("");
  });
});
