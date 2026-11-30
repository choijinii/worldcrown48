/**
 * PRESS-1 PR 2a — 기사 서명(결정 C · 대표 승인 문구 2026-11-27 14:42 · 모든 기사 · 3언어).
 */
import { describe, expect, it } from "vitest";
import { MESSAGES } from "../i18n/messages";

describe("news.article.byline", () => {
  it("TIOZ 작성 · WorldCrown48 뉴스데스크 검수 — 3언어 승인 문구 그대로", () => {
    expect(MESSAGES["news.article.byline"]).toEqual({
      ko: "TIOZ 작성 · WorldCrown48 뉴스데스크 검수",
      en: "Written by TIOZ · Reviewed by the WorldCrown48 News Desk",
      es: "Redactado por TIOZ · Revisado por la mesa de noticias de WorldCrown48",
    });
  });
});
