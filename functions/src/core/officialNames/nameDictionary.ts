/**
 * nameDictionary — 우리 이름 사전 `official_names` (원장 D-170 · 찾는 순서 1번).
 *
 * 대표가 확인한 한글 ↔ 영어 짝. 같은 이름의 다른 사람(민지 · 민지)을 가르려고 소속까지 맞아야 쓴다 —
 * 소속이 빈 짝(그룹 이름처럼 그 이름 하나로 가리키는 것)만 이름만으로 쓴다.
 */
import { normName, personWords, sameName, type EntryLike } from "./nameEvidence";

export interface DictRow {
  ko: string;
  en: string;
  affiliation: string;
}

export const DICT_COLLECTION = "official_names";

/** 문서 id = 한글 이름 + 소속. */
export function dictKey(name: string, affiliation: string): string {
  return `${normName(name)}|${normName(affiliation)}`;
}

function affOk(row: DictRow, e: EntryLike): boolean {
  const ra = normName(row.affiliation);
  return ra === "" || ra === normName(e.affiliation);
}

export function findInDictionary(rows: readonly DictRow[], e: EntryLike): { ko: string; en: string } | null {
  const usable = rows.filter((r) => r.ko && r.en && affOk(r, e));
  const byName = usable.find((r) => sameName(r.ko, e.name) || sameName(r.en, e.name));
  if (byName) return { ko: byName.ko, en: byName.en };
  // 그림 검색어 — 소속이 적힌 짝만(빈 소속 짝을 낱말 포함으로 고르면 엉뚱한 그룹이 걸린다).
  const pw = normName(personWords(e.imageSearchKeyword));
  if (!pw) return null;
  const byKeyword = usable.find((r) => normName(r.affiliation) !== "" && pw.includes(normName(r.en)));
  return byKeyword ? { ko: byKeyword.ko, en: byKeyword.en } : null;
}
