/** ENTER-FIX-1 §2-B — 완주 화면 [Newsroom] 이 갈 곳: 이 대회를 다룬 발행된 기사 중 가장 최근 것. */
import { describe, expect, it } from "vitest";
import { latestArticleHref, type TournamentArticleRow } from "@/lib/news/tournamentArticle";

const row = (slug: string, ms: number, title: Partial<Record<"ko" | "en" | "es", string>> = { ko: "k", en: "e", es: "s" }): TournamentArticleRow => ({
  slug,
  publishedAtMs: ms,
  title: { ko: "", en: "", es: "", ...title },
});

describe("latestArticleHref", () => {
  it("기사가 있으면 가장 최근 발행 기사로", () => {
    expect(latestArticleHref([row("old", 100), row("new", 300), row("mid", 200)], "ko")).toBe("/news/new");
  });
  it("기사가 없으면 뉴스룸 홈", () => {
    expect(latestArticleHref([], "en")).toBe("/news");
  });
  it("가장 최근 기사에 지금 언어 판이 없으면 뉴스룸 홈", () => {
    expect(latestArticleHref([row("old", 100), row("new", 300, { ko: "k" })], "es")).toBe("/news");
  });
  it("빈칸만 있는 제목은 언어 판이 없는 것", () => {
    expect(latestArticleHref([row("new", 300, { ko: "k", en: "   " })], "en")).toBe("/news");
  });
  it("발행 시각을 모르는 기사는 맨 뒤", () => {
    expect(latestArticleHref([{ ...row("x", 0), publishedAtMs: null }, row("y", 5)], "ko")).toBe("/news/y");
  });
  it("slug 는 주소에 맞게 인코딩", () => {
    expect(latestArticleHref([row("a b", 1)], "ko")).toBe("/news/a%20b");
  });
});
