/**
 * NEWS-8 PR 2 ③ — 글이 바뀌면 바뀌기 직전 글을 기록에 남기고 · 기사마다 최근 20번만 둔다.
 */
import { describe, expect, it } from "vitest";
import { recordTextHistoryCore, type TextHistoryDeps } from "../core/newsTextHistoryCore";

const doc = (t: string, over: Record<string, unknown> = {}) => ({
  status: "draft",
  title: { ko: t, en: `${t}-en`, es: `${t}-es` },
  subhead: { ko: "", en: "", es: "" },
  body: { ko: [{ type: "lead", text: `${t} 리드` }], en: [], es: [] },
  photo: { url: "p" },
  checkWarnings: [],
  ...over,
});

function fake(existing = 0) {
  const rows: { id: string; data: Record<string, unknown> }[] = Array.from({ length: existing }, (_, i) => ({ id: `old${i}`, data: { savedAtMs: i } }));
  let n = 0;
  const removed: string[] = [];
  const d: TextHistoryDeps = {
    now: () => 1_000_000 + ++n,
    add: async (_slug, data) => {
      rows.push({ id: `new${n}`, data });
    },
    listIdsNewestFirst: async () => [...rows].sort((a, b) => (b.data.savedAtMs as number) - (a.data.savedAtMs as number)).map((r) => r.id),
    remove: async (_slug, ids) => {
      removed.push(...ids);
      for (const id of ids) rows.splice(rows.findIndex((r) => r.id === id), 1);
    },
  };
  return { d, rows, removed };
}

describe("recordTextHistoryCore", () => {
  it("글이 바뀌면 바뀌기 직전 글(글 칸만)을 남긴다", async () => {
    const f = fake();
    expect(await recordTextHistoryCore("s", doc("A"), doc("B"), f.d)).toBe(true);
    expect(f.rows).toHaveLength(1);
    expect(f.rows[0].data.title).toEqual({ ko: "A", en: "A-en", es: "A-es" });
    expect(f.rows[0].data).not.toHaveProperty("photo");
    expect(typeof f.rows[0].data.savedAtMs).toBe("number");
  });

  it("글이 그대로면(검사 칸 · 상태만 바뀜) 남기지 않는다", async () => {
    const f = fake();
    expect(await recordTextHistoryCore("s", doc("A"), doc("A", { checkBlocked: true, status: "archived" }), f.d)).toBe(false);
    expect(f.rows).toHaveLength(0);
  });

  it("21번째 기록이 생기면 가장 오래된 것을 지운다", async () => {
    const f = fake(20);
    await recordTextHistoryCore("s", doc("A"), doc("B"), f.d);
    expect(f.removed).toEqual(["old0"]);
    expect(f.rows).toHaveLength(20);
  });

  it("서버의 그림 글자 번역 쓰기(figureAuto 바뀜 · NEWS-7 ②)는 남기지 않는다 — 저장 한 번에 기록 한 줄", async () => {
    const f = fake();
    const saved = doc("A", { figureAuto: { en: ["x"], es: [] } });
    const translated = { ...saved, body: { ...saved.body, en: [{ type: "lead", text: "A lead" }] }, figureAuto: { en: ["x", "y"], es: [] } };
    expect(await recordTextHistoryCore("s", saved, translated, f.d)).toBe(false);
    expect(f.rows).toHaveLength(0);
    // figureAuto 가 그대로인 저장(대표 [저장])은 그대로 남는다.
    expect(await recordTextHistoryCore("s", saved, { ...doc("B"), figureAuto: { en: ["x"], es: [] } }, f.d)).toBe(true);
  });

  it("새로 생긴 문서 · 지운 문서는 남기지 않는다", async () => {
    const f = fake();
    expect(await recordTextHistoryCore("s", null, doc("B"), f.d)).toBe(false);
    expect(await recordTextHistoryCore("s", doc("A"), null, f.d)).toBe(false);
  });

  it("기사 문서가 지워지면 그 기사의 기록도 모두 지운다", async () => {
    const f = fake(3);
    await recordTextHistoryCore("s", doc("A"), null, f.d);
    expect(f.removed.sort()).toEqual(["old0", "old1", "old2"]);
  });
});
