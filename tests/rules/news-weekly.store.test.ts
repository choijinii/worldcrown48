/**
 * WEEKLY-1 — 주간 차트 초안(대회 하나에 하나) · 편집 방침 날짜의 에뮬레이터 통합. AI 는 가짜.
 *
 *   · 대회 3개 → 3건 · 6개 → 2건 · 같은 날 다시 → 0건 · 다음 주 → 지난주에 없던 2건
 *   · 건마다 대회 id · 재료 글자에 다른 대회 제목 0건
 *   · 하루 한도에 걸린 건은 대기 줄에 대회 이름으로 서고, 다음 날 꺼낸 초안도 그 대회 하나의 재료
 *   · 편집 방침 저장 — 글을 고친 줄만 오늘
 * Emulator-backed: run via `npm run test:rules`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { FieldValue, Timestamp, getFirestore, type Firestore } from "firebase-admin/firestore";
import { makeAutoStore } from "../../functions/src/core/newsAutoStore";
import { drainAutoQueue, runQueued, type QueueRunners } from "../../functions/src/core/newsAutoDrain";
import { runQueuedWeekly, runWeeklyDrafts, type WeeklyDeps } from "../../functions/src/core/newsDraftRunners";
import { makeWeeklyStore } from "../../functions/src/core/newsWeeklyStore";
import { savePolicyLines } from "../../functions/src/core/newsPolicyStore";
import type { AutoGate } from "../../functions/src/core/newsAutoQuota";

const PROJECT_ID = "wc48-rules-news-weekly";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";

let app: App;
let db: Firestore;
beforeAll(() => {
  app = initializeApp({ projectId: PROJECT_ID }, "news-weekly-store");
  db = getFirestore(app);
});
afterAll(async () => {
  await deleteApp(app);
});
beforeEach(async () => {
  for (const c of ["news_auto_usage", "news_auto_queue", "news", "tournaments", "ranking_cache"]) await db.recursiveDelete(db.collection(c));
  await Promise.all([db.doc("config/newsAuto").delete(), db.doc("config/newsPolicy").delete()]);
});

const noon = (day: string) => Date.parse(`${day}T03:00:00Z`);
const title = (i: number) => `무대 이름 ${i}번`;

async function seed(n: number): Promise<void> {
  const b = db.batch();
  const put = (id: string, name: string, doc: Record<string, unknown>, runsTotal: number) => {
    b.set(db.doc(`tournaments/${id}`), { status: "active", title: name, hostUid: "op", createdAt: Timestamp.fromMillis(noon("2026-12-01")), tournamentDeadline: Timestamp.fromMillis(noon("2027-03-01")), ...doc });
    b.set(db.doc(`ranking_cache/${id}`), {
      tournamentId: id,
      runsTotal,
      rankings: [1, 2, 3, 4].map((r) => ({ rank: r, contestantId: `${id}-c${r}`, name: `${name} 엔트리 ${r}`, crownScore: 500 - r, placementRate: 0.5, winRate: 0.2, shareRate: 0.6 })),
    });
  };
  for (let i = 0; i < n; i++) put(`t${i}`, title(i), {}, 20 + i);
  put("closed", "마감된 무대", { tournamentDeadline: Timestamp.fromMillis(noon("2026-12-20")) }, 99);
  put("hidden", "숨긴 무대", { status: "hidden" }, 99);
  put("few", "아홉 판 무대", {}, 9);
  put("test", "시험 무대", { e2e: true }, 99);
  await b.commit();
}

let token = 0;
function deps(day: string, gate?: AutoGate): WeeklyDeps {
  return {
    ...makeWeeklyStore(db),
    createMessage: async () => JSON.stringify({ title: "한 주의 무대", subhead: "부제", blocks: [{ type: "lead", text: "팬들의 마음이 모였습니다." }] }),
    writeNewsDraft: async (d) => void (await db.doc(`news/${d.slug}`).set({ ...d, createdAt: Timestamp.fromMillis(noon(day)) })),
    newSlug: (d) => `${d.replace(/-/g, "")}-${String(token++).padStart(6, "0")}`,
    kstDay: () => day,
    stamp: () => `${day} 12:00 KST`,
    nowMs: () => noon(day),
    logError: () => {},
    logInfo: () => {},
    loadPolicyLines: async () => [],
    ...(gate ? { gate } : {}),
  };
}
const drafts = async () => (await db.collection("news").get()).docs.map((d) => d.data());
/** 재료 · 사실 줄에 자기 대회 제목이 있고 다른 대회 제목은 하나도 없다. */
function expectOnlyOwn(d: Record<string, unknown>): void {
  const seedDoc = d.draftSeed as { data: string; facts: string[] };
  const text = [seedDoc.data, ...seedDoc.facts].join("\n");
  const all = [...Array.from({ length: 6 }, (_, i) => [`t${i}`, title(i)]), ["closed", "마감된 무대"], ["hidden", "숨긴 무대"], ["few", "아홉 판 무대"], ["test", "시험 무대"]];
  for (const [id, name] of all) (id === d.tournamentId ? expect(text).toContain(name) : expect(text).not.toContain(name));
}

describe("주간 차트 초안 — 대회 하나에 하나", () => {
  it("대회 3개 → 3건 · 건마다 그 대회만 · 마감 · 숨김 · 시험 · 9판은 없음", async () => {
    await seed(3);
    const r = await runWeeklyDrafts(deps("2027-01-01"));
    expect(r.written).toEqual(["t2", "t1", "t0"]);
    const ds = await drafts();
    expect(ds.map((d) => d.tournamentId).sort()).toEqual(["t0", "t1", "t2"]);
    ds.forEach(expectOnlyOwn);
    // 9판 대회도 진행 중이라 이름 검사 목록에는 든다 · 마감 · 숨김 · 시험은 들지 않는다.
    const foreign = (ds[0].draftSeed as { foreign: { titles: string[] } }).foreign.titles;
    expect(foreign).toContain("아홉 판 무대");
    for (const no of ["마감된 무대", "숨긴 무대", "시험 무대"]) expect(foreign).not.toContain(no);
  });

  it("대회 6개 → 2건 · 같은 날 다시 0건 · 다음 주엔 지난주에 없던 2건 · 셋째 주엔 나머지 2건", async () => {
    await seed(6);
    expect((await runWeeklyDrafts(deps("2027-01-01"))).written.sort()).toEqual(["t0", "t1"]);
    expect((await runWeeklyDrafts(deps("2027-01-01"))).written).toEqual([]);
    expect(await drafts()).toHaveLength(2);
    expect((await runWeeklyDrafts(deps("2027-01-08"))).written.sort()).toEqual(["t2", "t3"]);
    expect((await runWeeklyDrafts(deps("2027-01-15"))).written.sort()).toEqual(["t4", "t5"]);
    (await drafts()).forEach(expectOnlyOwn);
  });

  it("한도에 걸린 건은 대회 이름으로 대기 줄 → 다음 날 꺼낸 초안도 그 대회 하나의 재료 · 줄이 빈다", async () => {
    await seed(3);
    await db.doc("config/newsAuto").set({ max: 2 });
    const store = (day: string) => makeAutoStore(db, { day: () => day, now: () => noon(day) });
    const fri = store("2027-01-01");
    const r = await runWeeklyDrafts(deps("2027-01-01", fri.gate));
    expect(r).toMatchObject({ written: ["t2", "t1"], deferred: ["t0"] });
    expect(await fri.listQueue()).toEqual([{ id: "weekly_t0", kind: "weekly", tournamentId: "t0", fans: 20, queuedAt: noon("2027-01-01") }]);

    const sat = store("2027-01-02");
    const never = async () => "gone";
    const runners: QueueRunners = { open: never, result: never, press: never, interim: never, planning: never, weekly: (tid, at) => runQueuedWeekly(tid, at, deps("2027-01-02", sat.slotOnlyGate)) };
    const d = await drainAutoQueue({ listQueue: sat.listQueue, remove: sat.remove, run: (item) => runQueued(item, runners), logInfo: () => {}, logError: () => {} });
    expect(d).toEqual({ written: ["weekly_t0"], gone: [], left: 0 });
    const t0 = (await drafts()).filter((x) => x.tournamentId === "t0");
    expect(t0).toHaveLength(1);
    expectOnlyOwn(t0[0]);
    expect(await sat.listQueue()).toEqual([]);
  });

  it("대상이 없으면 초안 0", async () => {
    await seed(0);
    expect((await runWeeklyDrafts(deps("2027-01-01"))).outcome).toBe("none");
    expect(await drafts()).toHaveLength(0);
  });
});

describe("편집 방침 저장", () => {
  const by = (todayKst: string) => ({ uid: "op", todayKst, now: FieldValue.serverTimestamp() });
  it("글을 고친 줄만 오늘 · 종류만 바꾼 줄은 그대로 · 문서에도 그렇게 남는다", async () => {
    const a = { text: "가 규칙", reason: "가 이유" };
    const b = { text: "나 규칙", reason: "나 이유" };
    await savePolicyLines(db, { lines: [a, b] }, by("2026-12-12"));
    const r = await savePolicyLines(db, { lines: [{ ...a, kinds: ["weekly"], addedAt: "2026-12-12" }, { ...b, text: "나 규칙을 고침", addedAt: "2026-12-12" }] }, by("2026-12-28"));
    expect(r.ok && r.lines.map((l) => l.addedAt)).toEqual(["2026-12-12", "2026-12-28"]);
    const doc = (await db.doc("config/newsPolicy").get()).data()!;
    expect(doc.lines).toEqual(r.ok && r.lines);
    expect(doc.updatedBy).toBe("op");
  });
  it("틀린 저장은 거절 · 문서 그대로", async () => {
    await savePolicyLines(db, { lines: [{ text: "가", reason: "나" }] }, by("2026-12-12"));
    expect(await savePolicyLines(db, { lines: [{ text: "가" }] }, by("2026-12-28"))).toEqual({ ok: false, code: "reason-required" });
    expect((await db.doc("config/newsPolicy").get()).get("lines")).toHaveLength(1);
  });
});
