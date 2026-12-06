/**
 * CARD-NO-1 — 지난 카드 채우기 계획(순수). 저장(카운터 · 실행 · 재실행 0)은 tests/rules/card-serial.store.test.ts.
 */
import { describe, expect, it } from "vitest";
// @ts-expect-error — 스크립트 옆 순수 모듈(.mjs · 타입 없음)
import { formatSummaryLines, planSerialBackfill, summarizeAssigned, summarizeSerialPlan } from "../../scripts/backfill-card-serials.lib.mjs";
import { buildSerialFields } from "../core/cardSerial";

const ms = (s: string) => Date.parse(s);
const numbered = new Set(["g1", "g2"]);
const anonymous = new Set(["a1"]);

describe("planSerialBackfill", () => {
  it("만든 시각 순서 · 같으면 문서 id 순", () => {
    const p = planSerialBackfill(
      [
        { id: "g2_t1", voterUid: "g2", createdAtMs: 300, hasSerial: false },
        { id: "g1_tb", voterUid: "g1", createdAtMs: 100, hasSerial: false },
        { id: "g1_ta", voterUid: "g1", createdAtMs: 100, hasSerial: false },
      ],
      numbered,
      anonymous,
    );
    expect(p.todo.map((c: { id: string }) => c.id)).toEqual(["g1_ta", "g1_tb", "g2_t1"]);
  });
  it("익명 계정 · 없는 계정 · 만든 시각 없음 · 이미 번호 있음은 건너뛰고 센다", () => {
    const p = planSerialBackfill(
      [
        { id: "a1_t1", voterUid: "a1", createdAtMs: 1, hasSerial: false },
        { id: "x_t1", voterUid: "gone", createdAtMs: 2, hasSerial: false },
        { id: "g1_t1", voterUid: "g1", createdAtMs: null, hasSerial: false },
        { id: "g1_t2", voterUid: "g1", createdAtMs: 4, hasSerial: true },
        { id: "nouid", voterUid: undefined, createdAtMs: 5, hasSerial: false },
        { id: "g2_t1", voterUid: "g2", createdAtMs: 6, hasSerial: false },
      ],
      numbered,
      anonymous,
    );
    expect(p.todo).toEqual([{ id: "g2_t1", voterUid: "g2", createdAtMs: 6 }]);
    expect(p.skipped).toEqual({ anonymous: 1, missing: 2, noDate: 1, already: 1 });
  });
});

describe("summarizeSerialPlan", () => {
  const todo = [
    { id: "g1_t1", voterUid: "g1", createdAtMs: ms("2026-11-20T00:00:00Z") },
    { id: "g2_t1", voterUid: "g2", createdAtMs: ms("2026-12-31T14:59:59Z") },
    { id: "g2_t2", voterUid: "g2", createdAtMs: ms("2026-12-31T15:00:00Z") },
    { id: "g1_t2", voterUid: "g1", createdAtMs: ms("2027-01-02T00:00:00Z") },
  ];
  const badges = new Map<string, unknown>([
    ["g2", { navy: { grantedAt: new Date("2026-12-03T00:00:00Z") } }],
    ["g1", { turquoise: { earnedAt: new Date("2027-01-01T00:00:00Z") } }],
  ]);
  it("연도별 채울 장수 · 첫 번호와 끝 번호 · 등급 글자별 장수 — 한국 시각으로 연도를 가른다", () => {
    expect(summarizeSerialPlan(todo, badges, new Map([[2026, 5]]), buildSerialFields)).toEqual([
      { year: 2026, count: 2, first: "No. 26-0000006", last: "No. 26N-0000007", grades: { "": 1, T: 0, C: 0, A: 0, N: 1 } },
      { year: 2027, count: 2, first: "No. 27N-0000001", last: "No. 27T-0000002", grades: { "": 0, T: 1, C: 0, A: 0, N: 1 } },
    ]);
  });
  it("채울 것이 없으면 빈 목록", () => {
    expect(summarizeSerialPlan([], badges, new Map(), buildSerialFields)).toEqual([]);
  });
});

describe("summarizeAssigned · formatSummaryLines", () => {
  it("실제로 매긴 결과를 같은 꼴로 묶는다", () => {
    const s = summarizeAssigned([
      { serialYear: 26, serialNo: 2, serialGrade: "N", serialLabel: "No. 26N-0000002" },
      { serialYear: 26, serialNo: 1, serialGrade: "", serialLabel: "No. 26-0000001" },
      { serialYear: 27, serialNo: 1, serialGrade: "T", serialLabel: "No. 27T-0000001" },
    ]);
    expect(s).toEqual([
      { year: 2026, count: 2, first: "No. 26-0000001", last: "No. 26N-0000002", grades: { "": 1, T: 0, C: 0, A: 0, N: 1 } },
      { year: 2027, count: 1, first: "No. 27T-0000001", last: "No. 27T-0000001", grades: { "": 0, T: 1, C: 0, A: 0, N: 0 } },
    ]);
    expect(formatSummaryLines(s)).toEqual([
      "  2026년: 채울 장수 2 · 첫 번호 No. 26-0000001 · 끝 번호 No. 26N-0000002",
      "    등급 글자별: 없음 1 · T 0 · C 0 · A 0 · N 1",
      "  2027년: 채울 장수 1 · 첫 번호 No. 27T-0000001 · 끝 번호 No. 27T-0000001",
      "    등급 글자별: 없음 0 · T 1 · C 0 · A 0 · N 0",
    ]);
    expect(formatSummaryLines([])).toEqual(["  채울 장수 0"]);
  });
});
