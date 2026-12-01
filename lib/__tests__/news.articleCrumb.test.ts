/**
 * PRESS-1 PR 2a — 분류 표시(결정 A · §5 "{분야} · WORLD PRESS") · 분야 비교(홈 거름 고장).
 * 기사의 분야 칸은 소문자(`kpop`) · 카테고리 문서 id 는 대문자(`KPOP`) — 대소문자 무시로 맞춘다.
 */
import { describe, expect, it } from "vitest";
import { articleCrumb, isPressArticle, sameCategory } from "../news/articleCrumb";
import { toArticleRecord } from "../news/articleRecord";

const CATS = [
  { id: "KPOP", name: { ko: "K-POP", en: "K-POP", es: "K-POP" } },
  { id: "CREATOR", name: { ko: "크리에이터", en: "CREATOR", es: "CREADORES" } },
];

describe("sameCategory", () => {
  it("대소문자 무시로 같은 분야", () => {
    expect(sameCategory("kpop", "KPOP")).toBe(true);
    expect(sameCategory("KPOP", "KPOP")).toBe(true);
    expect(sameCategory("kpop", "CREATOR")).toBe(false);
  });
  it("한쪽이라도 비면 false", () => {
    expect(sameCategory(undefined, "KPOP")).toBe(false);
    expect(sameCategory("kpop", null)).toBe(false);
    expect(sameCategory("", "")).toBe(false);
  });
});

describe("isPressArticle", () => {
  it("origin cron_press 만 외신", () => {
    expect(isPressArticle({ origin: "cron_press" })).toBe(true);
    expect(isPressArticle({ origin: "manual_ai" })).toBe(false);
    expect(isPressArticle({ origin: null })).toBe(false);
  });
});

describe("articleCrumb", () => {
  const press = { template: "column", origin: "cron_press", category: "kpop" };

  it("외신 + 분야 → '{분야 이름} · WORLD PRESS' — 홈 분야 탭과 같은 글자(영어 이름 대문자 · 3언어 공통)", () => {
    expect(articleCrumb(press, CATS, "ko")).toBe("K-POP · WORLD PRESS");
    const creator = { ...press, category: "creator" };
    for (const lang of ["ko", "en", "es"] as const) expect(articleCrumb(creator, CATS, lang)).toBe("CREATOR · WORLD PRESS");
  });

  it("영어 이름이 비면 카테고리 id 대문자(홈 탭과 같은 규칙)", () => {
    const cats = [{ id: "KDRAMA", name: { ko: "케이드라마", en: "", es: "" } }];
    expect(articleCrumb({ ...press, category: "kdrama" }, cats, "ko")).toBe("KDRAMA · WORLD PRESS");
  });

  it("카테고리를 아직 못 읽었거나 목록에 없는 분야 → 'WORLD PRESS'", () => {
    expect(articleCrumb(press, null, "ko")).toBe("WORLD PRESS");
    expect(articleCrumb({ ...press, category: "kdrama" }, CATS, "en")).toBe("WORLD PRESS");
  });

  it("분야 칸이 없는 외신 · 손 칼럼은 옛 표시 COLUMN 그대로", () => {
    expect(articleCrumb({ template: "column", origin: "cron_press" }, CATS, "ko")).toBe("COLUMN");
    expect(articleCrumb({ template: "column", origin: "manual_ai", category: "kpop" }, CATS, "ko")).toBe("COLUMN");
  });

  it("개막 · 결과 · 주간 · 모르는 종류는 옛 표시 그대로", () => {
    expect(articleCrumb({ template: "open", origin: "event_open" }, CATS, "ko")).toBe("TOURNAMENT OPEN");
    expect(articleCrumb({ template: "result", origin: "event_champion" }, CATS, "ko")).toBe("RESULT");
    expect(articleCrumb({ template: "weekly", origin: "cron_weekly" }, CATS, "ko")).toBe("WEEKLY CHART");
    expect(articleCrumb({ template: "???", origin: "manual_blank" }, CATS, "ko")).toBe("NEWS");
  });
});

describe("toArticleRecord — 분야 칸", () => {
  it("문자열이면 싣고, 없으면 undefined", () => {
    expect(toArticleRecord("a", { template: "column", origin: "cron_press", category: "kpop" }).category).toBe("kpop");
    expect(toArticleRecord("b", { template: "open" }).category).toBeUndefined();
    expect(toArticleRecord("c", { template: "open", category: 3 }).category).toBeUndefined();
  });
});
