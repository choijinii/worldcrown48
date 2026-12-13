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
    expect(insertKinds(seq("ko"))).toEqual({ paragraph: true, infographic: true, band: true });
    expect(insertKinds([...seq("ko"), FIG])).toEqual({ paragraph: true, infographic: true, band: true });
    expect(insertKinds([...seq("ko"), FIG, FIG])).toEqual({ paragraph: true, infographic: false, band: true });
    expect(insertKinds([BAND, ...seq("ko")])).toEqual({ paragraph: true, infographic: true, band: false });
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
    expect(b?.items.map((i) => i.label)).toEqual(["A", "B"]);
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
    expect(emptyFigureForm()).toEqual({ chart: "bar", title: "", desc: "", items: [{ label: "", value: "", highlight: false }, { label: "", value: "", highlight: false }] });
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
    expect((out.en[0] as InfographicBlock).items).toEqual([{ label: "A-en", value: 10 }, { label: "C-en", value: 30 }]);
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
