/**
 * ENTRY-NAME-2 (원장 D-170) — 공식 이름 찾기의 저장 손 · 규칙 · 본체를 진짜 Firestore(에뮬레이터)에 대고 돌린다.
 *
 * 지키는 것:
 *   · 월 사용량: 한도(설정 · 기본 15달러 = 3,000번)까지만 자리를 잡는다 · 동시에 불러도 넘지 않는다 · 달이 바뀌면 새 문서
 *   · 한도 알림은 그 달에 한 번
 *   · 사전 짝 저장 → 본체가 사전에서 찾고 검색하지 않는다
 *   · 규칙: 사전 · 사용량 · 설정은 브라우저(관리자 클레임이어도)가 읽지도 쓰지도 못한다
 *
 * Emulator-backed: run via `npm run test:rules` (wraps firebase emulators:exec).
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc as clientDoc, getDoc, setDoc } from "firebase/firestore";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import {
  alertNameSearchBudget,
  loadNameDictionary,
  readNameLookupConfig,
  reserveNameSearches,
  upsertDictionaryRow,
} from "../../functions/src/core/officialNames/nameLookupStore";
import { lookupOfficialNamesCore } from "../../functions/src/core/officialNames/lookupCore";

const PROJECT_ID = "wc48-rules-name-lookup";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
const EMU_PORT = Number(process.env.FIRESTORE_EMULATOR_HOST.split(":")[1] ?? 8080);

const OPS = { increment: (n: number) => FieldValue.increment(n), serverTimestamp: () => FieldValue.serverTimestamp() };
const DEC = Date.parse("2026-12-21T05:00:00Z");
const JAN = Date.parse("2027-01-01T00:30:00Z"); // KST 1/1 09:30

let testEnv: RulesTestEnvironment;
let adminApp: App;
let db: Firestore;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: EMU_PORT },
  });
  adminApp = initializeApp({ projectId: PROJECT_ID }, "name-lookup-store");
  db = getFirestore(adminApp);
});
afterAll(async () => {
  await testEnv?.cleanup();
  if (adminApp) await deleteApp(adminApp);
});
beforeEach(async () => testEnv.clearFirestore());

describe("월 사용량 · 한도", () => {
  it("설정이 없으면 기본 15달러 · 설정이 있으면 그 값", async () => {
    expect(await readNameLookupConfig(db)).toEqual({ monthlyBudgetUsd: 15, usdPer1000: 5 });
    await db.doc("config/name_lookup").set({ monthlyBudgetUsd: 1 });
    expect(await readNameLookupConfig(db)).toEqual({ monthlyBudgetUsd: 1, usdPer1000: 5 });
  });

  it("한도(1달러 = 200번)까지만 잡고, 닿으면 reached · 달이 바뀌면 새로", async () => {
    const cfg = { monthlyBudgetUsd: 1, usdPer1000: 5 };
    expect(await reserveNameSearches(db, DEC, 150, cfg, OPS)).toEqual({ allowed: 150, reached: false });
    expect(await reserveNameSearches(db, DEC, 80, cfg, OPS)).toEqual({ allowed: 50, reached: true });
    expect(await reserveNameSearches(db, DEC, 1, cfg, OPS)).toEqual({ allowed: 0, reached: true });
    const dec = (await db.doc("name_search_usage/2026-12").get()).data()!;
    expect(dec.queries).toBe(200);
    expect(dec.usd).toBeCloseTo(1, 6);
    expect(await reserveNameSearches(db, JAN, 48, cfg, OPS)).toEqual({ allowed: 48, reached: false });
  });

  it("동시에 불러도 한도를 넘지 않는다", async () => {
    const cfg = { monthlyBudgetUsd: 0.5, usdPer1000: 5 }; // 100번
    const got = await Promise.all(Array.from({ length: 5 }, () => reserveNameSearches(db, DEC, 48, cfg, OPS)));
    expect(got.reduce((n, g) => n + g.allowed, 0)).toBe(100);
    expect((await db.doc("name_search_usage/2026-12").get()).data()!.queries).toBe(100);
  });

  it("한도 알림은 그 달에 한 번 — 승인 문구 7번", async () => {
    const cfg = { monthlyBudgetUsd: 15, usdPer1000: 5 };
    expect(await alertNameSearchBudget(db, DEC, cfg, OPS)).toBe(true);
    expect(await alertNameSearchBudget(db, DEC, cfg, OPS)).toBe(false);
    const a = (await db.doc("admin_alerts/name_search_budget_2026-12").get()).data()!;
    expect(a.type).toBe("name_search_budget");
    expect(a.detail).toBe("이번 달 이름 검색비 한도(15달러)에 닿아 이름 찾기를 멈췄습니다. 다음 달 1일에 다시 켜집니다.");
  });
});

describe("사전 → 본체", () => {
  it("저장한 짝을 본체가 찾고 웹 검색은 부르지 않는다 · AI 가 틀린 한글 이름은 공식 이름으로", async () => {
    await upsertDictionaryRow(db, { ko: "이서", en: "Leeseo", affiliation: "IVE" }, "confirmed", OPS);
    const webSearch = vi.fn();
    const out = await lookupOfficialNamesCore(
      { entries: [{ name: "장리인", affiliation: "IVE", imageSearchKeyword: "IVE Leeseo stage performance", nameSource: "ai" }], entryUnit: "individual" },
      {
        loadDictionary: () => loadNameDictionary(db),
        webSearch,
        createMessage: vi.fn(),
        reserveSearches: (want) => reserveNameSearches(db, DEC, want, { monthlyBudgetUsd: 15, usdPer1000: 5 }, OPS),
        alertBudget: async () => undefined,
      },
    );
    expect(webSearch).not.toHaveBeenCalled();
    expect(out.results[0]).toEqual({ ko: "이서", en: "Leeseo", status: "found", source: "dictionary", renamed: true, aiName: "장리인" });
    expect((await db.doc("name_search_usage/2026-12").get()).exists).toBe(false); // 검색 0번 = 돈 0
  });
});

describe("규칙 — 브라우저는 못 읽고 못 쓴다", () => {
  it("관리자 클레임이어도 사전 · 사용량 · 설정을 읽지도 쓰지도 못한다", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(clientDoc(ctx.firestore(), "official_names/x"), { ko: "이서", en: "Leeseo" });
      await setDoc(clientDoc(ctx.firestore(), "name_search_usage/2026-12"), { queries: 1 });
      await setDoc(clientDoc(ctx.firestore(), "config/name_lookup"), { monthlyBudgetUsd: 15 });
    });
    const admin = testEnv.authenticatedContext("op", { admin: true }).firestore();
    for (const path of ["official_names/x", "name_search_usage/2026-12", "config/name_lookup"]) {
      await assertFails(getDoc(clientDoc(admin, path)));
      await assertFails(setDoc(clientDoc(admin, path), { a: 1 }));
    }
  });
});
