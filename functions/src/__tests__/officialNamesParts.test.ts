import { describe, it, expect } from "vitest";
import { appearsIn, personQuery, personWords, sameName } from "../core/officialNames/nameEvidence";
import { monthKey, planBudget, NAME_LOOKUP_DEFAULTS, readLookupConfig } from "../core/officialNames/searchBudget";
import { dictKey, findInDictionary } from "../core/officialNames/nameDictionary";
import { pickWikidataName } from "../core/officialNames/wikidata";

// ENTRY-NAME-2 (원장 D-170) — 공식 이름 찾기의 순수 부품.

describe("nameEvidence", () => {
  it("근거 글에 이름이 글자 그대로 있는지 — 대소문자 · 띄어쓰기 무시, 다른 글자는 안 됨", () => {
    const text = "Stage Name: Leeseo (이서) Birth Name: Lee Hyun Seo (이현서)";
    expect(appearsIn(text, "LEESEO")).toBe(true);
    expect(appearsIn(text, "이서")).toBe(true);
    expect(appearsIn(text, "Lee Seo")).toBe(true); // 띄어쓰기만 다름
    expect(appearsIn(text, "장리인")).toBe(false);
    expect(appearsIn(text, "")).toBe(false);
  });

  it("이름이 같은지 — 대소문자 · 띄어쓰기 · 기호만 다르면 같다", () => {
    expect(sameName("TVXQ!", "tvxq")).toBe(true);
    expect(sameName("NCT DREAM", "NCT Dream")).toBe(true);
    expect(sameName("이서", "장리인")).toBe(false);
  });

  it("그림 검색어에서 무대 · 공연 같은 군말을 빼고 사람 낱말만", () => {
    expect(personWords("IVE Leeseo stage performance")).toBe("IVE Leeseo");
    expect(personWords("THE BOYZ Eric live fancam")).toBe("THE BOYZ Eric");
    expect(personWords("")).toBe("");
  });

  it("검색어 = 그림 검색어의 사람 낱말 + 프로필 — 없으면 이름 + 소속", () => {
    expect(personQuery({ name: "장리인", affiliation: "IVE", imageSearchKeyword: "IVE Leeseo stage performance" })).toBe(
      "IVE Leeseo 프로필",
    );
    expect(personQuery({ name: "임영웅", affiliation: "", imageSearchKeyword: "" })).toBe("임영웅 프로필");
    expect(personQuery({ name: "리노", affiliation: "Stray Kids", imageSearchKeyword: "" })).toBe("리노 Stray Kids 프로필");
  });
});

describe("searchBudget", () => {
  it("달 열쇠는 한국 시각", () => {
    expect(monthKey(Date.parse("2026-12-31T15:30:00Z"))).toBe("2027-01"); // KST 1/1 00:30
    expect(monthKey(Date.parse("2026-12-21T05:00:00Z"))).toBe("2026-12");
  });

  it("설정을 못 읽으면 기본값(월 15달러 · 1,000번에 5달러)", () => {
    expect(readLookupConfig(undefined)).toEqual(NAME_LOOKUP_DEFAULTS);
    expect(readLookupConfig({ monthlyBudgetUsd: "abc", usdPer1000: -1 })).toEqual(NAME_LOOKUP_DEFAULTS);
    expect(readLookupConfig({ monthlyBudgetUsd: 30 })).toEqual({ monthlyBudgetUsd: 30, usdPer1000: 5 });
    expect(NAME_LOOKUP_DEFAULTS).toEqual({ monthlyBudgetUsd: 15, usdPer1000: 5 });
  });

  it("남은 돈만큼만 검색을 허락하고, 닿으면 reached", () => {
    const cfg = { monthlyBudgetUsd: 15, usdPer1000: 5 }; // 3,000번
    expect(planBudget(0, 48, cfg)).toEqual({ allowed: 48, reached: false });
    expect(planBudget(2990, 48, cfg)).toEqual({ allowed: 10, reached: true });
    expect(planBudget(3000, 48, cfg)).toEqual({ allowed: 0, reached: true });
    expect(planBudget(5000, 1, cfg)).toEqual({ allowed: 0, reached: true });
    expect(planBudget(2952, 48, cfg)).toEqual({ allowed: 48, reached: false }); // 딱 맞게 끝
  });
});

describe("nameDictionary", () => {
  const rows = [
    { ko: "이서", en: "Leeseo", affiliation: "IVE" },
    { ko: "방탄소년단", en: "BTS", affiliation: "" },
    { ko: "민지", en: "Minji", affiliation: "NewJeans" },
    { ko: "민지", en: "Minji", affiliation: "BILLLIE" },
  ];

  it("열쇠 = 이름 + 소속(대소문자 · 띄어쓰기 무시)", () => {
    expect(dictKey("NCT Dream", "SM")).toBe("nctdream|sm");
  });

  it("한글 이름이나 영어 이름으로 찾는다 — 소속이 맞는 짝만", () => {
    expect(findInDictionary(rows, { name: "이서", affiliation: "IVE", imageSearchKeyword: "" })).toEqual({ ko: "이서", en: "Leeseo" });
    expect(findInDictionary(rows, { name: "Leeseo", affiliation: "ive", imageSearchKeyword: "" })).toEqual({ ko: "이서", en: "Leeseo" });
    expect(findInDictionary(rows, { name: "민지", affiliation: "NewJeans", imageSearchKeyword: "" })).toEqual({ ko: "민지", en: "Minji" });
  });

  it("그림 검색어의 사람 낱말로도 찾는다 — AI 가 한글 이름만 틀린 칸(장리인 🔎 IVE Leeseo)", () => {
    expect(findInDictionary(rows, { name: "장리인", affiliation: "IVE", imageSearchKeyword: "IVE Leeseo stage performance" })).toEqual({
      ko: "이서",
      en: "Leeseo",
    });
  });

  it("소속이 다르거나 없는 짝은 쓰지 않는다 — 같은 이름 다른 사람", () => {
    expect(findInDictionary(rows, { name: "민지", affiliation: "", imageSearchKeyword: "" })).toBeNull();
    expect(findInDictionary(rows, { name: "이서", affiliation: "ENHYPEN", imageSearchKeyword: "" })).toBeNull();
  });
});

describe("wikidata — 그룹 엔트리만", () => {
  const bts = { labels: { ko: { value: "방탄소년단" }, en: { value: "BTS" } }, descriptions: { en: { value: "South Korean boy band" } } };
  it("한국어 · 영어 이름표가 둘 다 있고 이름이 맞으면", () => {
    expect(pickWikidataName([bts], { name: "방탄소년단" })).toEqual({ ko: "방탄소년단", en: "BTS" });
    expect(pickWikidataName([bts], { name: "BTS" })).toEqual({ ko: "방탄소년단", en: "BTS" });
  });
  it("이름이 어느 쪽에도 맞지 않거나 이름표가 하나 없으면 null", () => {
    expect(pickWikidataName([bts], { name: "블랙핑크" })).toBeNull();
    expect(pickWikidataName([{ labels: { en: { value: "BTS" } } }], { name: "BTS" })).toBeNull();
    expect(pickWikidataName([], { name: "BTS" })).toBeNull();
  });
});
