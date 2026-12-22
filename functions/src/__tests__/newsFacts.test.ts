/**
 * TIOZ-CHECK-1 — 노랑 검사가 맞대 볼 사실 줄(draftSeed.facts). 차트는 하루 2번 발표 → 연속 14번 = 7일(2주 · 14주가 아니다).
 * 공개 기사 20261221-d80ba3 이 "14 Consecutive Weeks" 로 나간 일(2026-12-21)을 막는다.
 */
import { describe, expect, it } from "vitest";
import { buildDraftFacts, streakDays, tournamentNames } from "../core/newsFacts";

const KST = (s: string) => Date.parse(`${s}T00:00:00+09:00`);
const uline = { title: "러브 옵션", titleI18n: { ko: "러브 옵션", en: "Love Options", es: "Opciones de amor" }, deadlineMs: KST("2026-12-26") };

describe("streakDays — 하루 2번 발표", () => {
  it("14번 → 7 · 15번 → 7.5 · 2번 → 1", () => {
    expect(streakDays(14)).toBe("7");
    expect(streakDays(15)).toBe("7.5");
    expect(streakDays(2)).toBe("1");
  });
});

describe("tournamentNames — 대회 공식 이름 세 언어", () => {
  it("titleI18n 그대로", () => {
    expect(tournamentNames(uline)).toEqual({ ko: "러브 옵션", en: "Love Options", es: "Opciones de amor" });
  });
  it("빈 언어는 비워 둔다(지어내지 않는다) · ko 가 비면 제목", () => {
    expect(tournamentNames({ title: "러브 옵션", titleI18n: { ko: "", en: "Love Options", es: "" } })).toEqual({ ko: "러브 옵션", en: "Love Options", es: "" });
    expect(tournamentNames({ title: "러브 옵션" })).toEqual({ ko: "러브 옵션", en: "", es: "" });
  });
  it("제목이 없으면 null", () => {
    expect(tournamentNames({ title: "" })).toBeNull();
    expect(tournamentNames(undefined)).toBeNull();
  });
});

describe("buildDraftFacts", () => {
  it("대회가 있으면 공식 이름 · 마감일", () => {
    const f = buildDraftFacts({ tournament: uline });
    expect(f).toEqual([
      '대회 공식 이름: 한국어 "러브 옵션" · 영어 "Love Options" · 스페인어 "Opciones de amor"',
      "대회 마감일(KST): 2026-12-26",
    ]);
  });
  it("시작일(대회 문서 createdAt — Timestamp 또는 ms) · 마감일 차례", () => {
    const ts = { toMillis: () => KST("2026-12-14") + 3_600_000 };
    expect(buildDraftFacts({ tournament: { ...uline, createdAt: ts } })).toEqual([
      '대회 공식 이름: 한국어 "러브 옵션" · 영어 "Love Options" · 스페인어 "Opciones de amor"',
      "대회 시작일(KST): 2026-12-14",
      "대회 마감일(KST): 2026-12-26",
    ]);
    expect(buildDraftFacts({ tournament: { title: "x", createdAt: KST("2026-12-14") } })).toContain("대회 시작일(KST): 2026-12-14");
  });
  it("영어 · 스페인어 이름이 비면 그 언어는 적지 않는다 · 마감이 없으면 마감 줄 없음", () => {
    expect(buildDraftFacts({ tournament: { title: "러브 옵션", deadlineMs: null } })).toEqual(['대회 공식 이름: 한국어 "러브 옵션"']);
  });
  it("장기 1위 — 14번 = 7일 · 주 단위가 아니다", () => {
    const f = buildDraftFacts({ tournament: uline, streak: { name: "ULINE DANCE", count: 14 } });
    expect(f).toContain('장기 1위: "ULINE DANCE" — 차트 발표 14번 연속 1위 = 7일(차트는 하루 2번 발표한다 · 발표 횟수는 주 · 달이 아니다)');
  });
  it("장기 1위 — 홀수 15번 = 7.5일", () => {
    const f = buildDraftFacts({ streak: { name: "A", count: 15 } });
    expect(f).toEqual(['장기 1위: "A" — 차트 발표 15번 연속 1위 = 7.5일(차트는 하루 2번 발표한다 · 발표 횟수는 주 · 달이 아니다)']);
  });
  it("1위 독주 — 기준 점수 · 연속 횟수와 날 · 지금 차이", () => {
    const f = buildDraftFacts({ runaway: { name: "B", count: 4, gap: 132, threshold: 100 } });
    expect(f).toEqual(['1위 독주: "B" — 2위와 Crown Score 100점 이상 차이를 차트 발표 4번 연속 = 2일 · 지금 차이 132점']);
  });
  it("읽어 온 차트 사진 수(상한)에 닿은 연속은 '이상'으로 적는다 — 실제 연속이 더 길 수 있다", () => {
    expect(buildDraftFacts({ streak: { name: "A", count: 14, atLeast: true } })).toEqual(['장기 1위: "A" — 차트 발표 14번 이상 연속 1위 = 7일 이상(차트는 하루 2번 발표한다 · 발표 횟수는 주 · 달이 아니다)']);
    expect(buildDraftFacts({ runaway: { name: "B", count: 14, gap: 120, threshold: 100, atLeast: true } })).toEqual(['1위 독주: "B" — 2위와 Crown Score 100점 이상 차이를 차트 발표 14번 이상 연속 = 7일 이상 · 지금 차이 120점']);
  });
  it("마감 값이 숫자가 아니면(NaN) 마감 줄을 건너뛴다", () => {
    expect(buildDraftFacts({ tournament: { title: "x", deadlineMs: Number.NaN } })).toEqual(['대회 공식 이름: 한국어 "x"']);
  });
  it("아무것도 없으면 빈 목록", () => {
    expect(buildDraftFacts({})).toEqual([]);
  });
});
