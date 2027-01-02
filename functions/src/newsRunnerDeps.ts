/**
 * newsRunnerDeps — 자동 초안 실행기(core/newsDraftRunners)에 붙이는 Firestore · AI 손 (NEWS-4 PR 4a).
 * 트리거 · 크론(개막 · 주간 · 차트 뒤)과 대기 줄 크론(scheduleNewsAutoQueue)이 같은 손을 쓴다 — 두 곳에 따로 적으면 갈라진다.
 * gate = 하루 자동 초안 한도의 문(newsAutoStore): 보통 길은 autoDraftGate(자리 없으면 대기 줄에 적음) ·
 * 대기 줄 크론은 slotOnlyGate(자리만 잡음).
 */
import { logger } from "firebase-functions";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import type { AfterChartDeps, NewsRunnerBase, WeeklyDeps } from "./core/newsDraftRunners";
import { NEWS_INTERIM_DOC, interimSettingsFrom, type ArchiveGenLike } from "./core/newsAfterChartCore";
import { makeWeeklyStore } from "./core/newsWeeklyStore";
import type { AutoGate } from "./core/newsAutoQuota";
import { ARCHIVE } from "./core/rankingArchive";
import { kstDate } from "./core/voteRecord";
import { existingDraftKeys, kstStamp, loadCrownLocked, loadNewsPolicyLines, loadNewsTopics, makeNewsCreateMessage, newNewsSlug, writeNewsDraft } from "./newsShared";
import { newsKoNames, openTournamentNames } from "./newsKoNames";
import type { ExistingDraftKey } from "./core/newsDraftAssembly";

type Doc = Record<string, unknown>;
const DAY_MS = 86_400_000;
/** 마감 뒤 결과 초안을 찾는 기간 — 한 번 놓쳐도 다음 발표들에서 다시 본다. */
export const RESULT_LOOKBACK_DAYS = 7;

export function runnerBase(apiKey: string, gate: AutoGate): NewsRunnerBase {
  const createMessage = makeNewsCreateMessage(apiKey);
  return {
    createMessage,
    koNames: newsKoNames(createMessage),
    openNames: openTournamentNames,
    loadCrownLocked,
    writeNewsDraft,
    newSlug: newNewsSlug,
    kstDay: kstDate,
    stamp: kstStamp,
    nowMs: Date.now,
    logError: (m, e) => logger.error(m, e),
    logInfo: (m) => logger.info(m),
    loadPolicyLines: loadNewsPolicyLines,
    loadTopics: loadNewsTopics,
    gate,
  };
}

export function openDeps(apiKey: string, gate: AutoGate): NewsRunnerBase & { existingDraftKeys: (tid: string) => Promise<ExistingDraftKey[]> } {
  return { ...runnerBase(apiKey, gate), existingDraftKeys };
}

export async function loadTournamentDoc(tid: string): Promise<Doc | undefined> {
  const snap = await adminDb.collection("tournaments").doc(tid).get();
  return snap.exists ? snap.data() : undefined;
}

async function loadRankingCache(tid: string): Promise<(Doc & { generatedAtMs?: number | null }) | undefined> {
  const d = (await adminDb.collection("ranking_cache").doc(tid).get()).data();
  if (!d) return undefined;
  const at = (d.generatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? null;
  return { ...d, generatedAtMs: at };
}

export function afterChartDeps(apiKey: string, gate: AutoGate): AfterChartDeps {
  return {
    ...runnerBase(apiKey, gate),
    loadCandidates: async () => {
      const since = Timestamp.fromMillis(Date.now() - RESULT_LOOKBACK_DAYS * DAY_MS);
      const snap = await adminDb.collection("tournaments").where("tournamentDeadline", ">", since).get();
      return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    },
    loadRankingCache,
    loadArchiveGens: async (tid, n) => {
      const snap = await adminDb.collection(ARCHIVE).doc(tid).collection("gens").orderBy("seq", "desc").limit(n).get();
      return snap.docs.map((d) => d.data() as ArchiveGenLike);
    },
    existingDraftKeys,
    loadInterimSettings: async () => interimSettingsFrom((await adminDb.doc(NEWS_INTERIM_DOC).get()).data()),
  };
}

export function weeklyDeps(apiKey: string, gate: AutoGate): WeeklyDeps {
  return { ...runnerBase(apiKey, gate), ...makeWeeklyStore(adminDb) };
}
