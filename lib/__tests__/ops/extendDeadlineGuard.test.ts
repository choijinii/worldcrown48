/**
 * DEADLINE-EXT-2 — 마감 늘리기 스크립트(outputs/DEADLINE-EXT-1/extend-deadline.cjs)의 쓰기 전 멈춤.
 * 숨김 대회는 지금처럼 쓴다 · 공개(active) 대회는 --allow-public 이 있을 때만 쓴다 ·
 * 그 밖의 상태(초안 · ended)는 언제나 멈춘다 · --expect-old 가 다르면 멈춘다.
 */
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { parseArgs, checkWritable } = require(
  path.resolve(__dirname, "../../../outputs/DEADLINE-EXT-1/extend-deadline.cjs"),
) as {
  parseArgs: (argv: string[]) => { id: string; newIso: string; write: boolean; allowPublic: boolean; expectOld: string | null };
  checkWritable: (o: { status: unknown; allowPublic: boolean; expectOld: string | null; oldMs: number }) => void;
};

const OLD = "2026-12-26T14:59:00.000Z";
const oldMs = Date.parse(OLD);

describe("parseArgs", () => {
  it("--allow-public 이 없으면 false, 있으면 true", () => {
    expect(parseArgs(["id1", "2026-12-31T14:59:00Z", "--write"]).allowPublic).toBe(false);
    const a = parseArgs(["id1", "2026-12-31T14:59:00Z", "--expect-old", OLD, "--allow-public", "--write"]);
    expect(a).toEqual({ id: "id1", newIso: "2026-12-31T14:59:00Z", write: true, allowPublic: true, expectOld: OLD });
  });
});

describe("checkWritable", () => {
  it("공개(active) 대회 + --allow-public 없음 → 멈춤", () => {
    expect(() => checkWritable({ status: "active", allowPublic: false, expectOld: OLD, oldMs })).toThrow(/공개 대회/);
  });
  it("공개(active) 대회 + --allow-public 있음 → 씀", () => {
    expect(() => checkWritable({ status: "active", allowPublic: true, expectOld: OLD, oldMs })).not.toThrow();
  });
  it("숨김 대회는 --allow-public 없이도 씀(지금 동작 그대로)", () => {
    expect(() => checkWritable({ status: "hidden", allowPublic: false, expectOld: OLD, oldMs })).not.toThrow();
  });
  it.each(["draft", "ended", undefined])("상태 %s 는 --allow-public 이 있어도 멈춤", (status) => {
    expect(() => checkWritable({ status, allowPublic: true, expectOld: OLD, oldMs })).toThrow(/멈춤/);
  });
  it("--expect-old 가 실제 옛 마감과 다르면 --allow-public 이 있어도 멈춤", () => {
    expect(() =>
      checkWritable({ status: "active", allowPublic: true, expectOld: "2026-12-25T14:59:00.000Z", oldMs }),
    ).toThrow(/옛 마감/);
  });
});
