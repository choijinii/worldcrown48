/**
 * wikidata — 찾는 순서 2번 (원장 D-170). **그룹 단위 엔트리만** 쓴다.
 *
 * 사람 항목의 이름표는 본명일 때가 있다(2026-12-21 실측: Seonghwa → "박성화" · Leeseo → "이서").
 * 활동명이 아닌 이름을 공식 이름으로 붙이면 안 되므로 사람은 웹 검색(3번)으로 간다.
 * 위키데이터는 초당 한도가 낮다 — 어댑터가 한 번에 하나씩, 사이를 두고 부른다.
 */
import { sameName } from "./nameEvidence";

export interface WikidataEntity {
  labels?: { ko?: { value?: string }; en?: { value?: string } };
}

/** 찾은 항목들 중 이름표 한국어 · 영어가 둘 다 있고, 칸의 이름과 한쪽이 맞는 첫 항목. */
export function pickWikidataName(entities: readonly WikidataEntity[], e: { name: string }): { ko: string; en: string } | null {
  for (const ent of entities) {
    const ko = ent.labels?.ko?.value?.trim() ?? "";
    const en = ent.labels?.en?.value?.trim() ?? "";
    if (!ko || !en) continue;
    if (sameName(ko, e.name) || sameName(en, e.name)) return { ko, en };
  }
  return null;
}
