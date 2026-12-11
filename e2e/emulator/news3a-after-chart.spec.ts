/**
 * NEWS-3 PR 3a — 결정 P(결과 초안은 마감 때 · 중간 기사는 장기 1위 · 1위 독주일 때만) · 결정 O(숫자 칸 · VS 칸 없음)
 * (에뮬레이터 · 지시서 §11 통합).
 *
 *   ① 차트 발표 뒤 몸통(runAfterChart)을 에뮬레이터 Firestore 에 붙여 두 번 돌린다 —
 *      마감 지난 공개 대회 → 결과 초안 1건(event_deadline) · 숨김 · 시험 대회 → 0건 ·
 *      마감 전 14번 연속 1위 대회 → 장기 1위 1건 · 13번 대회 → 0건 · 새 초안 본문에 stats · matchups 없음 ·
 *      저장된 초안은 에뮬레이터의 onNewsCheck 트리거가 검사 기록(checkedText)을 붙인다
 *   ② 첫 완주(roundProgress 완주 신호) → 결과 초안 0건(onChampionForNews 없앰) · 크라운 카드 트리거는 그대로
 *
 * 일정 함수(scheduleNewsAfterChart)는 에뮬레이터에서 시각으로 부를 수 없어 같은 몸통을 직접 부른다(어댑터만 다름).
 * AI 는 이 파일 안의 가짜(createMessage) — 바깥 사이트 · 진짜 AI 를 부르지 않는다.
 */
import * as admin from "firebase-admin";
import { expect, test } from "@playwright/test";
import { runAfterChart } from "../../functions/src/core/newsDraftRunners";
import { INTERIM_DEFAULTS, type ArchiveGenLike } from "../../functions/src/core/newsAfterChartCore";
import { ADMIN_UID, db, resetEmulators, seedCategories, seedVideoTournament } from "./helpers";

const HOUR = 3_600_000;
const ts = (ms: number) => admin.firestore.Timestamp.fromMillis(ms);

/** 가짜 AI — 초안 단계는 숫자 칸 · VS 칸까지 보내고(빼지는지 보려고), 번역 단계는 블록 수를 원문에 맞춘다. */
async function fakeAi(prompt: string): Promise<string> {
  if (/번역/.test(prompt) && /\((en|es)\)/.test(prompt)) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({ title: `T-${l}`, subhead: `S-${l}`, body: [{ type: "lead", text: `l-${l}` }, { type: "closer", text: `c-${l}` }] });
  }
  return JSON.stringify({
    title: "마음이 모인 자리",
    subhead: "부제",
    blocks: [
      { type: "lead", text: "팬들의 마음이 한곳에 모였다." },
      { type: "stats", items: [{ n: "48", l: "CONTESTANTS" }] },
      { type: "matchups", pairs: [{ left: { group: "A", title: "a" }, right: { group: "B", title: "b" } }], note: "n" },
      { type: "closer", text: "다음 발표가 기다려진다." },
    ],
  });
}

const rows = (ids: string[]) =>
  ids.slice(0, 3).map((cid, i) => ({ rank: i + 1, contestantId: cid, name: `엔트리${i + 1}`, crownScore: 700 - i * 20, placementRate: 0.5, winRate: 0.3, shareRate: 0.6 }));

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

test("① 마감 결과 1건 · 장기 1위 1건 · 숨김 · 시험 · 13번 0건 · 두 번 돌려도 같음 · stats · matchups 없음", async () => {
  test.setTimeout(180_000);
  const now = Date.now();
  const base = { category: "KPOP", hostUid: ADMIN_UID, totalContestants: 48, status: "active" };
  const cases: { id: string; extra: Record<string, unknown>; deadline: number; gens?: number }[] = [
    { id: "n3-closed", extra: { title: "마감 대회" }, deadline: now - 3 * HOUR },
    { id: "n3-hidden", extra: { title: "숨김 마감 대회", status: "hidden" }, deadline: now - 3 * HOUR },
    { id: "n3-e2e", extra: { title: "시험 마감 대회", e2e: true }, deadline: now - 3 * HOUR },
    { id: "n3-streak", extra: { title: "장기 1위 대회" }, deadline: now + 10 * 24 * HOUR, gens: 14 },
    { id: "n3-short", extra: { title: "13번 대회" }, deadline: now + 10 * 24 * HOUR, gens: 13 },
  ];
  for (const c of cases) {
    const { contestantIds } = await seedVideoTournament(c.id);
    await db().collection("tournaments").doc(c.id).update({ ...base, ...c.extra, tournamentDeadline: ts(c.deadline) });
    await db().collection("ranking_cache").doc(c.id).set({ tournamentId: c.id, rankings: rows(contestantIds), runsTotal: 30, generationSequence: c.gens ?? 1, generatedAt: ts(now - 15 * 60_000) });
    for (let i = 0; i < (c.gens ?? 0); i++) {
      await db().collection("ranking_archive").doc(c.id).collection("gens").doc(String(i)).set({ tournamentId: c.id, seq: i, generatedAtMs: now - (c.gens! - i) * 12 * HOUR, runsTotal: 30, rows: rows(contestantIds) });
    }
  }

  const deps = {
    loadCandidates: async () => (await db().collection("tournaments").where("tournamentDeadline", ">", ts(now - 7 * 24 * HOUR)).get()).docs.map((d) => ({ id: d.id, data: d.data() })),
    loadRankingCache: async (tid: string) => {
      const d = (await db().collection("ranking_cache").doc(tid).get()).data();
      return d ? { ...d, generatedAtMs: (d.generatedAt as admin.firestore.Timestamp).toMillis() } : undefined;
    },
    loadArchiveGens: async (tid: string, n: number) =>
      (await db().collection("ranking_archive").doc(tid).collection("gens").orderBy("seq", "desc").limit(n).get()).docs.map((d) => d.data() as ArchiveGenLike),
    existingDraftKeys: async (tid: string) =>
      (await db().collection("news").where("tournamentId", "==", tid).get()).docs.map((d) => ({ origin: d.get("origin") as string, tournamentId: tid })),
    loadInterimSettings: async () => ({ ...INTERIM_DEFAULTS }),
    createMessage: fakeAi,
    writeNewsDraft: async (d: { slug: string }) => {
      await db().collection("news").doc(d.slug).set({ ...d, createdAt: admin.firestore.FieldValue.serverTimestamp() });
    },
    newSlug: () => `20261130-${Math.random().toString(36).slice(2, 8).padEnd(6, "0")}`,
    kstDay: () => "2026-11-30",
    stamp: () => "2026-11-30 09:15 KST",
    nowMs: () => now,
    logError: (m: string, e?: unknown) => console.error(m, e),
    logInfo: () => undefined,
    loadPolicyLines: async () => [],
  };
  const first = await runAfterChart(deps as never);
  const second = await runAfterChart(deps as never);
  // NEWS-4 PR 4a — deferred = 하루 자동 초안 한도에 걸려 대기 줄로 간 일(여기는 문이 없어 늘 비어 있다).
  expect(first).toEqual({ results: ["n3-closed"], streaks: ["n3-streak"], runaways: [], deferred: [] });
  expect(second).toEqual({ results: [], streaks: [], runaways: [], deferred: [] });

  const all = (await db().collection("news").get()).docs.map((d) => d.data());
  expect(all.map((d) => `${d.tournamentId}:${d.origin}:${d.template}`).sort()).toEqual(["n3-closed:event_deadline:result", "n3-streak:event_streak:streak"]);
  for (const d of all) {
    expect(d.status).toBe("draft");
    for (const l of ["ko", "en", "es"]) {
      expect((d.body[l] as { type: string }[]).map((b) => b.type)).not.toEqual(expect.arrayContaining(["stats"]));
      expect((d.body[l] as { type: string }[]).map((b) => b.type)).not.toEqual(expect.arrayContaining(["matchups"]));
    }
    expect(d.checkedText, "생성 파이프라인이 검사 기록을 처음부터 적는다").toBeTruthy();
  }
});

test("② 첫 완주 → 결과 초안 0건(onChampionForNews 없음)", async () => {
  test.setTimeout(120_000);
  const { id, contestantIds } = await seedVideoTournament("n3-run");
  await db().collection("ranking_cache").doc(id).set({ tournamentId: id, rankings: rows(contestantIds), runsTotal: 1, generationSequence: 1, generatedAt: ts(Date.now()) });
  const ref = db().collection("roundProgress").doc(`${ADMIN_UID}_${id}`);
  await ref.set({ userId: ADMIN_UID, tournamentId: id, runIndex: 1, complete: false, championId: null });
  await ref.update({ complete: true, championId: contestantIds[0] });
  // 옛 트리거라면 몇 초 안에 초안이 생겼다 — 넉넉히 기다린 뒤 0건
  await new Promise((r) => setTimeout(r, 10_000));
  const drafts = await db().collection("news").where("tournamentId", "==", id).get();
  expect(drafts.size).toBe(0);
});
