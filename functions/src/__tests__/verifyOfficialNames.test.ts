import { describe, expect, it } from "vitest";
import { candidatesFrom, classifyPair, dictionaryRowsFrom, verifyQuery } from "../../scripts/verify-official-names.lib.mjs";

// ENTRY-NAME-2 사전 첫 채우기 검수 — 대표 2026-12-22: 본명 · 예명 둘 다 맞음. 거르는 것은 ① 다른 사람 이름 ② 소리 나는 대로 · 번역한 이름 + 근거 없음.
const WY = [{ title: "Wonyoung (IVE) Profile", description: "Stage Name: Wonyoung (원영) Birth Name: Jang Won-young (장원영)" }];
const pick = { ko: "원영", en: "Wonyoung", legalKo: "장원영", legalEn: "Jang Won-young", enOwner: "same" };

describe("classifyPair", () => {
  it("영어 칸이 본명이어도 예명이어도 통과", () => {
    expect(classifyPair({ ko: "장원영", en: "Jang Wonyoung", affiliation: "IVE" }, pick, WY).verdict).toBe("ok");
    expect(classifyPair({ ko: "장원영", en: "Wonyoung", affiliation: "IVE" }, pick, WY).verdict).toBe("ok");
    expect(classifyPair({ ko: "원영", en: "WONYOUNG", affiliation: "IVE" }, pick, WY).verdict).toBe("ok");
  });
  it("① 다른 사람의 이름", () => {
    expect(classifyPair({ ko: "장원영", en: "Rei", affiliation: "IVE" }, { ...pick, enOwner: "other" }, WY).verdict).toBe("other-person");
  });
  it("② 공식 표기가 따로 있는데 소리 나는 대로 적은 이름", () => {
    const r = classifyPair({ ko: "원영", en: "Wonyeong", affiliation: "IVE" }, { ...pick, enOwner: "unknown" }, WY);
    expect(r).toMatchObject({ verdict: "romanized", official: "Wonyoung" });
  });
  it("근거 없음 — 고른 이름이 검색 글에 없거나, 찾은 사람이 우리 한글 이름과 다름", () => {
    expect(classifyPair({ ko: "원영", en: "Wonyoung", affiliation: "IVE" }, null, WY).verdict).toBe("no-evidence");
    expect(classifyPair({ ko: "원영", en: "Wonyoung", affiliation: "IVE" }, { ko: "가을", en: "Gaeul", enOwner: "unknown" }, [{ title: "가을 Gaeul", description: "" }]).verdict).toBe("no-evidence");
  });
});

describe("후보 · 검색어 · 넣을 줄", () => {
  it("엇갈린 짝은 둘 다 따로 검수 후보", () => {
    const T = [{ id: "a", status: "active" }];
    const C = [
      { tournamentId: "a", name: "리노", affiliation: "Stray Kids", nameI18n: { en: "Lee Know" } },
      { tournamentId: "a", name: "리노", affiliation: "Stray Kids", nameI18n: { en: "Lino" } },
      { tournamentId: "a", name: "이서", affiliation: "IVE", nameI18n: { en: "Leeseo" } },
    ];
    expect(candidatesFrom(T, C).map((c) => `${c.ko}:${c.en}`).sort()).toEqual(["리노:Lee Know", "리노:Lino", "이서:Leeseo"]);
  });
  it("검색어 = 소속 + 한글 이름 + 지금 영어 칸 + 프로필(겹치는 낱말은 한 번)", () => {
    expect(verifyQuery({ ko: "이서", en: "Leeseo", affiliation: "IVE" })).toBe("IVE 이서 Leeseo 프로필");
    expect(verifyQuery({ ko: "있지", en: "ITZY", affiliation: "" })).toBe("있지 ITZY 프로필");
    expect(verifyQuery({ ko: "IVE", en: "IVE", affiliation: "" })).toBe("IVE 프로필");
  });
  it("넣을 줄 = 통과만 · 같은 한글 이름 + 소속에 둘 다 통과면 예명 쪽", () => {
    const rows = dictionaryRowsFrom([
      { cand: { ko: "리노", en: "Lee Know", affiliation: "Stray Kids" }, verdict: "ok", official: "Lee Know" },
      { cand: { ko: "리노", en: "Lino", affiliation: "Stray Kids" }, verdict: "romanized", official: "Lee Know" },
      { cand: { ko: "장원영", en: "Jang Wonyoung", affiliation: "IVE" }, verdict: "ok", official: "Wonyoung" },
      { cand: { ko: "장원영", en: "Wonyoung", affiliation: "IVE" }, verdict: "ok", official: "Wonyoung" },
    ]);
    expect(rows).toEqual([
      { ko: "리노", en: "Lee Know", affiliation: "Stray Kids" },
      { ko: "장원영", en: "Wonyoung", affiliation: "IVE" },
    ]);
  });
});
