/**
 * NEWS-16(대표 2027-01-02) — 개인 · 팀 대회 씨앗으로 마감 초안을 에뮬레이터에 만들고, 저장 뒤 검사까지 같은 규칙인지 본다.
 * Emulator-backed: run via `npm run test:rules`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { runResultDraft } from "../../functions/src/core/newsDraftRunners";
import { recheckPatch } from "../../functions/src/core/newsCheckState";
import { PERSON_COUNT_LINE, loadPersonEntries } from "../../functions/src/core/newsPersonEntries";

process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
let app: App;
let db: Firestore;
beforeAll(() => {
  app = initializeApp({ projectId: "wc48-rules-news-16" }, "news-16-store");
  db = getFirestore(app);
});
afterAll(async () => void (await deleteApp(app)));
beforeEach(async () => {
  for (const c of ["news", "tournaments", "ranking_cache"]) await db.recursiveDelete(db.collection(c));
});

const NOW = Date.parse("2027-01-02T15:00:00+09:00");
async function draftFor(id: string, entryUnit?: string) {
  await db.doc(`tournaments/${id}`).set({ title: "시험 대회", status: "active", category: "KPOP", tournamentDeadline: NOW - 1000, ...(entryUnit ? { entryUnit } : {}) });
  await db.doc(`ranking_cache/${id}`).set({ runsTotal: 40, rankings: [{ rank: 1, contestantId: "a", name: "가온", crownScore: 399, placementRate: 0.2, winRate: 0.15, shareRate: 0.728 }] });
  let prompt = "";
  const outcome = await runResultDraft(id, {
    createMessage: async (p: string) => ((prompt = p), JSON.stringify({ title: "마지막 장면", subhead: "", body: [{ type: "lead", text: "48명 가운데 가온이 399점으로 1위입니다. 선택률 72.8%, 우승률 15.0%입니다." }, { type: "closer", text: "이야기는 이어집니다." }] })),
    writeNewsDraft: async (d: { slug: string }) => void (await db.doc(`news/${id}`).set(d)),
    newSlug: () => "20270102-aaaaaa", kstDay: () => "2027-01-02", stamp: () => "지금", nowMs: () => NOW, logError: console.error, logInfo: () => undefined,
    loadPolicyLines: async () => [], existingDraftKeys: async () => [],
    loadTournament: async (t: string) => (await db.doc(`tournaments/${t}`).get()).data(), loadRankingCache: async (t: string) => (await db.doc(`ranking_cache/${t}`).get()).data(),
  } as never);
  expect(outcome).toBe("written");
  return { prompt, doc: (await db.doc(`news/${id}`).get()).data()! };
}

describe("마감 초안 → 저장 뒤 검사", () => {
  it("개인 대회 — 경고 0 · 지시문에 '명' 줄 · 저장 뒤에도 0", async () => {
    const { prompt, doc } = await draftFor("person", "individual");
    expect(prompt).toContain(PERSON_COUNT_LINE);
    expect(doc).toMatchObject({ checkWarnings: [], checkBlocked: false });
    const person = await loadPersonEntries(db, doc);
    expect(person).toBe(true);
    const edited = { ...doc, subhead: { ko: "48명의 이야기", en: "", es: "" } };
    expect(recheckPatch(edited, undefined, { koOnly: true, personEntries: person })).toMatchObject({ checkWarnings: [], checkBlocked: false });
  });
  it.each([["team", "group"], ["other", "other"], ["old", undefined]])("%s 대회(단위 %s) — 걸린 말은 '48명' 하나 · 발행 막힘", async (id, unit) => {
    const { prompt, doc } = await draftFor(id, unit);
    expect(prompt).not.toContain(PERSON_COUNT_LINE);
    expect([...new Set(doc.checkWarnings.map((w: { match: string }) => w.match))]).toEqual(["48명"]);
    expect(doc.checkBlocked).toBe(true);
    expect(await loadPersonEntries(db, doc)).toBe(false);
  });
});
