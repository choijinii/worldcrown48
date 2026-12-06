/**
 * CARD-NO-1 — 크라운 카드 일련번호 저장부(cardSerialStore) 에뮬레이터 통합.
 *
 *   · 카드 쓰기와 그해 카운터 +1 이 한 트랜잭션 — 동시 20장 겹침 0 · 빠짐 0
 *   · 같은 카드에 두 번 신호가 와도 번호 하나
 *   · 익명 계정 카드는 번호 없음 · 구글 uid 로 옮겨진 카드는 그 순간 번호
 *   · 연도 = 한국 시각 · 새해는 1번부터
 *   · 100번째(1,000번째) 완주 판의 카드가 T(C) — 번호 앞에 완주를 먼저 센다(대표 2026-12-04)
 *   · 지난 카드 채우기: 계획 숫자 = 실행 숫자 · 다시 돌리면 0 · 새 카드와 동시에 돌아도 겹침 0
 *
 * Emulator-backed: run via `npm run test:rules`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import { assignSerialToExisting, writeCardWithSerial } from "../../functions/src/core/cardSerialStore";
import { buildSerialFields } from "../../functions/src/core/cardSerial";
import { countRunInTx } from "../../functions/src/core/runCountStore";
// @ts-expect-error — 스크립트 옆 순수 모듈(.mjs · 타입 없음)
import { planSerialBackfill, summarizeSerialPlan, summarizeAssigned } from "../../functions/scripts/backfill-card-serials.lib.mjs";

const PROJECT_ID = "wc48-rules-card-serial";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";

let adminApp: App;
let db: Firestore;

beforeAll(() => {
  adminApp = initializeApp({ projectId: PROJECT_ID }, "card-serial-store");
  db = getFirestore(adminApp);
});
afterAll(async () => deleteApp(adminApp));
beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: "DELETE" });
});

const NOW = new Date("2026-12-10T03:00:00Z");
const rec = (uid: string, t = "t1") => ({ id: `${uid}_${t}`, voterUid: uid, tournamentId: t, championContestantId: "c1", tournamentTitle: "x", imageUrl: "u", format: "link" });
const cardRef = (uid: string, t = "t1") => db.doc(`crown_cards/${uid}_${t}`);
const write = (uid: string, t = "t1", numbered = true, now = NOW) => writeCardWithSerial(db, cardRef(uid, t), rec(uid, t), { uid, numbered, now }, FieldValue);
const card = async (uid: string, t = "t1") => (await cardRef(uid, t).get()).data();
const last = async (year = 2026) => (await db.doc(`card_serials/${year}`).get()).data()?.last;

describe("새 카드", () => {
  it("배지 없는 계정 → No. 26-0000001 · 다음 카드 0000002", async () => {
    expect(await write("u1")).toMatchObject({ serialLabel: "No. 26-0000001" });
    await write("u2");
    expect(await card("u1")).toMatchObject({ voterUid: "u1", serialYear: 26, serialNo: 1, serialGrade: "", serialLabel: "No. 26-0000001" });
    expect((await card("u1"))?.createdAt).toBeTruthy();
    expect((await card("u1"))?.serialAt).toBeTruthy();
    expect(await card("u2")).toMatchObject({ serialNo: 2, serialLabel: "No. 26-0000002" });
    expect(await last()).toBe(2);
  });

  it("네이비 계정 → No. 26N-…", async () => {
    await db.doc("users/u1").set({ uid: "u1", badges: { navy: { grantedAt: new Date("2026-12-03T00:00:00Z"), cohort: 1 } } });
    await write("u0");
    await write("u1");
    expect(await card("u1")).toMatchObject({ serialGrade: "N", serialLabel: "No. 26N-0000002" });
  });

  it("동시 20장 → 1~20 겹침 0 빠짐 0", async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => write(`u${i}`)));
    const nos = (await db.collection("crown_cards").get()).docs.map((d) => d.data().serialNo as number).sort((a, b) => a - b);
    expect(nos).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(await last()).toBe(20);
  }, 120_000); // 카운터 하나를 20개 트랜잭션이 다투면 에뮬레이터가 차례로 다시 돌린다 — CI 에서는 15초를 넘긴다

  it("같은 카드에 두 번 → 번호 하나", async () => {
    const [a, b] = await Promise.all([write("u1"), write("u1")]);
    expect([a, b].filter((x) => x === "exists")).toHaveLength(1);
    expect(await write("u1")).toBe("exists");
    expect((await card("u1"))?.serialNo).toBe(1);
    expect(await last()).toBe(1);
  });

  it("익명 계정 카드 → 번호 필드 없음 · 카운터 그대로", async () => {
    expect(await write("anon1", "t1", false)).toBe("plain");
    const c = await card("anon1");
    expect(c?.voterUid).toBe("anon1");
    expect(c?.createdAt).toBeTruthy();
    for (const k of ["serialYear", "serialNo", "serialGrade", "serialLabel", "serialAt"]) expect(c).not.toHaveProperty(k);
    expect((await db.collection("card_serials").get()).size).toBe(0);
  });

  it("옮겨진 카드: 익명 카드 뒤 구글 uid 카드가 그 순간 번호를 받는다", async () => {
    await write("anon1", "t1", false);
    await db.doc("users/g1").set({ uid: "g1", badges: { navy: { grantedAt: new Date("2026-12-03T00:00:00Z") } } });
    await write("g1", "t1", true);
    expect(await card("g1")).toMatchObject({ serialNo: 1, serialLabel: "No. 26N-0000001" });
    expect(await card("anon1")).not.toHaveProperty("serialNo");
  });

  it("연말 경계: 12/31 23:59:59 KST 는 그해 · 1/1 00:00 KST 는 새해 0000001", async () => {
    await write("u1", "t1", true, new Date("2026-12-31T14:59:59Z"));
    await write("u2", "t1", true, new Date("2026-12-31T14:59:59Z"));
    await write("u3", "t1", true, new Date("2026-12-31T15:00:00Z"));
    expect((await card("u2"))?.serialLabel).toBe("No. 26-0000002");
    expect((await card("u3"))?.serialLabel).toBe("No. 27-0000001");
    expect(await last(2026)).toBe(2);
    expect(await last(2027)).toBe(1);
  });

  it("카드를 지워도 다음 번호는 이어진다(빈 자리를 다시 쓰지 않는다)", async () => {
    await write("u1");
    await write("u2");
    await cardRef("u2").delete();
    await write("u3");
    expect((await card("u3"))?.serialNo).toBe(3);
  });

  it("카드를 쓰지 못하면 카운터도 그대로", async () => {
    const bad = { ...rec("u1"), imageUrl: undefined } as unknown as Record<string, unknown>;
    await expect(writeCardWithSerial(db, cardRef("u1"), bad, { uid: "u1", numbered: true, now: NOW }, FieldValue)).rejects.toThrow();
    expect((await cardRef("u1").get()).exists).toBe(false);
    expect(await last()).toBeUndefined();
  });
});

describe("100번째 완주 카드 = 첫 T 카드", () => {
  it("완주 99 → 이 판을 먼저 세고 번호를 매기면 T", async () => {
    await db.doc("users/u1").set({ uid: "u1", completedRuns: 99 });
    await countRunInTx(db, "u1", "u1_t1", "t1", FieldValue);
    await write("u1");
    expect(await card("u1")).toMatchObject({ serialGrade: "T", serialLabel: "No. 26T-0000001" });
  });
  it("완주 98 → 99번째 판 카드는 글자 없음", async () => {
    await db.doc("users/u1").set({ uid: "u1", completedRuns: 98 });
    await countRunInTx(db, "u1", "u1_t1", "t1", FieldValue);
    await write("u1");
    expect((await card("u1"))?.serialGrade).toBe("");
  });
  it("1,000번째 판 카드는 C", async () => {
    await db.doc("users/u1").set({ uid: "u1", completedRuns: 999, badges: { turquoise: { earnedAt: new Date("2026-12-01T00:00:00Z") } } });
    await countRunInTx(db, "u1", "u1_t1", "t1", FieldValue);
    await write("u1");
    expect((await card("u1"))?.serialGrade).toBe("C");
  });
});

describe("지난 카드에 매기기", () => {
  const old = (uid: string, t: string, at: string) => cardRef(uid, t).set({ ...rec(uid, t), createdAt: new Date(at) });
  const assign = (uid: string, t: string, at: string) => assignSerialToExisting(db, cardRef(uid, t), { uid, at: new Date(at) }, FieldValue);

  it("번호 없는 카드에 매긴다 · 다른 필드는 그대로 · 두 번 부르면 null", async () => {
    await old("u1", "t1", "2026-11-20T00:00:00Z");
    expect(await assign("u1", "t1", "2026-11-20T00:00:00Z")).toMatchObject({ serialLabel: "No. 26-0000001" });
    expect(await assign("u1", "t1", "2026-11-20T00:00:00Z")).toBeNull();
    const c = await card("u1");
    expect(c).toMatchObject({ tournamentTitle: "x", imageUrl: "u", serialNo: 1 });
    expect(c?.createdAt.toDate().toISOString()).toBe("2026-11-20T00:00:00.000Z");
    expect(await last()).toBe(1);
  });

  it("없는 카드는 null · 카운터 그대로", async () => {
    expect(await assign("u9", "t1", "2026-11-20T00:00:00Z")).toBeNull();
    expect(await last()).toBeUndefined();
  });

  it("글자는 카드를 만든 순간 기준 — 네이비를 받기 전 카드는 글자 없음", async () => {
    await db.doc("users/u1").set({ uid: "u1", badges: { navy: { grantedAt: new Date("2026-12-03T00:00:00Z") } } });
    await old("u1", "t1", "2026-11-20T00:00:00Z");
    await old("u1", "t2", "2026-12-04T00:00:00Z");
    expect((await assign("u1", "t1", "2026-11-20T00:00:00Z"))?.serialLabel).toBe("No. 26-0000001");
    expect((await assign("u1", "t2", "2026-12-04T00:00:00Z"))?.serialLabel).toBe("No. 26N-0000002");
  });
});

describe("채우기 계획과 실행", () => {
  async function seed() {
    await db.doc("users/g2").set({ uid: "g2", badges: { navy: { grantedAt: new Date("2026-12-03T00:00:00Z") } } });
    const rows: [string, string, string | null][] = [
      ["g1", "t3", "2026-12-04T00:00:00Z"],
      ["g1", "t1", "2026-11-20T00:00:00Z"],
      ["g2", "t1", "2026-11-21T00:00:00Z"],
      ["g2", "t2", "2026-12-05T00:00:00Z"],
      ["anon1", "t1", "2026-11-22T00:00:00Z"],
      ["gone", "t1", "2026-11-23T00:00:00Z"],
      ["g1", "t9", null],
    ];
    for (const [uid, t, at] of rows) await cardRef(uid, t).set({ ...rec(uid, t), ...(at ? { createdAt: new Date(at) } : {}) });
  }
  async function plan() {
    const snap = await db.collection("crown_cards").get();
    const cards = snap.docs.map((d) => ({
      id: d.id,
      voterUid: d.get("voterUid"),
      createdAtMs: d.get("createdAt")?.toMillis?.() ?? null,
      hasSerial: typeof d.get("serialNo") === "number",
    }));
    const p = planSerialBackfill(cards, new Set(["g1", "g2"]), new Set(["anon1"]));
    const badges = new Map<string, unknown>();
    for (const uid of ["g1", "g2"]) badges.set(uid, (await db.doc(`users/${uid}`).get()).data()?.badges);
    const lastByYear = new Map<number, number>();
    for (const d of (await db.collection("card_serials").get()).docs) lastByYear.set(Number(d.id), Number(d.get("last")));
    return { p, summary: summarizeSerialPlan(p.todo, badges, lastByYear, buildSerialFields) };
  }
  async function apply(todo: { id: string; voterUid: string; createdAtMs: number }[]) {
    const out = [];
    for (const c of todo) {
      const r = await assignSerialToExisting(db, db.doc(`crown_cards/${c.id}`), { uid: c.voterUid, at: new Date(c.createdAtMs) }, FieldValue);
      if (r) out.push(r);
    }
    return out;
  }

  it("계획 숫자 = 실행 숫자 · 만든 순서대로 · 다시 계획하면 0", async () => {
    await seed();
    const { p, summary } = await plan();
    expect(p.skipped).toEqual({ anonymous: 1, missing: 1, noDate: 1, already: 0 });
    expect(p.todo.map((c: { id: string }) => c.id)).toEqual(["g1_t1", "g2_t1", "g1_t3", "g2_t2"]);
    expect(summary).toEqual([
      { year: 2026, count: 4, first: "No. 26-0000001", last: "No. 26N-0000004", grades: { "": 3, T: 0, C: 0, A: 0, N: 1 } },
    ]);
    const done = await apply(p.todo);
    expect(summarizeAssigned(done)).toEqual(summary);
    expect((await card("g1", "t1"))?.serialLabel).toBe("No. 26-0000001");
    expect((await card("g2", "t2"))?.serialLabel).toBe("No. 26N-0000004");
    expect(await card("anon1")).not.toHaveProperty("serialNo");

    const again = await plan();
    expect(again.p.todo).toHaveLength(0);
    expect(again.summary).toEqual([]);
    expect(again.p.skipped.already).toBe(4);
  });

  it("이미 번호가 나간 뒤 채우면 그 다음 번호부터", async () => {
    await write("live1");
    await write("live2");
    await seed();
    const { p, summary } = await plan();
    expect(summary[0]).toMatchObject({ count: 4, first: "No. 26-0000003", last: "No. 26N-0000006" });
    expect(summarizeAssigned(await apply(p.todo))).toEqual(summary);
  });

  it("채우기와 새 카드가 동시에 → 겹침 0 빠짐 0", async () => {
    await seed();
    const { p } = await plan();
    await Promise.all([apply(p.todo), ...Array.from({ length: 10 }, (_, i) => write(`n${i}`))]);
    const nos = (await db.collection("crown_cards").get()).docs
      .map((d) => d.data().serialNo as number | undefined)
      .filter((n): n is number => typeof n === "number")
      .sort((a, b) => a - b);
    expect(nos).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(await last()).toBe(14);
  }, 120_000);
});
