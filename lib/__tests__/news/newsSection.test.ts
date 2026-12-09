/**
 * NEWS-4 PR 1 — 뉴스 분류 7개(결정 A). 분류는 저장 칸이 아니라 기사의 기존 칸에서 계산한다.
 */
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/lib/i18n/messages";
import { NEWS_SECTIONS, isNewsSection, sectionHref, sectionOf, sectionsWithArticles } from "@/lib/news/newsSection";

describe("NEWS_SECTIONS", () => {
  it("7개 · 이 순서", () => {
    expect(NEWS_SECTIONS).toEqual(["open", "chart", "weekly", "issue", "editorial", "feature", "world"]);
  });
});

describe("sectionOf — 기사 종류 8가지 + 외신 + 옛 자유 칼럼", () => {
  it.each([
    ["open", "event_open", "open"],
    ["result", "event_champion", "chart"],
    ["weekly", "cron_weekly", "weekly"],
    ["streak", "event_streak", "issue"],
    ["runaway", "event_runaway", "issue"],
    ["editorial", "manual_ai", "editorial"],
    ["feature", "manual_ai", "feature"],
  ])("template %s (origin %s) → %s", (template, origin, section) => {
    expect(sectionOf({ template, origin })).toBe(section);
  });

  it("외신은 origin 으로 가린다 — template 이 column 이어도 world", () => {
    expect(sectionOf({ template: "column", origin: "cron_press" })).toBe("world");
  });

  it("외신이 아닌 column(옛 손 생성 자유 칼럼)은 어느 분류도 아니다", () => {
    expect(sectionOf({ template: "column", origin: "manual_ai" })).toBeNull();
    expect(sectionOf({ template: "column" })).toBeNull();
  });

  it("손으로 만든 주간 기사도 template 으로 가린다", () => {
    expect(sectionOf({ template: "weekly", origin: "manual_ai" })).toBe("weekly");
  });

  it("모르는 종류 · 빈 값은 null", () => {
    expect(sectionOf({ template: "monthly", origin: null })).toBeNull();
    expect(sectionOf({ template: null })).toBeNull();
  });
});

describe("주소 · 키 검사", () => {
  it("sectionHref = /news/section/{key}", () => {
    expect(NEWS_SECTIONS.map(sectionHref)).toEqual([
      "/news/section/open",
      "/news/section/chart",
      "/news/section/weekly",
      "/news/section/issue",
      "/news/section/editorial",
      "/news/section/feature",
      "/news/section/world",
    ]);
  });
  it("isNewsSection 은 7개 키만 통과시킨다", () => {
    expect(isNewsSection("issue")).toBe(true);
    expect(isNewsSection("press")).toBe(false);
    expect(isNewsSection("result")).toBe(false);
    expect(isNewsSection(undefined)).toBe(false);
  });
});

describe("sectionsWithArticles — 기사가 있는 분류만 · 분류 순서대로", () => {
  it("기사가 없는 분류는 빠진다", () => {
    const got = sectionsWithArticles([
      { template: "column", origin: "cron_press" },
      { template: "weekly", origin: "cron_weekly" },
      { template: "column", origin: "manual_ai" },
      { template: "weekly", origin: "manual_ai" },
    ]);
    expect(got).toEqual(["weekly", "world"]);
  });
  it("기사가 없으면 빈 목록", () => expect(sectionsWithArticles([])).toEqual([]));
});

describe("분류 이름 3언어 (결정 B · 대표 승인 2026-12-09 11:48 KST)", () => {
  const PAGE: [string, string, string, string][] = [
    ["open", "개막", "Opening", "Apertura"],
    ["chart", "차트", "Chart", "Chart"],
    ["weekly", "주간 차트", "Weekly Chart", "Chart semanal"],
    ["issue", "이슈", "Issue", "Actualidad"],
    ["editorial", "사설", "Editorial", "Editorial"],
    ["feature", "기획", "Feature", "Reportaje"],
    ["world", "외신", "World Press", "Prensa internacional"],
  ];
  it.each(PAGE)("지면 news.section.%s", (key, ko, en, es) => {
    expect(MESSAGES[`news.section.${key}` as keyof typeof MESSAGES]).toEqual({ ko, en, es });
  });
  it.each(PAGE)("대기함 newsdesk.section.%s — ko 만 긴 이름(차트 · 이슈), en · es 는 지면과 같다", (key, ko, en, es) => {
    const longKo: Record<string, string> = { chart: "마감과 최종 차트", issue: "이슈 (장기 1위 · 독주)" };
    expect(MESSAGES[`newsdesk.section.${key}` as keyof typeof MESSAGES]).toEqual({ ko: longKo[key] ?? ko, en, es });
  });
});
