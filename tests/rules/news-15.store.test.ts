/**
 * NEWS-15(대표 2027-01-01) — 한국어판 한글 이름 · 크라운 카드 언급 잠금: 에뮬레이터 통합 + 규칙.
 *
 *   ① 로마자 이름 엔트리 대회 → 마감 초안 → 한국어 글 · 그림은 한글 이름 · 번역 이름표는 영어 이름 · 크라운 카드 0
 *      · 찾은 이름은 news_ko_names 에 남고 다음엔 사전 · 검색을 부르지 않는다 · 엔트리 · 차트의 이름은 그대로
 *   ② 세기 → config/newsCrownLock · 조건 하나만이면 잠김 · 둘 다 넘으면 풀림 · 그 뒤 줄어도 잠기지 않는다
 *   ③ 새 자리 둘은 관리자 브라우저도 읽지도 쓰지도 못한다
 *
 * Emulator-backed: run via `npm run test:rules`.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { runResultDraft } from "../../functions/src/core/newsDraftRunners";
import { resolveKoNames, type KoEntry } from "../../functions/src/core/officialNames/koNameCore";
import { KO_NAMES_COLLECTION, loadSavedKoNames, saveKoNames, tournamentNamePairs, withEntryDetails } from "../../functions/src/core/officialNames/koNameStore";
import { loadNameDictionary } from "../../functions/src/core/officialNames/nameLookupStore";
import { CROWN_LOCK_DOC, withCrownBan, type AuthUserLike } from "../../functions/src/core/newsCrownLock";
import { readCrownLock, refreshCrownLock, type ListUsers } from "../../functions/src/core/newsCrownLockStore";
import { translateArticleCore } from "../../functions/src/core/translateArticleCore";

const PROJECT_ID = "wc48-rules-news-15";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
const NOW = Date.parse("2027-01-02T09:15:00+09:00");

let adminApp: App;
let db: Firestore;
let testEnv: RulesTestEnvironment;
beforeAll(async () => {
  adminApp = initializeApp({ projectId: PROJECT_ID }, "news-15-store");
  db = getFirestore(adminApp);
  testEnv = await initializeTestEnvironment({ projectId: PROJECT_ID, firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
});
afterAll(async () => {
  await deleteApp(adminApp);
  await testEnv?.cleanup();
});
beforeEach(async () => {
  for (const c of ["news", "tournaments", "contestants", "ranking_cache", "official_names", KO_NAMES_COLLECTION]) await db.recursiveDelete(db.collection(c));
  await db.doc(CROWN_LOCK_DOC).delete();
});

const TID = "n15";
async function seedRoman(): Promise<void> {
  await db.doc(`tournaments/${TID}`).set({ title: "K-POP 남자 아티스트", hostUid: "host", status: "active", category: "KPOP", tournamentDeadline: NOW - 1000 });
  for (const [id, name] of [["a", "V"], ["b", "Jinyoung"], ["c", "RM"]]) await db.doc(`contestants/${id}`).set({ tournamentId: TID, name, affiliation: "", nameI18n: { ko: "", en: name, es: name } });
  await db.doc(`ranking_cache/${TID}`).set({
    runsTotal: 40,
    rankings: [["a", "V", 399], ["b", "Jinyoung", 380], ["c", "RM", 370]].map(([contestantId, name, crownScore], i) => ({ rank: i + 1, contestantId, name, crownScore, placementRate: 0.2, winRate: 0.1, shareRate: 0.6 })),
  });
  await db.collection("official_names").add({ ko: "뷔 (V)", en: "V", affiliation: "" });
}
const prompts: string[] = [];
function runnerDeps(locked: boolean) {
  const loadDictionary = vi.fn(() => loadNameDictionary(db));
  // 웹 검색 · AI 고르기는 가짜 — 진영만 한 글에 두 이름이 나란히 나온다.
  const webSearch = vi.fn(async (q: string) => ({ kind: "ok" as const, snippets: q.includes("Jinyoung") ? [{ title: "진영(Jinyoung) 프로필", description: "가수" }] : [{ title: "RM 소식", description: "" }] }));
  const createMessage = async (p: string) => {
    if (p.includes("[1층")) {
      prompts.push(p);
      return JSON.stringify({ title: "V, 마지막에 웃다", subhead: "Jinyoung(380)과 RM", body: [{ type: "lead", text: "V가 399로 1위입니다. TV로도 보았습니다." }, { type: "infographic", chart: "ribbon", title: "상위", items: [{ label: "V", value: 399, highlight: true }, { label: "Jinyoung", value: 380 }] }, { type: "closer", text: "팬의 이야기는 이어집니다." }] });
    }
    const i = Number(p.match(/(\d+)[.)][^\n]*Jinyoung/)?.[1] ?? 1);
    return JSON.stringify({ items: [{ i, ko: "진영", en: "Jinyoung" }], names: [{ i, ko: "진영", en: "Jinyoung" }] });
  };
  const koNames = async (tid: string, entries: KoEntry[]) =>
    resolveKoNames(await withEntryDetails(db, entries), {
      loadSaved: (ids) => loadSavedKoNames(db, ids), save: (r) => saveKoNames(db, r, tid), loadDictionary, webSearch, createMessage,
      reserveSearches: async (n) => ({ allowed: n, reached: false }), alertBudget: async () => undefined, nowMs: () => NOW,
    });
  let n = 0;
  const deps = {
    createMessage, koNames, writeNewsDraft: async (d: { slug: string }) => void (await db.doc(`news/${d.slug}`).set(d)),
    newSlug: () => `20270102-aaaaa${n++}`, kstDay: () => "2027-01-02", stamp: () => "지금", nowMs: () => NOW,
    logError: (m: string, e?: unknown) => console.error(m, e), logInfo: () => undefined,
    loadPolicyLines: async () => withCrownBan([], locked), loadCrownLocked: async () => locked, existingDraftKeys: async () => [],
    loadTournament: async (t: string) => (await db.doc(`tournaments/${t}`).get()).data(), loadRankingCache: async (t: string) => (await db.doc(`ranking_cache/${t}`).get()).data(),
  };
  return { deps: deps as never, loadDictionary, webSearch };
}

describe("① 마감 초안 — 로마자 이름 대회", () => {
  it("한국어판은 한글 이름 · 번역 재료는 영어 이름 · 크라운 카드 0 · 찾은 이름은 다시 찾지 않는다", async () => {
    await seedRoman();
    prompts.length = 0;
    const one = runnerDeps(true);
    expect(await runResultDraft(TID, one.deps)).toBe("written");
    const d = (await db.doc("news/20270102-aaaaa0").get()).data()!;
    expect(d.title.ko).toBe("뷔, 마지막에 웃다");
    expect(d.subhead.ko).toBe("진영(380)과 RM");
    expect(d.body.ko[0].text).toBe("뷔가 399로 1위입니다. TV로도 보았습니다.");
    expect(d.body.ko[1].items.map((i: { label: string }) => i.label)).toEqual(["뷔", "진영"]);
    expect(d.draftSeed).toMatchObject({ names: [{ ko: "뷔", en: "V" }, { ko: "진영", en: "Jinyoung" }], koMissing: ["RM"] });
    expect(JSON.stringify(d)).not.toMatch(/크라운\s*카드|crown card/i);
    expect(prompts[0]).toContain("지금은 기사에 크라운 카드(Crown Card · Tarjeta Crown)를 쓰지 않는다");

    // [발행] 번역 — 이름표의 영어 이름이 지시문에 실린다
    const tr: string[] = [];
    await translateArticleCore({ title: d.title.ko, subhead: d.subhead.ko, body: d.body.ko, sourceLang: "ko", names: d.draftSeed.names } as never, { createMessage: async (p: string) => (tr.push(p), "{}"), logError: () => undefined } as never);
    expect(tr.length).toBeGreaterThan(0);
    for (const p of tr) expect(p).toMatch(/뷔.*V/);

    // 저장된 이름 — 다음 기사는 검색하지 않는다 · 엔트리와 차트의 이름은 그대로
    expect((await db.doc(`${KO_NAMES_COLLECTION}/b`).get()).data()).toEqual({ name: "Jinyoung", ko: "진영", at: NOW, tournamentId: TID });
    expect((await db.doc(`${KO_NAMES_COLLECTION}/c`).get()).data()).toMatchObject({ name: "RM", ko: "" });
    expect((await db.doc("contestants/a").get()).get("name")).toBe("V");
    expect((await db.doc(`ranking_cache/${TID}`).get()).data()!.rankings[0].name).toBe("V");
    const two = runnerDeps(true);
    await runResultDraft(TID, two.deps);
    expect(two.webSearch).not.toHaveBeenCalled();
  });
  it("풀리면 지시문에 금지 줄이 없다", async () => {
    await seedRoman();
    prompts.length = 0;
    await runResultDraft(TID, runnerDeps(false).deps);
    expect(prompts[0]).not.toContain("지금은 기사에 크라운 카드");
  });
  it("개막 이름표 — 그 대회를 만든 사람의 엔트리 중 한글 · 영어 이름이 둘 다 있는 것만", async () => {
    await seedRoman();
    await db.doc("contestants/d").set({ tournamentId: TID, hostUid: "host", name: "정국", nameI18n: { ko: "정국", en: "Jungkook", es: "Jungkook" } });
    await db.doc("contestants/x").set({ tournamentId: TID, hostUid: "other", name: "끼워 넣은 이름", nameI18n: { en: "Jungkook" } });
    expect(await tournamentNamePairs(db, TID)).toEqual([{ ko: "정국", en: "Jungkook" }]);
  });
});

describe("② 조건 세기", () => {
  const users = (n: number): AuthUserLike[] => [
    ...Array.from({ length: n }, () => ({ providerData: [{}], metadata: { lastSignInTime: new Date(NOW - 86_400_000).toUTCString() } })),
    { providerData: [], metadata: { lastSignInTime: new Date(NOW).toUTCString() } },
    { providerData: [{}], metadata: { lastSignInTime: new Date(NOW - 31 * 86_400_000).toUTCString() } },
  ];
  const list = (all: AuthUserLike[]): ListUsers => async (max, token) => {
    const from = Number(token ?? 0);
    return { users: all.slice(from, from + max), pageToken: from + max < all.length ? String(from + max) : undefined };
  };
  const seedT = async (n: number) => {
    const b = db.batch();
    for (let i = 0; i < n; i++) b.set(db.doc(`tournaments/p${i}`), { title: `대회 ${i}`, status: "active", tournamentDeadline: i % 2 ? NOW - 1 : NOW + 1 });
    b.set(db.doc("tournaments/h"), { title: "숨김", status: "hidden" });
    b.set(db.doc("tournaments/e"), { title: "시험", status: "active", e2e: true });
    await b.commit();
  };
  it("하나만 넘으면 잠김 · 둘 다 넘으면 풀림 · 줄어도 다시 잠그지 않는다", async () => {
    expect((await readCrownLock(db)).locked).toBe(true);
    await seedT(100);
    expect(await refreshCrownLock(db, list(users(1001)), NOW)).toEqual({ locked: true, fans: 1001, tournaments: 100, unlockedAt: null, countedAt: NOW });
    await db.doc("tournaments/p100").set({ title: "백한 번째", status: "active" });
    expect(await refreshCrownLock(db, list(users(1000)), NOW)).toMatchObject({ locked: true, fans: 1000, tournaments: 101 });
    expect(await refreshCrownLock(db, list(users(1001)), NOW)).toMatchObject({ locked: false, unlockedAt: NOW });
    expect((await db.doc(CROWN_LOCK_DOC).get()).data()).toMatchObject({ locked: false, fans: 1001, tournaments: 101, unlockedAt: NOW });
    const never = vi.fn();
    expect(await refreshCrownLock(db, never, NOW + 86_400_000)).toMatchObject({ locked: false, unlockedAt: NOW });
    expect(never).not.toHaveBeenCalled();
  });
  it("세다가 실패하면 적힌 상태를 바꾸지 않는다", async () => {
    await refreshCrownLock(db, list(users(3)), NOW);
    await expect(refreshCrownLock(db, async () => { throw new Error("x"); }, NOW + 1)).rejects.toThrow();
    expect(await readCrownLock(db)).toMatchObject({ locked: true, fans: 3, countedAt: NOW });
  });
});

describe("③ 규칙", () => {
  it("관리자 · 팬 · 손님 모두 읽기 · 쓰기 0", async () => {
    for (const ctx of [testEnv.authenticatedContext("op", { admin: true }), testEnv.authenticatedContext("fan"), testEnv.unauthenticatedContext()]) {
      for (const path of [CROWN_LOCK_DOC, `${KO_NAMES_COLLECTION}/a`]) {
        await assertFails(getDoc(doc(ctx.firestore(), path)));
        await assertFails(setDoc(doc(ctx.firestore(), path), { locked: false, unlockedAt: 1 }));
      }
    }
  });
  it("엔트리의 주인 · 대회 칸은 만든 뒤 바꾸지 못한다 — 남의 대회 이름표에 끼어드는 길 · 이름 고치기는 그대로", async () => {
    await db.doc("contestants/own").set({ tournamentId: "mine", hostUid: "fan", name: "가" });
    const me = doc(testEnv.authenticatedContext("fan").firestore(), "contestants/own");
    await assertFails(updateDoc(me, { hostUid: "host" }));
    await assertFails(updateDoc(me, { tournamentId: TID }));
    await assertSucceeds(updateDoc(me, { name: "나" }));
  });
});
