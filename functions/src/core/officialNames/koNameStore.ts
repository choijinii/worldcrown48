/**
 * koNameStore — NEWS-15 가: 기사가 찾은 한글 이름의 저장 손 `news_ko_names/{엔트리 id}` { name, ko, at, tournamentId }(대회를 지우면 함께 지운다).
 * 무대 · 차트 · 카드의 이름 칸과 대표가 확인한 사전(official_names)은 건드리지 않는다 — 기사 재료만 읽는다. ko 빈칸 = 찾았지만 없었음.
 */
import type { Firestore } from "firebase-admin/firestore";
import { koPairs, type KoPair } from "../koNames";
import type { KoEntry, SavedKoName } from "./koNameCore";

export const KO_NAMES_COLLECTION = "news_ko_names";

export async function loadSavedKoNames(db: Firestore, ids: string[]): Promise<Map<string, SavedKoName>> {
  const out = new Map<string, SavedKoName>();
  if (ids.length === 0) return out;
  for (const s of await db.getAll(...ids.map((id) => db.collection(KO_NAMES_COLLECTION).doc(id)))) {
    const d = s.data();
    if (d) out.set(s.id, { name: String(d.name ?? ""), ko: String(d.ko ?? ""), at: Number(d.at ?? 0) });
  }
  return out;
}

export async function saveKoNames(db: Firestore, rows: ({ id: string } & SavedKoName)[], tournamentId: string): Promise<void> {
  const batch = db.batch();
  for (const { id, ...row } of rows) batch.set(db.collection(KO_NAMES_COLLECTION).doc(id), { ...row, tournamentId });
  await batch.commit();
}

/** 그 엔트리들의 소속 · 그림 검색어(웹 검색어를 만드는 재료) — 엔트리 문서를 읽기만 한다. */
export async function withEntryDetails(db: Firestore, entries: KoEntry[]): Promise<KoEntry[]> {
  if (entries.length === 0) return [];
  const snaps = await db.getAll(...entries.map((e) => db.collection("contestants").doc(e.id)));
  return entries.map((e, i) => {
    const d = snaps[i].data() ?? {};
    return { ...e, affiliation: String(d.affiliation ?? d.position ?? ""), imageSearchKeyword: String(d.imageSearchKeyword ?? "") };
  });
}

const MAX_ENTRIES = 48;
const MAX_NAME = 80;
const oneLine = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

/**
 * 대회 엔트리의 한글 · 영어 이름표(둘 다 있는 것만) — 개막 기사가 쓴다.
 * 그 대회를 만든 사람의 엔트리만 — 남이 tournamentId 만 맞춰 끼워 넣은 엔트리 이름이 지시문 · 기사에 들어오지 않게. 줄바꿈 · 긴 이름도 뺀다.
 */
export async function tournamentNamePairs(db: Firestore, tournamentId: string): Promise<KoPair[]> {
  const hostUid = (await db.collection("tournaments").doc(tournamentId).get()).get("hostUid");
  if (typeof hostUid !== "string" || !hostUid) return [];
  const snap = await db.collection("contestants").where("tournamentId", "==", tournamentId).get();
  const own = snap.docs.filter((d) => d.get("hostUid") === hostUid).slice(0, MAX_ENTRIES);
  return koPairs(
    own
      .map((d) => ({ ko: oneLine(d.get("name")), en: oneLine((d.get("nameI18n") as { en?: unknown } | undefined)?.en) }))
      .filter((p) => p.ko.length <= MAX_NAME && p.en.length <= MAX_NAME),
  );
}
