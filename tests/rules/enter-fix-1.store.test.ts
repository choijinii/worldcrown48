/**
 * ENTER-FIX-1 (대표 2026-12-27) — 끝낸 대회에 다시 들어옴 · 에뮬레이터 통합.
 *
 * 실제 스토어(`useVoteStore.loadTournament`)가 실제 규칙 아래에서 읽는다:
 *   · 다시 들어옴(fresh) + 완주 + 새 판 가능 → 다음 판(표시 회차 +1) · 화면 play · 선택 0건 · 새 판 씨앗 문서
 *   · 판 수(tournament_runs.runsToday · runIndex)는 그대로 — 첫 선택 전에는 세지 않는다
 *   · 새로고침(refresh) · 모드 없음 → 끝낸 판 그대로(complete)
 *   · 오늘 5판 다 씀 → 들어와도 끝낸 판 그대로(꺼진 [다시 참여])
 *   · [Newsroom] 기사 읽기 — 발행된 이 대회 기사만(초안 · 다른 대회 제외)
 *
 * Emulator-backed: run via `npm run test:rules`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { Timestamp, doc, getDoc, setDoc } from "firebase/firestore";

const holder: { db: unknown } = { db: null };
vi.mock("@/lib/firebase", () => ({ getDb: () => holder.db }));

import { useVoteStore } from "@/lib/arena/voteStore";
import { runDocId, tournamentRunsDocId } from "@/lib/run/runDocId";
import { bracketSeedDocId } from "@/lib/arena/bracketSeed";
import { todayKST } from "@/lib/run/kstReset";
import { fetchTournamentArticles, latestArticleHref } from "@/lib/news/tournamentArticle";

const UID = "fan-uid";
const TID = "t1";
let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "wc48-enter-fix-1",
    firestore: {
      rules: readFileSync("firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: Number(process.env.FIRESTORE_EMULATOR_PORT ?? 8080),
    },
  });
});
afterAll(async () => testEnv.cleanup());
beforeEach(async () => {
  await testEnv.clearFirestore();
  useVoteStore.getState().reset();
  holder.db = testEnv.authenticatedContext(UID).firestore();
});

/** 1판을 끝낸 팬 — runsToday 를 바꿔 한도를 만든다. */
async function seedFinishedRun(runsToday = 1, runIndex = 1): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "tournaments", TID), {
      title: { ko: "시험", en: "Test", es: "Test" },
      category: "KPOP",
      status: "active",
      hostUid: "op",
      tournamentDeadline: Timestamp.fromMillis(Date.now() + 7 * 86_400_000),
    });
    for (let i = 1; i <= 48; i++) {
      await setDoc(doc(db, "contestants", `c${i}`), { tournamentId: TID, order: i, name: `E${i}` });
    }
    await setDoc(doc(db, "tournament_runs", tournamentRunsDocId(UID, TID)), {
      runIndex,
      lastRunDate: todayKST(),
      runsToday,
      tournamentId: TID,
    });
    await setDoc(doc(db, "roundProgress", runDocId(UID, TID, runIndex)), {
      complete: true,
      championId: "c1",
    });
    await setDoc(doc(db, "bracket_seeds", bracketSeedDocId(UID, TID, runIndex)), { seed: 7 });
  });
}

/** 규칙을 끄고 한 문서를 읽는다(withSecurityRulesDisabled 는 돌려준 값을 넘기지 않는다). */
async function adminRead(path: string, id: string) {
  let out: Record<string, unknown> | undefined;
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    out = (await getDoc(doc(ctx.firestore(), path, id))).data();
  });
  return out;
}
const runsDoc = () => adminRead("tournament_runs", tournamentRunsDocId(UID, TID));

describe("다시 들어옴 → 새 판", () => {
  it("완주 → 다른 곳 → 다시 들어옴: 다음 판 첫 매치 · 선택 0건 · 판 수 그대로", async () => {
    await seedFinishedRun(1);
    await useVoteStore.getState().loadTournament(TID, UID, false, { entry: "fresh" });
    const s = useVoteStore.getState();
    expect(s.error).toBeNull();
    expect(s.run).toMatchObject({ screen: "play", displayRunIndex: 2, canPlayAgain: false, runsToday: 1 });
    expect(s.votes).toEqual([]);
    expect(s.seed).not.toBe(0); // 새 판 씨앗을 받았다 — RUN-FIX-3 의 "대진 도착 전" 상태가 아니다
    // 새 판 씨앗 문서가 2판째 id 로 생겼다(대진표가 판마다 다르다 · AC 3)
    expect(await adminRead("bracket_seeds", bracketSeedDocId(UID, TID, 2))).toHaveProperty("seed");
    // 고르지 않았으니 판 수는 그대로
    expect(await runsDoc()).toMatchObject({ runIndex: 1, runsToday: 1 });
  });

  it("완주 화면 새로고침(refresh) → 끝낸 판 그대로", async () => {
    await seedFinishedRun(1);
    await useVoteStore.getState().loadTournament(TID, UID, false, { entry: "refresh" });
    expect(useVoteStore.getState().run).toMatchObject({ screen: "complete", displayRunIndex: 1, canPlayAgain: true });
  });

  it("모드 없는 다시 읽기(판이 끝난 직후 · 로그인 전환) → 끝낸 판 그대로", async () => {
    await seedFinishedRun(1);
    await useVoteStore.getState().loadTournament(TID, UID, false);
    expect(useVoteStore.getState().run).toMatchObject({ screen: "complete", displayRunIndex: 1 });
  });

  it("오늘 5판 다 씀 → 들어와도 끝낸 판 + 꺼진 [다시 참여]", async () => {
    await seedFinishedRun(5, 5);
    await useVoteStore.getState().loadTournament(TID, UID, false, { entry: "fresh" });
    expect(useVoteStore.getState().run).toMatchObject({
      screen: "complete",
      displayRunIndex: 5,
      canPlayAgain: false,
      blockedReason: "daily_limit",
    });
    expect(await runsDoc()).toMatchObject({ runIndex: 5, runsToday: 5 });
  });
});

describe("[Newsroom] — 이 대회의 발행된 기사", () => {
  it("발행된 이 대회 기사만 읽고 가장 최근 것으로", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const t = (ko: string) => ({ ko, en: ko, es: ko });
      await setDoc(doc(db, "news", "old"), { status: "published", tournamentId: TID, title: t("o"), publishedAt: Timestamp.fromMillis(1_000) });
      await setDoc(doc(db, "news", "new"), { status: "published", tournamentId: TID, title: t("n"), publishedAt: Timestamp.fromMillis(9_000) });
      await setDoc(doc(db, "news", "draft"), { status: "draft", tournamentId: TID, title: t("d"), publishedAt: Timestamp.fromMillis(99_000) });
      await setDoc(doc(db, "news", "other"), { status: "published", tournamentId: "t2", title: t("x"), publishedAt: Timestamp.fromMillis(99_000) });
    });
    const rows = await fetchTournamentArticles(TID);
    expect(rows.map((r) => r.slug).sort()).toEqual(["new", "old"]);
    expect(latestArticleHref(rows, "ko")).toBe("/news/new");
  });

  it("기사가 없는 대회 → 뉴스룸 홈", async () => {
    expect(latestArticleHref(await fetchTournamentArticles("none"), "en")).toBe("/news");
  });
});
