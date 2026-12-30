/** WEEKLY-1 — 주간 초안에 다른 진행 중 대회의 제목 · 1위 이름이 나오면 빨강. */
import { describe, expect, it } from "vitest";
import { findForeignNames, foreignNamesFor } from "../core/newsForeignNames";
import { checkPatchFor, recheckPatch } from "../core/newsCheckState";

const own = { titles: ["올 한 해 가장 빛난 K-pop 댄스 크루는 누구일까?"], names: ["MANNEQUEEN", "HOOK", "진영"] };
const others = [
  { titles: ["K-pop의 전설이 될 최고의 무대!", "The greatest stage"], names: ["갓세븐", "GOT7"] },
  { titles: ["남자 아티스트"], names: ["뷔", "V"] },
  { titles: ["댄스 크루"], names: ["진", "HOOK"] },
];
const foreign = foreignNamesFor(own, others);

describe("목록 만들기", () => {
  it("이 대회 제목 · 엔트리 이름에 있는 말은 뺀다", () => {
    expect(foreign.titles).toEqual(["K-pop의 전설이 될 최고의 무대!", "The greatest stage", "남자 아티스트"]);
    expect(foreign.names).toEqual(["갓세븐", "GOT7", "뷔", "V", "진"]);
  });
  it("빈 이름은 넣지 않고 같은 이름은 한 번", () => {
    expect(foreignNamesFor({ titles: [], names: [] }, [{ titles: ["", "가 대회"], names: ["", "아이유", "아이유"] }])).toEqual({ titles: ["가 대회"], names: ["아이유"] });
  });
});

describe("목록 상한 — 대회 문서는 로그인한 누구나 만들 수 있어(firestore.rules) 길이와 개수를 막는다", () => {
  it("200자가 넘는 이름은 버리고 종류마다 100개까지만", () => {
    const many = Array.from({ length: 300 }, (_, i) => ({ titles: [`대회 제목 ${i}번`, "가".repeat(201)], names: [`이름${i}호`] }));
    const f = foreignNamesFor({ titles: [], names: [] }, many);
    expect(f.titles).toHaveLength(100);
    expect(f.names).toHaveLength(100);
    expect(f.titles.every((t) => t.length <= 200)).toBe(true);
  });
});

it("이 대회와 겹쳐 빠질 이름은 상한 자리를 차지하지 않는다", () => {
  const own = Array.from({ length: 100 }, (_, i) => `우리${i}호`);
  expect(foreignNamesFor({ titles: [], names: own }, [{ titles: [], names: [...own, "다른이름"] }]).names).toEqual(["다른이름"]);
});

describe("찾기", () => {
  it.each([
    ["1위는 갓세븐입니다.", ["갓세븐"]],
    ["갓세븐의 무대와 GOT7 팬", ["갓세븐", "GOT7"]],
    ["뷔가 올랐습니다", ["뷔"]],
    ["주인공은 진이었습니다", ["진"]],
    ["‘K-pop의 전설이 될 최고의 무대’에서도", ["K-pop의 전설이 될 최고의 무대!"]],
    ["the Greatest Stage opened", ["The greatest stage"]],
  ])("걸림: %s", (text, want) => expect(findForeignNames(text, foreign)).toEqual(want));
  it.each(["진짜 마음이 진지하게 모였다", "사진과 진영의 무대", "TV 앞에서", "부뷔크", "VIP 자리", "got7ish", "K-pop 팬들의 무대"])("안 걸림: %s", (text) => {
    expect(findForeignNames(text, foreign)).toEqual([]);
  });
});

describe("초안 검사에 이어짐", () => {
  const draft = (over: Record<string, unknown> = {}) => ({
    slug: "20270101-abcdef",
    title: { ko: "이번 주 댄스 크루", en: "", es: "" },
    subhead: { ko: "부제", en: "", es: "" },
    body: {
      ko: [
        { type: "lead", text: "MANNEQUEEN이 앞에 섰습니다. 447 · 382" },
        { type: "infographic", chart: "bar", title: "윗자리", desc: "", note: "", items: [{ label: "MANNEQUEEN", value: 447, highlight: true }, { label: "갓세븐", value: 382, highlight: false }] },
      ],
      en: [],
      es: [],
    },
    draftSeed: { kind: "weekly", data: "근거", foreign },
    ...over,
  });
  it("그림 항목 이름도 본다 → 빨강 · 잠김", () => {
    const p = checkPatchFor(draft());
    expect(p.checkWarnings).toEqual([{ rule: "other_tournament", lang: "ko", field: "body.1", match: "갓세븐" }]);
    expect(p.checkBlocked).toBe(true);
  });
  it("[경고 풀기]로 푼 것은 잠그지 않는다", () => {
    const w = { rule: "other_tournament", lang: "ko", field: "body.1", match: "갓세븐", by: "op", at: 1 };
    expect(checkPatchFor(draft({ clearedWarnings: [w] })).checkBlocked).toBe(false);
  });
  it("저장 뒤 다시 검사(한국어 판만) · 발행 검사(세 판)", () => {
    const d = draft({ title: { ko: "뷔의 한 주", en: "A week with GOT7", es: "" }, body: { ko: [], en: [], es: [] } });
    const others = (ws: { rule: string; lang: string; match: string }[]) => ws.filter((w) => w.rule === "other_tournament").map((w) => `${w.lang}:${w.match}`);
    expect(others(recheckPatch(d, undefined, { koOnly: true })!.checkWarnings)).toEqual(["ko:뷔"]);
    expect(others(checkPatchFor(d).checkWarnings)).toEqual(["ko:뷔", "en:GOT7"]);
  });
  it("목록이 없는 초안(다른 종류 · 옛 초안)은 그대로", () => {
    expect(checkPatchFor(draft({ draftSeed: { kind: "result", data: "근거" } })).checkWarnings).toEqual([]);
  });
});
