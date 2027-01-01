/** NEWS-15 가 — 한국어판 글에서 영어 이름 찾기 · 한글 이름으로 바꾸기(낱말 경계). */
import { describe, expect, it } from "vitest";
import { englishInKo, hangulPart, koPairs, replaceName, toKoreanNames } from "../core/koNames";

const V = { ko: "뷔", en: "V" };
const JY = { ko: "진영", en: "Jinyoung" };

describe("hangulPart — 사전의 괄호 표기 정리", () => {
  it.each([["뷔 (V)", "뷔"], ["Haechan (해찬)", "해찬"], ["Jackson Wang (잭슨 왕)", "잭슨 왕"], ["방탄소년단", "방탄소년단"], ["RM", ""]])("%s → %s", (a, b) => {
    expect(hangulPart(a)).toBe(b);
  });
});

describe("englishInKo", () => {
  const found = (t: string, pairs = [V, JY]) => englishInKo(t, pairs).map((f) => [f.original, f.suggestion]);
  it("낱말로 쓰인 영어 이름 · 조사가 붙어도", () => {
    expect(found("V가 1위, 2위 Jinyoung과 V의 차이")).toEqual([["V", "뷔"], ["Jinyoung", "진영"]]);
  });
  it.each(["TV에서 본 무대", "MV 공개", "M/V 공개", "V-LIVE 방송", "V.I.P 석", "1V1", "Vernon"])("다른 낱말 속 V 는 걸리지 않는다: %s", (t) => {
    expect(found(t)).toEqual([]);
  });
  it("짧은 이름은 대소문자를 가리고 긴 이름은 가리지 않는다", () => {
    expect(found("v가")).toEqual([]);
    expect(found("JINYOUNG이")).toEqual([["JINYOUNG", "진영"]]);
  });
  it("괄호로 붙인 영어 이름은 괄호째 하나로", () => {
    expect(found("뷔(V)가")).toEqual([["뷔(V)", "뷔"]]);
    expect(found("뷔(공식 영어 이름: V)가")).toEqual([["뷔(공식 영어 이름: V)", "뷔"]]);
    expect(found("뷔 (영어 · 스페인어 기사 이름: V)가")).toEqual([["뷔 (영어 · 스페인어 기사 이름: V)", "뷔"]]);
    expect(found("V(뷔)가")).toEqual([["V(뷔)", "뷔"]]);
    expect(found("진영(공식 영어 이름: Jinyoung, Crown Score 337)")).toEqual([["진영(공식 영어 이름: Jinyoung, ", "진영("]]);
  });
  it("긴 이름이 먼저 — NCT DREAM 안의 NCT 를 따로 잡지 않는다", () => {
    expect(found("NCT DREAM이", [{ ko: "엔시티", en: "NCT" }, { ko: "엔시티 드림", en: "NCT DREAM" }])).toEqual([["NCT DREAM", "엔시티 드림"]]);
  });
});

describe("koPairs — 쓸 수 있는 짝만", () => {
  it("한글 없는 짝 · 같은 짝 · 한글 이름 안에 영어 이름이 든 짝은 뺀다", () => {
    expect(koPairs([V, { ko: "RM", en: "RM" }, { ko: "DJ 소다", en: "DJ" }, { ko: "가", en: "" }, null, V])).toEqual([V]);
  });
});

describe("toKoreanNames · replaceName", () => {
  it("모두 바꾸되 TV 는 그대로 · 괄호 병기는 없앤다", () => {
    expect(toKoreanNames("TV 속 V와 V, 진영(공식 영어 이름: Jinyoung, 337) · 뷔(V)", [V, JY])).toBe("TV 속 뷔와 뷔, 진영(337) · 뷔");
  });
  it("지킬 글(대회 제목) 안은 바꾸지 않는다", () => {
    expect(toKoreanNames("'V 커버 대회'에서 V가", [V], ["V 커버 대회"])).toBe("'V 커버 대회'에서 뷔가");
  });
  it("replaceName — 경계로 모두 · $ 글자도 그대로", () => {
    expect(replaceName("TV의 V는 V", "V", "뷔")).toBe("TV의 뷔는 뷔");
    expect(replaceName("A$AP이", "A$AP", "에이셉$&")).toBe("에이셉$&이");
  });
});
