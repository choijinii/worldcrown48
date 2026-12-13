/**
 * NEWS-4 PR 4a(원장 D-137) — 하루 자동 초안 10건 · 넘치면 대기 줄 · 가치 순서. 순수 판단.
 * 가치 순서 = 마감과 최종 크라운 → 주간 차트 → 개막 → 외신 종합 → 장기 1위 · 1위 독주 → 사설 · 기획
 * (같은 종류끼리는 참여가 많은 대회가 위).
 */
import { describe, expect, it } from "vitest";
import { AUTO_DRAFT_MAX_DEFAULT, autoKindRank, autoMaxFrom, isValidAutoMax, queueId, slotOpen, sortByValue, type AutoQueueItem } from "../core/newsAutoQuota";

describe("자리 판단", () => {
  it("처음 값은 10", () => {
    expect(AUTO_DRAFT_MAX_DEFAULT).toBe(10);
  });
  it("10번째까지 자리가 있고 11번째는 없다", () => {
    expect(slotOpen(9, 10)).toBe(true);
    expect(slotOpen(10, 10)).toBe(false);
    expect(slotOpen(11, 10)).toBe(false);
  });
  it("한도 값 — 설정 문서가 없거나 틀리면 10 · 1~50 정수만", () => {
    expect(autoMaxFrom(undefined)).toBe(10);
    expect(autoMaxFrom({ max: 0 })).toBe(10);
    expect(autoMaxFrom({ max: 3.5 })).toBe(10);
    expect(autoMaxFrom({ max: "7" })).toBe(10);
    expect(autoMaxFrom({ max: 7 })).toBe(7);
    expect(isValidAutoMax(1)).toBe(true);
    expect(isValidAutoMax(50)).toBe(true);
    expect(isValidAutoMax(51)).toBe(false);
  });
});

describe("가치 순서", () => {
  it("종류 순서 — 결과 → 주간 → 개막 → 외신 → 장기 1위 · 1위 독주 → 사설 · 기획", () => {
    const kinds = ["feature", "runaway", "press", "open", "editorial", "weekly", "streak", "result"] as const;
    const sorted = sortByValue(kinds.map((kind, i) => ({ kind, queuedAt: i })));
    expect(sorted.map((x) => x.kind)).toEqual(["result", "weekly", "open", "press", "runaway", "streak", "feature", "editorial"]);
    expect(autoKindRank("streak")).toBe(autoKindRank("runaway"));
    expect(autoKindRank("editorial")).toBe(autoKindRank("feature"));
  });
  it("같은 종류끼리는 참여가 많은 대회가 위 · 같으면 먼저 줄 선 것", () => {
    const items: AutoQueueItem[] = [
      { kind: "result", tournamentId: "small", fans: 20, queuedAt: 1 },
      { kind: "result", tournamentId: "big", fans: 900, queuedAt: 2 },
      { kind: "result", tournamentId: "late", fans: 20, queuedAt: 3 },
    ];
    expect(sortByValue(items).map((x) => x.tournamentId)).toEqual(["big", "small", "late"]);
  });
  it("넣은 목록은 바꾸지 않는다", () => {
    const items: AutoQueueItem[] = [{ kind: "press", category: "kpop" }, { kind: "result", tournamentId: "t" }];
    sortByValue(items);
    expect(items[0].kind).toBe("press");
  });
});

describe("대기 줄 문서 이름 — 같은 일은 한 번만", () => {
  it("종류 + 대회 · 분야 · 기획 대화", () => {
    expect(queueId({ kind: "result", tournamentId: "t1" })).toBe("result_t1");
    expect(queueId({ kind: "press", category: "kpop" })).toBe("press_kpop");
    expect(queueId({ kind: "weekly" })).toBe("weekly_all");
    expect(queueId({ kind: "editorial", planningId: "p9" })).toBe("editorial_p9");
  });
});
