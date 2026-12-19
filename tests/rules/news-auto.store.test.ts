/**
 * NEWS-4 PR 4a(원장 D-137) — 하루 자동 초안 한도 저장부(newsAutoStore) 에뮬레이터 통합 + 규칙.
 *
 *   · 자동 초안 11건이 문을 두드리면 10건만 자리를 잡고 1건은 대기 줄에 선다(동시에 와도 한도를 넘지 않는다)
 *   · 같은 일은 대기 줄에 한 번만 · 처음 줄 선 시각을 지킨다
 *   · 다음 날은 새 자리 — 대기 줄 꺼내기가 가치 순서대로 먼저 만든다
 *   · 한도 값(config/newsAuto)을 바꾸면 그 값대로
 *   · 새 자리 셋(config/newsAuto · news_auto_usage · news_auto_queue)은 관리자 브라우저도 읽지도 쓰지도 못한다
 *   · 서버만 쓰는 새 칸 셋(draftSeed · templateApplyCount · rewriteReply)은 관리자 브라우저가 바꾸지 못한다
 *
 * Emulator-backed: run via `npm run test:rules`.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { makeAutoStore } from "../../functions/src/core/newsAutoStore";
import { drainAutoQueue } from "../../functions/src/core/newsAutoDrain";

const PROJECT_ID = "wc48-rules-news-auto";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";

let adminApp: App;
let db: Firestore;
let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  adminApp = initializeApp({ projectId: PROJECT_ID }, "news-auto-store");
  db = getFirestore(adminApp);
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(async () => {
  await deleteApp(adminApp);
  await testEnv?.cleanup();
});
// 이 시험이 쓰는 자리만 비운다 — 에뮬레이터의 "자료 통째 비우기"는 함께 도는 다른 시험 파일의 열린 트랜잭션을 끊는다
// (card-serial 저장부 시험이 "Transaction is invalid or closed" 로 깨졌다 · 2026-12-11).
beforeEach(async () => {
  for (const c of ["news_auto_usage", "news_auto_queue", "news"]) await db.recursiveDelete(db.collection(c));
  await db.doc("config/newsAuto").delete();
});

const store = (day: string) => makeAutoStore(db, { day: () => day, now: () => Date.parse(`${day}T03:00:00Z`) });

describe("하루 자동 초안 10건 · 넘치면 대기 줄", () => {
  it("11건이 한꺼번에 문을 두드려도 10건만 자리를 잡고 1건은 대기 줄에 선다", async () => {
    const s = store("2026-12-11");
    const passed = await Promise.all(Array.from({ length: 11 }, (_, i) => s.gate({ kind: "open", tournamentId: `t${i}`, fans: 0 })));
    expect(passed.filter(Boolean)).toHaveLength(10);
    const status = await s.status();
    expect(status).toEqual({ max: 10, day: "2026-12-11", count: 10, waiting: 1 });
    const queue = await s.listQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].kind).toBe("open");
    // 시간 한도 60초 — 11건이 같은 문서를 두고 다투면 에뮬레이터는 잠금을 기다렸다가 다시 돌린다. 로컬 3.6 ~ 7.2초,
    // 자동 검사 기계에서는 기본 15초를 넘겨 시간 초과로 두 번 떨어졌다(2026-12-12 · 단언 실패는 아님 — 한도 10건은 지켜짐).
  }, 60_000);

  it("같은 일은 대기 줄에 한 번만 · 처음 줄 선 시각을 지킨다", async () => {
    await db.doc("config/newsAuto").set({ max: 1 });
    const first = makeAutoStore(db, { day: () => "2026-12-11", now: () => 1000 });
    const later = makeAutoStore(db, { day: () => "2026-12-11", now: () => 9999 });
    expect(await first.gate({ kind: "weekly" })).toBe(true);
    expect(await first.gate({ kind: "result", tournamentId: "t1", fans: 30 })).toBe(false);
    expect(await later.gate({ kind: "result", tournamentId: "t1", fans: 30 })).toBe(false);
    const queue = await first.listQueue();
    expect(queue).toEqual([{ id: "result_t1", kind: "result", tournamentId: "t1", fans: 30, queuedAt: 1000 }]);
  });

  it("다음 날 — 대기 줄 꺼내기가 가치 순서대로 새 자리에 먼저 만들고, 자리가 차면 나머지는 줄에 남는다", async () => {
    await db.doc("config/newsAuto").set({ max: 2 });
    const d1 = store("2026-12-11");
    await d1.gate({ kind: "open", tournamentId: "a" });
    await d1.gate({ kind: "open", tournamentId: "b" });
    // 넘친 셋 — 줄 선 순서는 사설 → 장기 1위 → 결과
    await d1.gate({ kind: "editorial", planningId: "p1" });
    await d1.gate({ kind: "streak", tournamentId: "s1", fans: 50 });
    await d1.gate({ kind: "result", tournamentId: "r1", fans: 10 });
    expect((await d1.status()).waiting).toBe(3);

    const d2 = store("2026-12-12");
    const made: string[] = [];
    const r = await drainAutoQueue({
      listQueue: d2.listQueue,
      remove: d2.remove,
      run: async (item) => {
        if (!(await d2.takeSlot())) return "deferred";
        made.push(item.id);
        return "written";
      },
      logInfo: () => {},
      logError: () => {},
    });
    expect(made).toEqual(["result_r1", "streak_s1"]);
    expect(r).toEqual({ written: ["result_r1", "streak_s1"], gone: [], left: 1 });
    expect((await d2.listQueue()).map((q) => q.id)).toEqual(["editorial_p1"]);
    expect(await d2.status()).toEqual({ max: 2, day: "2026-12-12", count: 2, waiting: 1 });
  });
});

describe("규칙 — 새 자리 셋은 브라우저가 읽지도 쓰지도 못한다", () => {
  it.each(["config/newsAuto", "news_auto_usage/2026-12-11", "news_auto_queue/result_t1"])("%s", async (path) => {
    const admin = testEnv.authenticatedContext("op-uid", { admin: true }).firestore();
    await assertFails(getDoc(doc(admin, path)));
    await assertFails(setDoc(doc(admin, path), { max: 99, count: 0, kind: "result" }));
  });
});

describe("규칙 — 서버만 쓰는 새 칸 셋", () => {
  const draft = {
    slug: "20261211-drf001",
    status: "draft",
    template: "result",
    origin: "event_deadline",
    title: { ko: "제목", en: "", es: "" },
    templateApplyCount: 3,
    draftSeed: { kind: "result", data: "근거" },
    rewriteReply: "고쳤습니다",
    sourceNames: [{ ko: "리센느", en: "RESCENE" }],
  };
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "news/20261211-drf001"), draft);
    });
  });
  it.each([
    ["templateApplyCount", 0],
    ["draftSeed", { kind: "result", data: "바꾼 재료" }],
    ["rewriteReply", "바꾼 답"],
    ["sourceNames", [{ ko: "리센느", en: "Lisenne" }]],
  ])("관리자 브라우저가 %s 를 바꾸지 못한다", async (key, value) => {
    const admin = testEnv.authenticatedContext("op-uid", { admin: true }).firestore();
    await assertFails(updateDoc(doc(admin, "news/20261211-drf001"), { [key]: value }));
  });
  it("관리자 브라우저가 새 기사를 만들 때 그 칸을 넣지 못한다", async () => {
    const admin = testEnv.authenticatedContext("op-uid", { admin: true }).firestore();
    await assertFails(setDoc(doc(admin, "news/20261211-new001"), { ...draft, slug: "20261211-new001" }));
  });
  it("글(제목)은 지금처럼 고칠 수 있다", async () => {
    const admin = testEnv.authenticatedContext("op-uid", { admin: true }).firestore();
    await assertSucceeds(updateDoc(doc(admin, "news/20261211-drf001"), { title: { ko: "고친 제목", en: "", es: "" } }));
  });
});
