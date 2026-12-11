/**
 * NEWS-4 PR 3 — 기사 페이지 머리 · 꼬리의 작은 규칙(원장 D-136 · 캔버스 ②).
 */
import { describe, expect, it } from "vitest";
import { articleChartHref, articleKicker, formatAnnouncedDate } from "@/lib/news/articlePage";

describe("formatAnnouncedDate — 발표 날짜(한국 날짜)", () => {
  it("YYYY-MM-DD", () => {
    expect(formatAnnouncedDate(Date.UTC(2026, 11, 4, 0, 0))).toBe("2026-12-04");
  });

  it("한국 시각으로 날짜가 넘어가면 다음 날", () => {
    expect(formatAnnouncedDate(Date.UTC(2026, 11, 4, 15, 30))).toBe("2026-12-05");
  });

  it("시각이 없으면 빈 글자", () => {
    expect(formatAnnouncedDate(null)).toBe("");
  });
});

describe("articleKicker — 머리 한 줄 '분야 · 분류 · 발표 날짜'", () => {
  it("셋을 가운뎃점으로 잇는다", () => {
    expect(articleKicker("K-POP", "주간 차트", "2026-12-04 발표")).toBe("K-POP · 주간 차트 · 2026-12-04 발표");
  });

  it("없는 조각은 뺀다(분류 없는 옛 기사 · 분야 없는 기사)", () => {
    expect(articleKicker(null, "", "2026-12-04 발표")).toBe("2026-12-04 발표");
    expect(articleKicker("K-POP", "", "")).toBe("K-POP");
  });
});

describe("articleChartHref — [이 대회 차트 보기]", () => {
  it("대회가 이어진 기사는 그 대회 차트", () => {
    expect(articleChartHref({ tournamentId: "t 1", evidence: {} })).toBe("/arena/t%201/ranking");
  });

  it("기사 칸에 없으면 근거의 대회", () => {
    expect(articleChartHref({ evidence: { tournamentId: "kp1" } })).toBe("/arena/kp1/ranking");
  });

  it("대회가 없는 기사(주간 차트 · 외신)는 단추 없음", () => {
    expect(articleChartHref({ evidence: {} })).toBeNull();
    expect(articleChartHref({ tournamentId: "", evidence: { tournamentId: "" } })).toBeNull();
  });
});
