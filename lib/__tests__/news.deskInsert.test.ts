/**
 * NEWS-5 — 뉴스데스크 ＋ 고르기(문단 · 인포그래픽 · 요약 띠) · 입력 칸 ↔ 조각 · 세 언어 같은 자리 · 상한 · 저장 전 검사.
 */
import { describe, expect, it } from "vitest";
import {
  insertKinds,
  emptyFigureForm,
  formFromInfographic,
  infographicFromForm,
  emptyBandForm,
  formFromBand,
  bandFromForm,
  insertBlockAcrossLangs,
  replaceBlockAcrossLangs,
  removeBlockAcrossLangs,
  deskBodyProblem,
  type FigureForm,
} from "../news/deskInsert";
import { canRemoveBlock } from "../news/blockEdit";
import { INFOGRAPHIC_MAX_PER_ARTICLE, SUMMARY_BAND_MAX_PER_ARTICLE, type InfographicBlock } from "../news/infographic";
import type { ArticleBlock, HeroBlock, LocalizedBlocks } from "../news/articleDoc";

const FIG: InfographicBlock = { type: "infographic", chart: "bar", title: "점수", items: [{ label: "A", value: 812, highlight: true }, { label: "B", value: 640 }] };
const BAND: HeroBlock = { type: "hero", kicker: "CHART", title: "한 줄 제목", subtitle: "설명" };
const seq = (l: string): ArticleBlock[] => [
  { type: "lead", text: `L-${l}` },
  { type: "paragraph", text: `P1-${l}` },
  { type: "paragraph", text: `P2-${l}` },
  { type: "closer", text: `C-${l}` },
];
const body3 = (): LocalizedBlocks => ({ ko: seq("ko"), en: seq("en"), es: seq("es") });
const form = (over: Partial<FigureForm> = {}): FigureForm => ({
  ...emptyFigureForm(),
  title: "점수",
  items: [
    { label: "A", value: "812", highlight: true },
    { label: "B", value: "640", highlight: false },
  ],
  ...over,
});

describe("상한 — 그림 2개 · 띠 1개", () => {
  it("값은 2 · 1", () => {
    expect(INFOGRAPHIC_MAX_PER_ARTICLE).toBe(2);
    expect(SUMMARY_BAND_MAX_PER_ARTICLE).toBe(1);
  });
  it("그림이 2개면 인포그래픽이 꺼지고, 띠가 있으면 요약 띠가 꺼진다 · 문단은 늘 켜짐", () => {
    expect(insertKinds(seq("ko"))).toEqual({ paragraph: true, infographic: true, band: true, photo: true });
    expect(insertKinds([...seq("ko"), FIG])).toEqual({ paragraph: true, infographic: true, band: true, photo: true });
    expect(insertKinds([...seq("ko"), FIG, FIG])).toEqual({ paragraph: true, infographic: false, band: true, photo: true });
    expect(insertKinds([BAND, ...seq("ko")])).toEqual({ paragraph: true, infographic: true, band: false, photo: true });
  });
});

describe("입력 칸 → 인포그래픽 조각", () => {
  it("막대 · 강조 · 숫자(쉼표 · 소수)", () => {
    const b = infographicFromForm(form({ desc: " 12월 발표 ", items: [{ label: "A", value: "1,204", highlight: true }, { label: "B", value: "31.5", highlight: false }] }));
    expect(b).toEqual({ type: "infographic", chart: "bar", title: "점수", desc: "12월 발표", items: [{ label: "A", value: 1204, highlight: true }, { label: "B", value: 31.5 }] });
  });
  it("항목이 2개 미만이면 넣지 못한다(null)", () => {
    expect(infographicFromForm(form({ items: [{ label: "A", value: "1", highlight: false }] }))).toBeNull();
  });
  it("이름 · 숫자를 모두 비운 줄은 버린다 — 남은 2줄로 넣는다", () => {
    const b = infographicFromForm(form({ items: [{ label: "A", value: "3", highlight: false }, { label: "", value: "", highlight: false }, { label: "B", value: "4", highlight: false }] }));
    expect((b as ValueInfographic | null)?.items.map((i) => i.label)).toEqual(["A", "B"]);
  });
  it("한쪽만 빈 줄 · 숫자가 아닌 값 · 음수 · 제목 없음은 넣지 못한다", () => {
    expect(infographicFromForm(form({ items: [{ label: "A", value: "3", highlight: false }, { label: "B", value: "", highlight: false }] }))).toBeNull();
    expect(infographicFromForm(form({ items: [{ label: "A", value: "3", highlight: false }, { label: "B", value: "x", highlight: false }] }))).toBeNull();
    expect(infographicFromForm(form({ items: [{ label: "A", value: "3", highlight: false }, { label: "B", value: "-1", highlight: false }] }))).toBeNull();
    expect(infographicFromForm(form({ title: "  " }))).toBeNull();
  });
  it("원 — 합이 0 이면 넣지 못한다", () => {
    expect(infographicFromForm(form({ chart: "pie" }))?.chart).toBe("pie");
    expect(infographicFromForm(form({ chart: "pie", items: [{ label: "A", value: "0", highlight: false }, { label: "B", value: "0", highlight: false }] }))).toBeNull();
  });
  it("상한(8줄)을 넘으면 넣지 못한다", () => {
    const items = Array.from({ length: 9 }, (_, i) => ({ label: `x${i}`, value: String(i + 1), highlight: false }));
    expect(infographicFromForm(form({ items }))).toBeNull();
  });
  it("AI 가 만든 그림을 열어 고쳐도 그림 아래 설명(note) · 기준값(max)은 남는다", () => {
    const ai: InfographicBlock = { ...FIG, note: "발표 기준", max: 1000 };
    const f = formFromInfographic(ai);
    expect(f.items[0]).toEqual({ label: "A", value: "812", highlight: true, src: 0 });
    expect(infographicFromForm({ ...f, title: "고친 제목" }, ai)).toEqual({ ...ai, title: "고친 제목" });
  });
  it("빈 입력 칸은 막대 · 빈 줄 2개로 시작한다", () => {
    expect(emptyFigureForm()).toEqual({
      chart: "bar",
      title: "",
      desc: "",
      items: [{ label: "", value: "", highlight: false }, { label: "", value: "", highlight: false }],
      points: [{ label: "" }, { label: "" }],
      series: [{ label: "", values: ["", ""], highlight: false }],
    });
  });
});

describe("입력 칸 → 요약 띠 조각", () => {
  it("머리 글자 · 제목 · 설명 한 줄 — 사진 칸은 없다", () => {
    expect(bandFromForm({ kicker: " CHART ", title: "제목", subtitle: "설명" })).toEqual({ type: "hero", kicker: "CHART", title: "제목", subtitle: "설명" });
    expect(bandFromForm({ kicker: "K", title: " ", subtitle: "s" })).toBeNull();
    expect(emptyBandForm()).toEqual({ kicker: "", title: "", subtitle: "" });
  });
  it("옛 띠를 열어 고치면 사진 · 영상 칸은 남긴다", () => {
    const old: HeroBlock = { ...BAND, imageUrl: "https://x/y.jpg" };
    expect(bandFromForm({ ...formFromBand(old), title: "새" }, old)).toEqual({ ...old, title: "새" });
  });
});

describe("세 언어 같은 자리에 넣기 · 빼기", () => {
  it("1번 조각(첫 문단) 바로 아래에 세 언어 함께", () => {
    const out = insertBlockAcrossLangs(body3(), "ko", 1, FIG);
    for (const l of ["ko", "en", "es"] as const) {
      expect(out[l][2]).toEqual(FIG);
      expect(out[l]).toHaveLength(5);
    }
  });
  it("세 언어 순서가 다르면 보는 판만(지금 ＋ 규칙)", () => {
    const b = { ...body3(), en: [] };
    const out = insertBlockAcrossLangs(b, "ko", 0, BAND);
    expect(out.ko[1]).toEqual(BAND);
    expect(out.en).toEqual([]);
    expect(out.es).toHaveLength(4);
  });
  it("상한이면 넣지 않는다(같은 값)", () => {
    const two = insertBlockAcrossLangs(insertBlockAcrossLangs(body3(), "ko", 1, FIG), "ko", 1, FIG);
    expect(insertBlockAcrossLangs(two, "ko", 1, FIG)).toBe(two);
    const band = insertBlockAcrossLangs(body3(), "ko", 0, BAND);
    expect(insertBlockAcrossLangs(band, "ko", 2, BAND)).toBe(band);
  });
  it("숫자 카드 · VS 칸은 넣을 수 없다", () => {
    const b = body3();
    expect(insertBlockAcrossLangs(b, "ko", 1, { type: "stats", items: [{ n: "48", l: "x" }] })).toBe(b);
    expect(insertBlockAcrossLangs(b, "ko", 1, { type: "matchups", note: "n", pairs: [] } as unknown as ArticleBlock)).toBe(b);
  });
  it("− 는 그림 · 띠 · 문단을 세 언어 같은 자리에서 뺀다 · 리드 · 클로저 · 숫자 칸은 못 뺀다", () => {
    const b = insertBlockAcrossLangs(body3(), "ko", 1, FIG);
    const out = removeBlockAcrossLangs(b, "en", 2);
    for (const l of ["ko", "en", "es"] as const) expect(out[l]).toEqual(seq(l));
    expect(canRemoveBlock(FIG)).toBe(true);
    expect(canRemoveBlock(BAND)).toBe(true);
    expect(canRemoveBlock({ type: "lead", text: "x" })).toBe(false);
    expect(canRemoveBlock({ type: "closer", text: "x" })).toBe(false);
    expect(canRemoveBlock({ type: "stats", items: [{ n: "1", l: "a" }] })).toBe(false);
  });
});

describe("고치기 — 보는 판은 통째로 · 다른 판은 숫자 · 종류 · 강조만", () => {
  const en: InfographicBlock = { ...FIG, title: "Score", items: [{ label: "A-en", value: 812, highlight: true }, { label: "B-en", value: 640 }] };
  const base = (): LocalizedBlocks => ({ ko: [...seq("ko"), FIG], en: [...seq("en"), en], es: [...seq("es"), FIG] });
  it("한국어에서 숫자 · 종류 · 강조를 바꾸면 영어 판 글자는 남고 숫자는 같아진다", () => {
    const next: InfographicBlock = { ...FIG, chart: "pie", title: "새 점수", items: [{ label: "A", value: 900 }, { label: "B", value: 640, highlight: true }, { label: "C", value: 10 }] };
    const out = replaceBlockAcrossLangs(base(), "ko", 4, next);
    expect(out.ko[4]).toEqual(next);
    expect(out.en[4]).toEqual({ ...en, chart: "pie", items: [{ label: "A-en", value: 900 }, { label: "B-en", value: 640, highlight: true }, { label: "C", value: 10 }] });
  });
  it("영어 판에서 글자를 고치면 영어 판만 바뀐다", () => {
    const out = replaceBlockAcrossLangs(base(), "en", 4, { ...en, title: "Crown Score" });
    expect((out.en[4] as InfographicBlock).title).toBe("Crown Score");
    expect((out.ko[4] as InfographicBlock).title).toBe("점수");
  });
  it("요약 띠는 보는 판 글자만 바뀐다", () => {
    const b = insertBlockAcrossLangs(body3(), "ko", 0, BAND);
    const out = replaceBlockAcrossLangs(b, "es", 1, { ...BAND, title: "Título" });
    expect((out.es[1] as HeroBlock).title).toBe("Título");
    expect((out.ko[1] as HeroBlock).title).toBe("한 줄 제목");
  });
});

describe("저장 전 검사", () => {
  it("괜찮으면 null · 빈 판은 지나간다", () => {
    expect(deskBodyProblem(insertBlockAcrossLangs(body3(), "ko", 0, BAND))).toBeNull();
    expect(deskBodyProblem({ ...body3(), es: [] })).toBeNull();
  });
  it("그림 3개 · 띠 2개 · 모양이 틀린 그림은 걸린다", () => {
    expect(deskBodyProblem({ ...body3(), ko: [...seq("ko"), FIG, FIG, FIG] })).toBe("infographic-limit");
    expect(deskBodyProblem({ ...body3(), ko: [BAND, BAND, ...seq("ko")] })).toBe("band-limit");
    expect(deskBodyProblem({ ...body3(), ko: [...seq("ko"), { ...FIG, items: [] }] })).toBe("invalid");
  });
});

// ── 독립 검토 지적(2026-12-14) ──
import { itemOrigins } from "../news/deskInsert";
describe("검토 지적 — 고치기 때 다른 언어 판 이름이 밀리지 않는다", () => {
  const ko3: InfographicBlock = { type: "infographic", chart: "bar", title: "t", items: [{ label: "A", value: 10 }, { label: "B", value: 20 }, { label: "C", value: 30 }] };
  const en3: InfographicBlock = { ...ko3, items: [{ label: "A-en", value: 10 }, { label: "B-en", value: 20 }, { label: "C-en", value: 30 }] };
  it("가운데 줄을 비우고 넣으면 영어 판도 그 줄만 빠진다(C-en 은 30 그대로)", () => {
    const f = formFromInfographic(ko3);
    f.items[1] = { ...f.items[1], label: "", value: "" };
    const next = infographicFromForm(f, ko3)!;
    expect(itemOrigins(f)).toEqual([0, 2]);
    const body: LocalizedBlocks = { ko: [ko3], en: [en3], es: [] };
    const out = replaceBlockAcrossLangs(body, "ko", 0, next, itemOrigins(f));
    expect((out.en[0] as ValueInfographic).items).toEqual([{ label: "A-en", value: 10 }, { label: "C-en", value: 30 }]);
  });
  it("새로 더한 줄은 보는 판 글자로", () => {
    const f = formFromInfographic(ko3);
    f.items.push({ label: "D", value: "40", highlight: false });
    expect(itemOrigins(f)).toEqual([0, 1, 2, null]);
  });
  it("세 언어 순서가 다르면 다른 판은 맞추지 않는다(엉뚱한 그림을 덮지 않는다)", () => {
    const figB: InfographicBlock = { ...ko3, title: "B" };
    const body: LocalizedBlocks = {
      ko: [{ type: "lead", text: "l" }, { type: "paragraph", text: "p" }, { type: "paragraph", text: "q" }, ko3, figB, { type: "closer", text: "c" }],
      en: [{ type: "lead", text: "l" }, { type: "paragraph", text: "p" }, en3, figB, { type: "closer", text: "c" }],
      es: [],
    };
    const out = replaceBlockAcrossLangs(body, "ko", 3, { ...ko3, chart: "pie" });
    expect(out.en).toBe(body.en);
    expect((out.ko[3] as InfographicBlock).chart).toBe("pie");
  });
});

// ── NEWS-6 — 새 모양 다섯 가지의 입력 칸 · 종류 바꾸기 · 세 언어 맞추기 ──────────────────
import { addFigurePoint, addFigureSeries, figureOrigins } from "../news/deskInsert";
import type { LineInfographic, ListInfographic, ValueInfographic } from "../news/infographic";
describe("NEWS-6 — 값 그림 종류 바꾸기", () => {
  const f = form({ items: [{ label: "A", value: "812", highlight: true }, { label: "B", value: "640", highlight: false }] });
  it("막대 ↔ 순위 리본 ↔ 기둥 ↔ 도넛 ↔ 원 — 종류만 바뀌고 넣은 항목은 그대로", () => {
    for (const chart of ["ribbon", "column", "donut", "pie", "bar"] as const) {
      const b = infographicFromForm({ ...f, chart }) as ValueInfographic;
      expect(b.chart).toBe(chart);
      expect(b.items).toEqual([{ label: "A", value: 812, highlight: true }, { label: "B", value: 640 }]);
    }
  });
  it("번호 목록으로 갔다 와도 항목 이름 · 숫자가 남는다", () => {
    const toList = { ...f, chart: "list" as const };
    const li = infographicFromForm(toList) as ListInfographic;
    expect(li.items.map((i) => i.label)).toEqual(["A", "B"]);
    expect(infographicFromForm({ ...toList, chart: "column" })).toEqual(infographicFromForm({ ...f, chart: "column" }));
  });
  it("도넛은 합이 0 이면 넣지 못한다", () => {
    expect(infographicFromForm(form({ chart: "donut", items: [{ label: "A", value: "0", highlight: false }, { label: "B", value: "0", highlight: false }] }))).toBeNull();
  });
});

describe("NEWS-6 — 번호 목록 입력", () => {
  const li = (items: { label: string; text?: string; highlight?: boolean }[]) =>
    form({ chart: "list", items: items.map((it) => ({ label: it.label, value: "", text: it.text ?? "", highlight: it.highlight ?? false })) });
  it("항목 제목 · 덧붙이는 글 · 강조 → 조각(빈 덧붙이는 글은 넣지 않음 · 숫자 칸 없음)", () => {
    expect(infographicFromForm(li([{ label: " 1위 ", text: " 812점 ", highlight: true }, { label: "둘째" }]))).toEqual({
      type: "infographic",
      chart: "list",
      title: "점수",
      items: [{ label: "1위", text: "812점", highlight: true }, { label: "둘째" }],
    });
  });
  it("2~5개 — 1개 · 6개는 넣지 못한다 · 제목 없이 덧붙이는 글만 있는 줄도 못 넣는다", () => {
    expect(infographicFromForm(li([{ label: "a" }]))).toBeNull();
    expect(infographicFromForm(li(Array.from({ length: 6 }, (_, i) => ({ label: `${i}` }))))).toBeNull();
    expect(infographicFromForm(li([{ label: "a" }, { label: "", text: "글만" }]))).toBeNull();
    expect(infographicFromForm(li([{ label: "a" }, { label: "", text: "" }, { label: "b" }]))).not.toBeNull();
  });
  it("고치기 — 목록 조각 → 입력 칸 → 같은 조각", () => {
    const b: ListInfographic = { type: "infographic", chart: "list", title: "요약", items: [{ label: "a", text: "x", highlight: true }, { label: "b" }] };
    expect(infographicFromForm(formFromInfographic(b), b)).toEqual(b);
  });
});

describe("NEWS-6 — 꺾은선 입력", () => {
  const ln = (points: string[], series: { label: string; values: string[]; highlight?: boolean }[]) =>
    form({ chart: "line", points: points.map((label) => ({ label })), series: series.map((s) => ({ ...s, highlight: s.highlight ?? false })) });
  it("가로 칸 이름 · 선 이름 · 숫자(쉼표) · 강조 → 조각", () => {
    expect(infographicFromForm(ln(["1주", "2주"], [{ label: "A", values: ["500", "1,204"], highlight: true }]))).toEqual({
      type: "infographic",
      chart: "line",
      title: "점수",
      points: ["1주", "2주"],
      series: [{ label: "A", values: [500, 1204], highlight: true }],
    });
  });
  it("[가로 칸 더하기] · [선 더하기] — 숫자 칸 수가 가로 칸 수를 따라간다 · 상한 8 · 3", () => {
    let f = ln(["1주", "2주"], [{ label: "A", values: ["1", "2"] }]);
    f = addFigurePoint(f);
    expect(f.points).toHaveLength(3);
    expect(f.series[0].values).toEqual(["1", "2", ""]);
    f = addFigureSeries(f);
    expect(f.series[1]).toEqual({ label: "", values: ["", "", ""], highlight: false });
    for (let i = 0; i < 10; i += 1) f = addFigureSeries(addFigurePoint(f));
    expect(f.points).toHaveLength(8);
    expect(f.series).toHaveLength(3);
  });
  it("빼기 = 비우기 — 이름 · 숫자를 다 비운 가로 칸 · 선은 빠진다", () => {
    const f = ln(["1주", "", "3주"], [{ label: "A", values: ["1", "", "3"] }, { label: "", values: ["", "", ""] }]);
    expect(infographicFromForm(f)).toMatchObject({ points: ["1주", "3주"], series: [{ label: "A", values: [1, 3] }] });
    expect(figureOrigins(f)).toEqual({ items: [], points: [null, null], series: [null] });
  });
  it("가로 칸 1개 · 선 이름 없음 · 숫자 빈칸 · 숫자 아님은 넣지 못한다", () => {
    expect(infographicFromForm(ln(["1주"], [{ label: "A", values: ["1"] }]))).toBeNull();
    expect(infographicFromForm(ln(["1주", "2주"], [{ label: "", values: ["1", "2"] }]))).toBeNull();
    expect(infographicFromForm(ln(["1주", "2주"], [{ label: "A", values: ["1", ""] }]))).toBeNull();
    expect(infographicFromForm(ln(["1주", "2주"], [{ label: "A", values: ["1", "x"] }]))).toBeNull();
  });
  it("고치기 — 꺾은선 조각 → 입력 칸 → 같은 조각 · 가로 칸 · 선의 원래 번호", () => {
    const b: LineInfographic = { type: "infographic", chart: "line", title: "흐름", points: ["1주", "2주"], series: [{ label: "A", values: [1, 2], highlight: true }] };
    const f = formFromInfographic(b);
    expect(infographicFromForm(f, b)).toEqual(b);
    expect(figureOrigins(f)).toEqual({ items: [], points: [0, 1], series: [0] });
  });
});

describe("NEWS-6 — 고치기 때 다른 언어 판", () => {
  const koL: LineInfographic = {
    type: "infographic",
    chart: "line",
    title: "흐름",
    points: ["1주", "2주", "3주"],
    series: [{ label: "가수 A", values: [1, 2, 3] }, { label: "가수 B", values: [4, 5, 6] }],
  };
  const enL: LineInfographic = { ...koL, title: "Flow", points: ["W1", "W2", "W3"], series: [{ label: "Singer A", values: [1, 2, 3] }, { label: "Singer B", values: [4, 5, 6] }] };
  it("꺾은선 — 가운데 가로 칸을 비우고 숫자를 고치면 영어 판은 제 이름을 지키고 숫자만 맞춘다", () => {
    const f = formFromInfographic(koL);
    f.points[1] = { ...f.points[1], label: "" };
    f.series = f.series.map((s) => ({ ...s, values: [s.values[0], "", s.values[2]] }));
    f.series[1] = { ...f.series[1], values: ["4", "", "60"], highlight: true };
    const next = infographicFromForm(f, koL)!;
    const out = replaceBlockAcrossLangs({ ko: [koL], en: [enL], es: [] }, "ko", 0, next, figureOrigins(f));
    expect(out.en[0]).toEqual({
      ...enL,
      points: ["W1", "W3"],
      series: [{ label: "Singer A", values: [1, 3] }, { label: "Singer B", values: [4, 60], highlight: true }],
    });
  });
  it("번호 목록 — 다른 판은 제 제목 · 덧붙이는 글을 지키고 강조 · 줄 수만 맞춘다", () => {
    const ko: ListInfographic = { type: "infographic", chart: "list", title: "요약", items: [{ label: "가", text: "ㄱ" }, { label: "나" }] };
    const en: ListInfographic = { ...ko, title: "Sum", items: [{ label: "A", text: "a" }, { label: "B" }] };
    const f = formFromInfographic(ko);
    f.items[1] = { ...f.items[1], highlight: true };
    const out = replaceBlockAcrossLangs({ ko: [ko], en: [en], es: [] }, "ko", 0, infographicFromForm(f, ko)!, figureOrigins(f));
    expect(out.en[0]).toEqual({ ...en, items: [{ label: "A", text: "a" }, { label: "B", highlight: true }] });
  });
  it("종류를 막대 → 꺾은선으로 바꾸면 다른 판에 옛 항목 칸이 남지 않는다(보는 판 글자로)", () => {
    const bar: InfographicBlock = { type: "infographic", chart: "bar", title: "점수", items: [{ label: "A", value: 1 }, { label: "B", value: 2 }] };
    const enBar: InfographicBlock = { ...bar, title: "Score" };
    const out = replaceBlockAcrossLangs({ ko: [bar], en: [enBar], es: [] }, "ko", 0, koL, figureOrigins(formFromInfographic(koL)));
    expect(out.en[0]).toEqual({ ...koL, title: "Score" });
    expect("items" in out.en[0]).toBe(false);
  });
  it("값 그림 종류 바꾸기(막대 → 순위 리본)도 다른 판 이름은 그대로", () => {
    const out = replaceBlockAcrossLangs({ ko: [FIG], en: [{ ...FIG, items: [{ label: "A-en", value: 812, highlight: true }, { label: "B-en", value: 640 }] }], es: [] }, "ko", 0, { ...FIG, chart: "ribbon" } as InfographicBlock);
    expect(out.en[0]).toMatchObject({ chart: "ribbon", items: [{ label: "A-en", value: 812, highlight: true }, { label: "B-en", value: 640 }] });
  });
  it("번호 목록도 인포그래픽 2개 상한에 센다", () => {
    const li: ListInfographic = { type: "infographic", chart: "list", title: "요약", items: [{ label: "a" }, { label: "b" }] };
    expect(insertKinds([FIG, li]).infographic).toBe(false);
    expect(deskBodyProblem({ ko: [FIG, li, { ...koL }], en: [], es: [] })).toBe("infographic-limit");
  });
});

// ── NEWS-11 — ＋ → 사진(원장 D-167 · 한 기사 3장) ──────────────────────────
import { BODY_PHOTO_MAX_PER_ARTICLE } from "../news/infographic";
import { photoBlockFor } from "../news/deskInsert";
import { validateBlocks, type ArticlePhoto } from "../news/articleDoc";

const PH = (n: string): ArticlePhoto => ({
  url: `https://firebasestorage.googleapis.com/v0/b/b/o/news-default%2Fkpop%2Fx%2F_d%2F${n}.jpg?alt=media`,
  author: "",
  licenseName: "",
  licenseUrl: "",
  sourcePageUrl: "",
  isDefault: false,
  kind: "folder",
  photoId: `kpop_x_${n}`,
  keyword: "x",
  credit: "팬페이지 A",
});

describe("NEWS-11 본문 사진", () => {
  it("상한 3 · 2장이면 사진 켜짐 · 3장이면 꺼짐", () => {
    expect(BODY_PHOTO_MAX_PER_ARTICLE).toBe(3);
    const two = [...seq("ko"), photoBlockFor(PH("a")), photoBlockFor(PH("b"))];
    expect(insertKinds(two).photo).toBe(true);
    expect(insertKinds([...two, photoBlockFor(PH("c"))]).photo).toBe(false);
    expect(insertKinds(seq("ko"))).toEqual({ paragraph: true, infographic: true, band: true, photo: true });
  });
  it("사진 블록 = 세 언어 같은 값 · 문단 1 바로 아래 같은 자리", () => {
    const out = insertBlockAcrossLangs(body3(), "ko", 1, photoBlockFor(PH("a")));
    for (const l of ["ko", "en", "es"] as const) {
      expect(out[l][2]).toEqual({ type: "photo", photo: PH("a") });
    }
  });
  it("같은 사진을 두 번 넣어도 둘 다 남고 − 는 고른 하나만 뺀다", () => {
    let b = insertBlockAcrossLangs(body3(), "ko", 1, photoBlockFor(PH("a")));
    b = insertBlockAcrossLangs(b, "ko", 2, photoBlockFor(PH("a")));
    expect(b.ko.filter((x) => x.type === "photo")).toHaveLength(2);
    const out = removeBlockAcrossLangs(b, "ko", 3);
    for (const l of ["ko", "en", "es"] as const) expect(out[l].filter((x) => x.type === "photo")).toHaveLength(1);
  });
  it("저장 전 검사 — 4장이면 photo-limit · 3장은 통과 · 주소 없는 사진은 invalid", () => {
    const with4: LocalizedBlocks = { ...body3(), ko: [...seq("ko"), ...["a", "b", "c", "d"].map((n) => photoBlockFor(PH(n)))] };
    expect(deskBodyProblem(with4)).toBe("photo-limit");
    const with3: LocalizedBlocks = { ...body3(), ko: [...seq("ko"), ...["a", "b", "c"].map((n) => photoBlockFor(PH(n)))] };
    expect(deskBodyProblem(with3)).toBeNull();
    expect(validateBlocks([{ type: "photo", photo: { ...PH("a"), url: "x" } } as ArticleBlock]).ok).toBe(false);
  });
  it("출처 빈칸은 모양 검사로 막지 않는다(발행 전 검사 빨강이 잡는다)", () => {
    expect(validateBlocks([{ type: "photo", photo: { ...PH("a"), credit: "" } } as ArticleBlock]).ok).toBe(true);
  });
});

import { setBodyPhotoCredit } from "../news/deskInsert";
describe("setBodyPhotoCredit — 본문 사진 출처 칸(대표 2026-12-21) · 세 판의 같은 번째 사진에 함께", () => {
  const ph = (id: string, credit = "") => ({ type: "photo", photo: { url: `https://s/${id}.jpg`, author: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, kind: "folder", photoId: id, credit } }) as unknown as ArticleBlock;
  const p = (t: string) => ({ type: "paragraph", text: t }) as ArticleBlock;
  const credits = (bs: ArticleBlock[]) => bs.filter((b) => b.type === "photo").map((b) => (b as { photo: { credit?: string } }).photo.credit);
  it("보는 판의 그 사진과 다른 판의 같은 번째 사진(자리가 달라도) · 다른 사진 · 글은 그대로", () => {
    const body: LocalizedBlocks = { ko: [p("가"), ph("a"), p("나"), ph("b")], en: [p("a"), p("b"), ph("a"), ph("b")], es: [p("a"), ph("a"), p("b"), ph("b")] };
    const out = setBodyPhotoCredit(body, "ko", 3, "팬페이지 B");
    for (const l of ["ko", "en", "es"] as const) expect(credits(out[l])).toEqual(["", "팬페이지 B"]);
    expect(out.en[0]).toBe(body.en[0]);
    expect(body.ko[3]).toEqual(ph("b")); // 원본은 고치지 않는다
  });
  it("사진이 아닌 자리 · 없는 자리 → 같은 값 · 사진 수가 모자란 판은 건너뛴다(빈 판)", () => {
    const body: LocalizedBlocks = { ko: [p("가"), ph("a")], en: [], es: [p("a")] };
    expect(setBodyPhotoCredit(body, "ko", 0, "x")).toBe(body);
    expect(setBodyPhotoCredit(body, "ko", 9, "x")).toBe(body);
    const out = setBodyPhotoCredit(body, "ko", 1, "x");
    expect(credits(out.ko)).toEqual(["x"]);
    expect(out.en).toEqual([]);
    expect(out.es).toEqual([p("a")]);
  });
  it("200자까지만 받는다(칸도 200 · 넘는 글은 자른다)", () => {
    const out = setBodyPhotoCredit({ ko: [ph("a")], en: [ph("a")], es: [ph("a")] }, "ko", 0, "가".repeat(205));
    expect(credits(out.ko)[0]).toHaveLength(200);
  });
});
