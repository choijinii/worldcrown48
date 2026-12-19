/** NEWS-10 — 번역은 발행 직전에 한 번: 한국어가 마지막 번역 뒤 바뀌었나 · 한국어만 사본. */
import { describe, expect, it } from "vitest";
import { koOnly, koOnlyView, koText, needsTranslation, photoSynced, translationBase } from "@/lib/news/translateOnPublish";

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

/**
 * 2026-12-19 실측 — 20261210-d138a6(translatedKo 가 없던 옛 외신)에 사진 한 장만 넣고 [다시 발행] → 지면 한국어와 "다르다"로
 * 다시 번역되어 대표가 넣은 ES 제목이 덮이고 이름이 망가졌다(RESCENE → Lisenne · Won-i → Wonyi). 한국어 글자를 실제로 고쳤을 때만 번역한다.
 */
describe("사진만 바뀐 것은 번역 사유가 아니다(한국어 글자만 본다)", () => {
  const PH = { type: "photo" as const, photo: { photoId: "p1", url: "u", credit: "c" } } as never;
  const PH2 = { type: "photo" as const, photo: { photoId: "p2", url: "u2", credit: "c2" } } as never;
  const lead = (t: string) => ({ type: "lead" as const, text: t });
  const live = art({ status: "published", body: { ko: [lead("리드"), lead("둘")], en: [lead("EN"), lead("TWO")], es: [lead("ES"), lead("DOS")] } });
  it("기록 없는 옛 기사 — 세 판에 사진 한 장을 넣은 고친 판은 번역하지 않는다", () => {
    const work = { ...live, body: { ko: [lead("리드"), PH, lead("둘")], en: [lead("EN"), PH, lead("TWO")], es: [lead("ES"), PH, lead("DOS")] } };
    expect(needsTranslation(work, translationBase(live))).toBe(false);
  });
  it("사진을 바꾸거나 빼도 번역하지 않는다", () => {
    const base = koText({ ...live, body: { ko: [lead("리드"), PH, lead("둘")] } });
    expect(needsTranslation({ ...live, body: { ko: [lead("리드"), PH2, lead("둘")], en: [lead("EN"), PH2, lead("TWO")], es: [lead("ES"), PH2, lead("DOS")] } }, base)).toBe(false);
    expect(needsTranslation(live, base)).toBe(false);
  });
  it("사진과 함께 한국어 글자도 고쳤으면 번역한다", () => {
    const work = { ...live, body: { ko: [lead("리드."), PH, lead("둘")], en: [lead("EN"), PH, lead("TWO")], es: [lead("ES"), PH, lead("DOS")] } };
    expect(needsTranslation(work, translationBase(live))).toBe(true);
  });
  it("영어 판에 사진이 없어도 맞춰 넣을 수 있으면 번역하지 않는다 · 글 조각 수가 어긋나면 번역한다", () => {
    expect(needsTranslation({ ...live, body: { ko: [lead("리드"), PH, lead("둘")], en: [lead("EN"), lead("TWO")], es: [lead("ES"), lead("DOS")] } }, translationBase(live))).toBe(false);
    expect(needsTranslation({ ...live, body: { ko: [lead("리드"), PH, lead("둘")], en: [lead("EN")], es: [lead("ES"), lead("DOS")] } }, translationBase(live))).toBe(true);
  });
  it("photoSynced — 다른 판의 글 조각은 그대로 · 사진은 한국어 판 자리와 값으로", () => {
    expect(photoSynced([lead("리드"), PH, lead("둘")], [lead("EN"), lead("TWO")])).toEqual([lead("EN"), PH, lead("TWO")]);
    expect(photoSynced([lead("리드"), lead("둘")], [lead("EN"), PH2, lead("TWO")])).toEqual([lead("EN"), lead("TWO")]);
    expect(photoSynced([lead("리드"), lead("둘")], [lead("EN")])).toBeNull();
    expect(photoSynced([lead("리드"), { type: "closer", text: "끝" }], [lead("EN"), lead("TWO")])).toBeNull();
  });
});
