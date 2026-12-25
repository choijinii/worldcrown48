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
  // ENTRY-NAME-5 (대표 2026-12-25) — 지금 영어 칸은 검색어에 넣지 않는다. 넣으면 그 영어가 나오는 다른 사람 글이 근거로 잡힌다(지원 = Jiwon).
  it("검색어 = 소속 + 한글 이름 + 프로필 English name — 지금 영어 칸은 넣지 않는다", () => {
    expect(verifyQuery({ ko: "이서", en: "Leeseo", affiliation: "IVE" })).toBe("IVE 이서 프로필 English name");
    expect(verifyQuery({ ko: "지원", en: "Jiwon", affiliation: "NMIXX" })).not.toContain("Jiwon");
    expect(verifyQuery({ ko: "있지", en: "ITZY", affiliation: "" })).toBe("있지 프로필 English name");
    expect(verifyQuery({ ko: "IVE", en: "IVE", affiliation: "IVE" })).toBe("IVE 프로필 English name");
  });
  it("후보에 그 짝을 쓴 엔트리의 영상 번호가 실린다", () => {
    const T = [{ id: "a", status: "active" }];
    const C = [
      { tournamentId: "a", name: "지원", affiliation: "NMIXX", nameI18n: { en: "Jiwon" }, media: { embed: { videoId: "v1" } } },
      { tournamentId: "a", name: "이서", affiliation: "IVE", nameI18n: { en: "Leeseo" } },
    ];
    const by = Object.fromEntries(candidatesFrom(T, C).map((c) => [c.ko, c.videoIds]));
    expect(by).toEqual({ 지원: ["v1"], 이서: [] });
  });
  it("영상 제목이 있으면 짝의 이름이 제목에 있어야 통과 — 없으면 ③ 영상 속 사람과 다름(그룹 무대 영상도)", () => {
    const pick = { ko: "지원", en: "Jiwon", legalKo: "", legalEn: "", enOwner: "same" };
    const ev = [{ title: "지원 Jiwon", description: "" }];
    const cand = { ko: "지원", en: "Jiwon", affiliation: "NMIXX" };
    expect(classifyPair(cand, pick, ev, ["[직캠] 엔믹스 지우 (NMIXX JIWOO FanCam)"]).verdict).toBe("video-mismatch");
    expect(classifyPair(cand, pick, ev, ["엔믹스 지원 직캠"]).verdict).toBe("ok");
    expect(classifyPair(cand, pick, ev, []).verdict).toBe("ok");
    const v = { ko: "뷔", en: "V", legalKo: "", legalEn: "", enOwner: "same" };
    const vev = [{ title: "뷔 V", description: "" }];
    expect(classifyPair({ ko: "뷔", en: "V", affiliation: "BTS" }, v, vev, ["V of BTS: Tiny Desk Korea"]).verdict).toBe("ok");
    expect(classifyPair({ ko: "뷔", en: "V", affiliation: "BTS" }, v, vev, ["BLACKPINK - 'Lovesick Girls' M/V"]).verdict).toBe("video-mismatch");
    // 본명 · 예명 둘 다 맞는 이름 — 짝이 본명(장원영 = Jang Wonyoung)이어도 제목에 예명(원영 · WONYOUNG)이 있으면 같은 사람.
    const wy = { ko: "원영", en: "Wonyoung", legalKo: "장원영", legalEn: "Jang Wonyoung", enOwner: "same" };
    const wev = [{ title: "원영 Wonyoung 장원영 Jang Wonyoung", description: "" }];
    expect(classifyPair({ ko: "장원영", en: "Jang Wonyoung", affiliation: "IVE" }, wy, wev, ["JINUSEAN 지누션 X WONYOUNG 원영 (IVE) - Tell me"]).verdict).toBe("ok");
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

describe("nameInTitle = webPick.nameInText (같은 규칙)", () => {
  it("같은 경우에 같은 답", async () => {
    const { nameInTitle } = await import("../../scripts/verify-official-names.lib.mjs");
    const { nameInText } = await import("../core/officialNames/webPick");
    const cases: [string, string][] = [
      ["V of BTS: Tiny Desk Korea", "V"], ["BLACKPINK - 'Lovesick Girls' M/V", "V"], ["샤이니 키 직캠", "키"], ["Monkey 스트레이 키즈", "Key"],
      ["Stray Kids I.N FanCam", "I.N"], ["BTS JIN-EPIPHANY live performance", "Jin"], ["엔믹스-지우 직캠", "지우"], ["엔믹스 지우 (NMIXX JIWOO)", "지원"], ["엔믹스 지우 (NMIXX JIWOO)", "Jiwoo"], ["", "지우"],
    ];
    for (const [t, n] of cases) expect([t, n, nameInTitle(t, n)]).toEqual([t, n, nameInText(t, n)]);
  });
});
