import { describe, it, expect, vi } from "vitest";
import { runWrite } from "../../scripts/backfill-name-i18n.lib.mjs";
import { checkNameI18n } from "../../scripts/check-name-i18n.lib.mjs";
import { contestantMetaOf, buildTallies } from "../core/rankingAggregator";

// ENTRY-NAME-1 통합 — 검수표 → --write 길이 표의 값만 쓰고(한글 이름은 그대로), 쓴 값이
// 다음 차트 생성(contestantMetaOf → buildTallies)에 그대로 실리는지. 실서비스와 같은 모양의 시험 자료.

const blank = (name: string) => ({ ko: name, en: "", es: "" });
const docs = [
  { id: "KADq2AqdIm5sNRQFLbn5", tournamentId: "t", order: 1, name: "방탄소년단", nameI18n: blank("방탄소년단") },
  { id: "edekAdFRjjkj6GTvUaLX", tournamentId: "t", order: 25, name: "동방신기", nameI18n: blank("동방신기") },
  { id: "zO45HkfAcpQ9UvzLtAtY", tournamentId: "t", order: 22, name: "장리인", nameI18n: blank("장리인") },
  { id: "a8wqKawljHzUFsy2VuD3", tournamentId: "t", order: 3, name: "Nana 및 Vespera Dance", nameI18n: blank("Nana 및 Vespera Dance") },
  { id: "ELDfilledaaaaaaaaaaa", tournamentId: "t", order: 4, name: "아이유", nameI18n: { ko: "아이유", en: "IU", es: "IU" } },
];

// "대표 확인" 행은 영어 칸을 비워 둔다 → 쓰지 않는다.
const md = [
  "| 순서 | 한글 | 영어 (en = es) | id |",
  "|---|---|---|---|",
  "| 1 | 방탄소년단 | BTS | KADq2AqdIm5sNRQFLbn5 |",
  "| 25 | 동방신기 | TVXQ! | edekAdFRjjkj6GTvUaLX |",
  "| 22 | 장리인 |  | zO45HkfAcpQ9UvzLtAtY |",
  "| 3 | Nana 및 Vespera Dance |  | a8wqKawljHzUFsy2VuD3 |",
].join("\n");

function applied(writes: { id: string; nameI18n: Record<string, string> }[]) {
  const byId = new Map(writes.map((w) => [w.id, w.nameI18n]));
  return docs.map((d) => (byId.has(d.id) ? { ...d, nameI18n: byId.get(d.id)! } : d));
}

describe("ENTRY-NAME-1 · 검수표 → --write → 차트", () => {
  it("표의 영어 값만 쓴다 · en = es · ko 는 문서의 한글 이름 · 빈 영어 칸은 건너뜀", async () => {
    const write = vi.fn();
    const { writes, skipped } = await runWrite({ loadContestants: async () => docs, write }, md);
    expect(writes).toEqual([
      { id: "KADq2AqdIm5sNRQFLbn5", nameI18n: { ko: "방탄소년단", en: "BTS", es: "BTS" } },
      { id: "edekAdFRjjkj6GTvUaLX", nameI18n: { ko: "동방신기", en: "TVXQ!", es: "TVXQ!" } },
    ]);
    expect(skipped.map((s: { reason: string }) => s.reason)).toEqual(["empty-en", "empty-en"]);
    expect(write).toHaveBeenCalledTimes(1);
    // 쓰는 칸은 nameI18n 하나뿐 — name 은 쓰기 값에 없다.
    for (const w of writes) expect(Object.keys(w)).toEqual(["id", "nameI18n"]);
  });

  it("쓴 뒤 검사는 대표 확인 2개만 남기고, 차트 행에는 영어 이름이 그대로 실린다", async () => {
    const { writes } = await runWrite({ loadContestants: async () => docs, write: vi.fn() }, md);
    const after = applied(writes);

    const check = checkNameI18n([{ id: "t", status: "active" }], after);
    expect(check.problems.map((p: { id: string }) => p.id)).toEqual(["a8wqKawljHzUFsy2VuD3", "zO45HkfAcpQ9UvzLtAtY"]);

    const tallies = buildTallies(
      new Map([["KADq2AqdIm5sNRQFLbn5", 3]]),
      after.map((d) => contestantMetaOf(d.id, d as unknown as Record<string, unknown>)),
    );
    const bts = tallies.find((t) => t.contestantId === "KADq2AqdIm5sNRQFLbn5")!;
    expect(bts.name).toBe("방탄소년단");
    expect(bts.nameI18n).toEqual({ ko: "방탄소년단", en: "BTS", es: "BTS" });
    expect(bts.voteCount).toBe(3); // 이름만 바뀌고 셈은 그대로
  });

  it("다시 돌려도 이미 채운 칸은 건너뛴다", async () => {
    const { writes } = await runWrite({ loadContestants: async () => docs, write: vi.fn() }, md);
    const again = await runWrite({ loadContestants: async () => applied(writes), write: vi.fn() }, md);
    expect(again.writes).toEqual([]);
    expect(again.skipped.filter((s: { reason: string }) => s.reason === "already-filled")).toHaveLength(2);
  });
});
