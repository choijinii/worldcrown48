/**
 * NEWS-13 — 편집기 ＋ 줄에서 인포그래픽 직접 넣기 빼기(쪽지 D-182) · 눌러서 고치기에 요약 카드 · 타임라인(쪽지 D-183) ·
 * 보탬 ②(2026-12-29) 날짜 모양이 섞이면 [넣기] 꺼짐 · 저장 전 검사가 막음.
 */
import { describe, expect, it } from "vitest";
import {
  deskBodyProblem,
  figureOrigins,
  formFromInfographic,
  infographicFromForm,
  insertKinds,
  replaceBlockAcrossLangs,
  type FigureForm,
} from "@/lib/news/deskInsert";
import type { SummaryInfographic, TimelineInfographic } from "@/lib/news/infographic";
import type { ArticleBlock, LocalizedBlocks } from "@/lib/news/articleDoc";

const SUMMARY: SummaryInfographic = {
  type: "infographic",
  chart: "summary",
  title: "한눈에",
  items: [
    { value: 1, unit: "위", label: "차트", highlight: true },
    { value: 11, unit: "회", label: "연속", note: "발표 기준" },
  ],
};
const TIMELINE: TimelineInfographic = {
  type: "infographic",
  chart: "timeline",
  title: "흐름",
  events: [
    { date: { y: 2026, m: 11, d: 26 }, title: "런칭" },
    { date: { y: 2026, m: 12, d: 3 }, title: "첫 발표", note: "48강" },
    { date: { y: 2026, m: 12, d: 31 }, title: "마감" },
  ],
};
const seq = (l: string, fig: ArticleBlock): ArticleBlock[] => [
  { type: "lead", text: `L-${l}` },
  { type: "paragraph", text: `P-${l}` },
  fig,
  { type: "closer", text: `C-${l}` },
];

describe("＋ 줄 = 문단 · 요약 띠 · 사진 (인포그래픽 없음)", () => {
  it("insertKinds 에 인포그래픽이 없다", () => {
    expect(insertKinds([{ type: "lead", text: "x" }])).toEqual({ paragraph: true, band: true, photo: true });
  });
});

describe("눌러서 고치기 — 요약 카드", () => {
  it("그림 → 칸 → 그림이 같다(단위 · 덧붙이는 글 · 강조)", () => {
    const f = formFromInfographic(SUMMARY);
    expect(f.items[0]).toMatchObject({ label: "차트", value: "1", unit: "위", highlight: true });
    expect(f.items[1]).toMatchObject({ text: "발표 기준" });
    expect(infographicFromForm(f, SUMMARY)).toEqual(SUMMARY);
  });
  it("강조 둘 · 숫자가 아닌 값 · 5칸이면 [넣기] 꺼짐(null)", () => {
    const f = formFromInfographic(SUMMARY);
    expect(infographicFromForm({ ...f, items: f.items.map((it) => ({ ...it, highlight: true })) })).toBeNull();
    expect(infographicFromForm({ ...f, items: [{ ...f.items[0], value: "첫째" }, f.items[1]] })).toBeNull();
    const five = Array.from({ length: 5 }, (_, i) => ({ label: `x${i}`, value: String(i), unit: "회", highlight: false }));
    expect(infographicFromForm({ ...f, items: five })).toBeNull();
  });
});

describe("눌러서 고치기 — 타임라인", () => {
  it("그림 → 칸('날짜' = 2026.12.3) → 그림이 같다", () => {
    const f = formFromInfographic(TIMELINE);
    expect(f.items.map((it) => it.date)).toEqual(["2026.11.26", "2026.12.3", "2026.12.31"]);
    expect(f.items[1]).toMatchObject({ label: "첫 발표", text: "48강" });
    expect(infographicFromForm(f, TIMELINE)).toEqual(TIMELINE);
  });
  it("읽을 수 없는 날짜면 [넣기] 꺼짐", () => {
    const f = formFromInfographic(TIMELINE);
    expect(infographicFromForm({ ...f, items: f.items.map((it, i) => (i === 0 ? { ...it, date: "11월 26일" } : it)) })).toBeNull();
  });
  it("보탬 ② — 연도 있는 날짜와 없는 날짜가 섞이면 [넣기] 꺼짐", () => {
    const f = formFromInfographic(TIMELINE);
    expect(infographicFromForm({ ...f, items: f.items.map((it, i) => (i === 1 ? { ...it, date: "12.3" } : it)) })).toBeNull();
    expect(infographicFromForm({ ...f, items: f.items.map((it) => ({ ...it, date: (it.date ?? "").slice(5) })) })).not.toBeNull();
  });
  it("보탬 ② — 섞인 타임라인이 본문에 있으면 저장 전 검사가 막는다", () => {
    const mixed = { ...TIMELINE, events: TIMELINE.events.map((e, i) => (i === 1 ? { ...e, date: { m: 12, d: 3 } } : e)) } as ArticleBlock;
    expect(deskBodyProblem({ ko: seq("ko", mixed), en: [], es: [] })).toBe("invalid");
    expect(deskBodyProblem({ ko: seq("ko", TIMELINE), en: [], es: [] })).toBeNull();
  });
});

describe("종류를 바꿔도 넣은 줄이 남는다(NEWS-6 §4)", () => {
  it("요약 카드 → 막대 — 이름 · 숫자가 남는다", () => {
    const f: FigureForm = { ...formFromInfographic(SUMMARY), chart: "bar" };
    const b = infographicFromForm(f);
    expect(b && b.chart === "bar" ? b.items.map((it) => [it.label, it.value]) : null).toEqual([
      ["차트", 1],
      ["연속", 11],
    ]);
  });
});

describe("세 언어 맞추기 — 다른 판은 숫자 · 날짜는 보는 판 값, 글자는 그 판 것", () => {
  it("요약 카드 숫자를 고치면 영어 판은 단위 · 이름이 남고 숫자만 바뀐다", () => {
    const en: SummaryInfographic = { ...SUMMARY, title: "At a glance", items: [{ value: 1, unit: "st", label: "Chart", highlight: true }, { value: 11, unit: "times", label: "In a row", note: "by release" }] };
    const body: LocalizedBlocks = { ko: seq("ko", SUMMARY), en: seq("en", en), es: [] };
    const f = formFromInfographic(SUMMARY);
    f.items[1].value = "12";
    const next = infographicFromForm(f, SUMMARY)!;
    const out = replaceBlockAcrossLangs(body, "ko", 2, next, figureOrigins(f));
    expect((out.en[2] as SummaryInfographic).items[1]).toEqual({ value: 12, unit: "times", label: "In a row", note: "by release" });
  });
  it("타임라인 날짜를 고치면 영어 판은 사건 제목이 남고 날짜만 바뀐다", () => {
    const en: TimelineInfographic = { ...TIMELINE, title: "Flow", events: TIMELINE.events.map((e, i) => ({ ...e, title: ["Launch", "First release", "Close"][i], ...(e.note ? { note: "R48" } : {}) })) };
    const body: LocalizedBlocks = { ko: seq("ko", TIMELINE), en: seq("en", en), es: [] };
    const f = formFromInfographic(TIMELINE);
    f.items[1].date = "2026.12.4";
    const out = replaceBlockAcrossLangs(body, "ko", 2, infographicFromForm(f, TIMELINE)!, figureOrigins(f));
    expect((out.en[2] as TimelineInfographic).events[1]).toEqual({ date: { y: 2026, m: 12, d: 4 }, title: "First release", note: "R48" });
  });
});
