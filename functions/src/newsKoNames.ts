/**
 * newsKoNames — NEWS-15 가: 기사 한글 이름 찾기의 Firestore · 검색 · AI 손. 판단 = core/officialNames/koNameCore.
 * 비밀 BRAVE_SEARCH_API_KEY 를 받은 함수에서만 웹 검색을 한다(없으면 저장된 것 · 사전까지만).
 */
import { logger } from "firebase-functions";
import { adminDb } from "./admin";
import { braveKoSearch } from "./braveKoSearch";
import { rankingRowFromCache } from "./core/newsDigestCore";
import { koTableOf, type KoTable } from "./core/newsKoTable";
import { resolveKoNames, type KoEntry, type KoName } from "./core/officialNames/koNameCore";
import { loadSavedKoNames, saveKoNames, tournamentNamePairs, withEntryDetails } from "./core/officialNames/koNameStore";
import { alertNameSearchBudget, loadNameDictionary, readNameLookupConfig, reserveNameSearches } from "./core/officialNames/nameLookupStore";
import { hasHangul } from "./core/koNames";

const TOP_N = 3;

export function newsKoNames(createMessage: (prompt: string) => Promise<string>): (tournamentId: string, entries: KoEntry[]) => Promise<KoName[]> {
  return async (tournamentId, entries) => {
    // 이미 모두 한글이면 아무것도 읽지 않는다.
    const full = entries.every((e) => hasHangul(e.name)) ? entries : await withEntryDetails(adminDb, entries);
    const key = process.env.BRAVE_SEARCH_API_KEY;
    return resolveKoNames(full, {
      loadSaved: (ids) => loadSavedKoNames(adminDb, ids),
      save: (rows) => saveKoNames(adminDb, rows, tournamentId),
      loadDictionary: () => loadNameDictionary(adminDb),
      webSearch: key ? braveKoSearch(key) : undefined,
      createMessage,
      reserveSearches: async (want) => reserveNameSearches(adminDb, Date.now(), want, await readNameLookupConfig(adminDb)),
      alertBudget: async () => void (await alertNameSearchBudget(adminDb, Date.now(), await readNameLookupConfig(adminDb))),
      nowMs: Date.now,
      logError: (m, e) => logger.error(m, e),
    });
  };
}

export const openTournamentNames = (tournamentId: string) => tournamentNamePairs(adminDb, tournamentId);

/** 대회들의 차트 윗자리 이름표 — 다시 쓰기 · 다시 적용 · 사설 · 기획. */
export async function chartKoTable(tournamentIds: string[], createMessage: (prompt: string) => Promise<string>): Promise<KoTable> {
  const find = newsKoNames(createMessage);
  const out: KoName[] = [];
  for (const id of tournamentIds) {
    const rows = ((await adminDb.collection("ranking_cache").doc(id).get()).data()?.rankings ?? []) as Record<string, unknown>[];
    const top = rows.map(rankingRowFromCache).sort((a, b) => a.rank - b.rank).slice(0, TOP_N);
    if (top.length > 0) out.push(...(await find(id, top.map((r) => ({ id: r.contestantId, name: r.name, nameEn: r.nameEn })))));
  }
  return koTableOf(out);
}

/** 기사 한 건의 이름표(외신 · 대회 없는 기사는 빈 표). */
export async function articleKoTable(article: Record<string, unknown>, createMessage: (prompt: string) => Promise<string>): Promise<KoTable> {
  const tid = typeof article.tournamentId === "string" ? article.tournamentId : "";
  return tid && article.origin !== "cron_press" ? chartKoTable([tid], createMessage) : { names: [], koMissing: [] };
}
