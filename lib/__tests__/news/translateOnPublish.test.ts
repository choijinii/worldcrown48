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

/**
 * TIOZ-CHECK-2(2026-12-22) — 20261221-d80ba3: 영어 그림 설명 줄만 [넣기]로 고쳤더니 편집기가 다른 판의 같은 그림을 맞추며
 * 한국어 그림의 highlight:false 두 칸을 뺐다(뜻은 같음). 서버가 "한국어가 바뀌었다"로 읽고 다시 번역해 대표가 고친 영어를 덮었다.
 * 그림 조각은 글자(제목 · 설명 · 주석 · 항목 이름 · 항목 글 · 가로 칸 이름 · 선 이름)만 비교한다 — 숫자 · 강조 · 기준값은 편집기가 세 판에 함께 맞춘다.
 */
describe("그림 조각은 글자만 비교한다(TIOZ-CHECK-2)", () => {
  const fig = (over: Record<string, unknown> = {}) => ({
    type: "infographic" as const,
    chart: "bar",
    title: "상위 3개 엔트리",
    desc: "기준시각 09:15",
    items: [
      { label: "ULINE DANCE", value: 482, highlight: true },
      { label: "ariscool", value: 463, highlight: false },
    ],
    ...over,
  });
  const withFig = (f: Record<string, unknown>) => art({ body: { ko: [{ type: "lead", text: "리드" }, f], en: [{ type: "lead", text: "EN" }, fig()], es: [{ type: "lead", text: "ES" }, fig()] } });
  const base = koText(withFig(fig()));
  it("highlight:false 가 빠진 것만으로는 번역하지 않는다", () => {
    const f = fig({ items: [{ label: "ULINE DANCE", value: 482, highlight: true }, { label: "ariscool", value: 463 }] });
    expect(needsTranslation(withFig(f), base)).toBe(false);
  });
  it("숫자 · 강조만 바뀐 것은 번역하지 않는다(편집기가 세 판에 함께 맞춘다)", () => {
    const f = fig({ items: [{ label: "ULINE DANCE", value: 500 }, { label: "ariscool", value: 463, highlight: true }], max: 600 });
    expect(needsTranslation(withFig(f), base)).toBe(false);
  });
  it("그림의 한국어 글자(제목 · 설명 · 항목 이름)가 바뀌면 번역한다", () => {
    expect(needsTranslation(withFig(fig({ title: "상위 세 엔트리" })), base)).toBe(true);
    expect(needsTranslation(withFig(fig({ desc: "기준시각 09:16" })), base)).toBe(true);
    expect(needsTranslation(withFig(fig({ items: [{ label: "율린 댄스", value: 482, highlight: true }, { label: "ariscool", value: 463 }] })), base)).toBe(true);
  });
  it("항목이 늘거나 줄면 번역한다", () => {
    expect(needsTranslation(withFig(fig({ items: [{ label: "ULINE DANCE", value: 482, highlight: true }] })), base)).toBe(true);
  });
});

/** NEWS-13(쪽지 D-183) — 요약 카드 단위 · 덧붙이는 글 · 타임라인 사건 제목 · 덧붙이는 글도 번역 사유 · 숫자 · 날짜만 바뀐 것은 아니다. */
describe("NEWS-13 — 요약 카드 · 타임라인도 글자만 비교한다", () => {
  const sum = (over: Record<string, unknown> = {}) => ({
    type: "infographic" as const,
    chart: "summary",
    title: "한눈에",
    items: [
      { value: 1, unit: "위", label: "차트", highlight: true },
      { value: 11, unit: "회", label: "연속", note: "발표 기준" },
    ],
    ...over,
  });
  const tl = (over: Record<string, unknown> = {}) => ({
    type: "infographic" as const,
    chart: "timeline",
    title: "흐름",
    events: [
      { date: { y: 2026, m: 11, d: 26 }, title: "런칭" },
      { date: { y: 2026, m: 12, d: 3 }, title: "첫 발표", note: "48강" },
      { date: { y: 2026, m: 12, d: 31 }, title: "마감" },
    ],
    ...over,
  });
  const withFig = (f: Record<string, unknown>) => art({ body: { ko: [{ type: "lead", text: "리드" }, f], en: [{ type: "lead", text: "EN" }, f], es: [{ type: "lead", text: "ES" }, f] } });
  it("요약 카드 숫자 · 강조만 바뀐 것은 번역하지 않는다 · 단위 · 덧붙이는 글이 바뀌면 번역한다", () => {
    const base = koText(withFig(sum()));
    expect(needsTranslation(withFig(sum({ items: [{ value: 2, unit: "위", label: "차트" }, { value: 11, unit: "회", label: "연속", note: "발표 기준", highlight: true }] })), base)).toBe(false);
    expect(needsTranslation(withFig(sum({ items: [{ value: 1, unit: "등", label: "차트", highlight: true }, { value: 11, unit: "회", label: "연속", note: "발표 기준" }] })), base)).toBe(true);
    expect(needsTranslation(withFig(sum({ items: [{ value: 1, unit: "위", label: "차트", highlight: true }, { value: 11, unit: "회", label: "연속", note: "발표마다" }] })), base)).toBe(true);
  });
  it("타임라인 날짜만 바뀐 것은 번역하지 않는다 · 사건 제목 · 덧붙이는 글이 바뀌면 번역한다", () => {
    const base = koText(withFig(tl()));
    const ev = tl().events;
    expect(needsTranslation(withFig(tl({ events: ev.map((e, i) => (i === 0 ? { ...e, date: { y: 2026, m: 11, d: 27 } } : e)) })), base)).toBe(false);
    expect(needsTranslation(withFig(tl({ events: ev.map((e, i) => (i === 0 ? { ...e, title: "문 열기" } : e)) })), base)).toBe(true);
    expect(needsTranslation(withFig(tl({ events: ev.map((e, i) => (i === 1 ? { ...e, note: "둘째 주" } : e)) })), base)).toBe(true);
  });
});
