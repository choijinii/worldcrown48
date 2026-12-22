/**
 * lookupOfficialNamesCore — 공식 이름 찾기 본체 (ENTRY-NAME-2 · 원장 D-170 · 대표 승인 2026-12-21).
 *
 * 칸마다 한글 공식 이름과 영어 공식 이름을 근거에서 **둘 다** 찾는다. 순서:
 *   이미 로마자인 이름은 그대로 → 1. 우리 이름 사전 → 2. 위키데이터(그룹 단위만) → 3. 웹 검색 + AI 읽기
 *   → 4. 맞대기(그림 검색어 · 영상 제목의 사람과 같은가) → 5. 못 찾음(한글 그대로 · 영어 빈칸 · 확인 필요).
 *
 * 덮어쓰기(대표 보탤 것 ②): AI 가 쓴 이름(nameSource "ai")만 공식 한글로 바꾼다. 링크 붙여넣기 · 사람이 쓴
 * 이름은 덮지 않는다 — 찾은 한글이 같을 때만 영어를 주고, 다르면 영어 없이 "확인 필요".
 * 월 검색비 한도(보탤 것 ①): 검색 전에 자리를 잡고(reserveSearches), 닿으면 알리고(alertBudget) 나머지는 못 찾음.
 *
 * 던지지 않는다 — 어떤 손이 실패해도 그 칸은 못 찾음으로 끝난다(발행을 막지 않는다).
 */
import type { WebSearchOutcome, WebSnippet } from "../entryWebSearch";
import { normName, personQuery, sameName } from "./nameEvidence";
import { findInDictionary, type DictRow } from "./nameDictionary";
import { pickWikidataName, type WikidataEntity } from "./wikidata";
import { buildNamePickPrompt, hasPersonMaterials, keepBackedLegal, matchesPerson, namesOf, parseNamePick, pickBacked, type FoundName } from "./webPick";

export type NameSource = "ai" | "paste" | "manual";

export interface LookupEntry {
  name: string;
  affiliation?: string;
  imageSearchKeyword?: string;
  videoTitle?: string;
  nameSource: NameSource;
  /** 지금 영어 칸(있으면) — 찾은 예명 · 본명 중 하나와 같으면 바꾸지 않는다(대표 2026-12-22). */
  currentEn?: string;
}

export type LookupResult =
  | { ko: string; en: string; status: "found"; source: "dictionary" | "wikidata" | "web" | "as-is"; renamed?: true; aiName?: string }
  | {
      ko: string;
      en: "";
      status: "check";
      source: "dictionary" | "wikidata" | "web" | "none";
      reason: "not-found" | "mismatch" | "kept-name";
      /** 찾았지만 쓰지 않은 이름 — 화면이 운영자에게 보여 줄 참고. */
      found?: { ko: string; en: string };
    };

export interface LookupDeps {
  loadDictionary: () => Promise<DictRow[]>;
  wikidata?: (name: string) => Promise<WikidataEntity[]>;
  webSearch?: (query: string) => Promise<WebSearchOutcome>;
  createMessage?: (prompt: string) => Promise<string>;
  /** 이번 달 한도 안에서 want 번 중 몇 번을 쓸 수 있는가(자리를 잡는다). */
  reserveSearches: (want: number) => Promise<{ allowed: number; reached: boolean }>;
  alertBudget: () => Promise<void>;
  logError?: (message: string, err: unknown) => void;
}

export interface LookupInput {
  entries: LookupEntry[];
  entryUnit?: "individual" | "group" | "other";
}

export interface LookupOutput {
  results: LookupResult[];
  budgetReached: boolean;
}

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const LATIN_ONLY = /^[\x20-\x7E\u00C0-\u024F]+$/;
const WEB_CONCURRENCY = 4;

type Source = "dictionary" | "wikidata" | "web";

function settle(e: LookupEntry, found: FoundName, source: Source, entryUnit: LookupInput["entryUnit"]): LookupResult {
  const ref = { ko: found.ko, en: found.en };
  if (!matchesPerson(found, e)) {
    return { ko: e.name, en: "", status: "check", source, reason: "mismatch", found: ref };
  }
  // 영어 칸 — 지금 값이 예명 · 본명 중 하나면 그대로(본명 · 예명 둘 다 맞는 이름 · 대표 2026-12-22), 아니면 찾은 예명.
  const cur = (e.currentEn ?? "").trim();
  const en = cur && [found.en, found.legalEn ?? ""].some((n) => n && sameName(n, cur)) ? cur : found.en;
  // 쓴 이름이 예명 · 본명 중 하나 → 같은 사람. 한글은 쓴 대로.
  if (namesOf(found).some((n) => sameName(n, e.name))) return { ko: e.name, en, status: "found", source };
  // 찾은 한글 이름(예명 · 본명)이 쓴 이름 안에 들어 있으면(뉴진스 해린 ⊃ 해린) 같은 대상 — 한글은 쓴 대로, 영어만 붙인다.
  const written = normName(e.name);
  if ([found.ko, found.legalKo ?? ""].some((n) => normName(n) !== "" && written.includes(normName(n)))) {
    return { ko: e.name, en, status: "found", source };
  }
  // 이름 바꾸기는 AI 가 쓴 이름 + 사람 · 그룹 대회 + 맞대 볼 재료(그림 검색어 · 영상 제목)가 있을 때만.
  // '그 외'(커버 춤 · 물건 등)나 재료 없는 칸은 찾은 이름이 영상 속 대상인지 알 수 없어 바꾸지 않는다(2026-12-21 Nana 칸).
  if (e.nameSource === "ai" && entryUnit !== "other" && hasPersonMaterials(e)) {
    return { ko: found.ko, en, status: "found", source, renamed: true, aiName: e.name };
  }
  // 링크 붙여넣기 · 사람이 쓴 이름 · 위에서 바꾸지 않기로 한 칸 — 덮지 않는다.
  return { ko: e.name, en: "", status: "check", source, reason: "kept-name", found: ref };
}

const notFound = (e: LookupEntry): LookupResult => ({ ko: e.name, en: "", status: "check", source: "none", reason: "not-found" });

export async function lookupOfficialNamesCore(input: LookupInput, deps: LookupDeps): Promise<LookupOutput> {
  const entries = input.entries.map((e) => ({ ...e, name: (e.name ?? "").trim() }));
  const results: (LookupResult | null)[] = entries.map(() => null);
  let budgetReached = false;

  // 0. 빈 이름 · 이미 로마자인 이름
  entries.forEach((e, idx) => {
    if (!e.name) results[idx] = notFound(e);
    else if (!HANGUL.test(e.name) && LATIN_ONLY.test(e.name)) results[idx] = { ko: e.name, en: e.name, status: "found", source: "as-is" };
  });

  // 1. 사전
  let dict: DictRow[] = [];
  try {
    dict = await deps.loadDictionary();
  } catch (err) {
    deps.logError?.("lookupOfficialNames: dictionary load failed", err);
  }
  entries.forEach((e, idx) => {
    if (results[idx]) return;
    const hit = findInDictionary(dict, e);
    if (hit) results[idx] = settle(e, hit, "dictionary", input.entryUnit);
  });

  // 2. 위키데이터 — 그룹 단위만, 하나씩
  if (input.entryUnit === "group" && deps.wikidata) {
    for (let idx = 0; idx < entries.length; idx++) {
      if (results[idx]) continue;
      try {
        const hit = pickWikidataName(await deps.wikidata(entries[idx].name), entries[idx]);
        if (hit) results[idx] = settle(entries[idx], hit, "wikidata", input.entryUnit);
      } catch (err) {
        deps.logError?.("lookupOfficialNames: wikidata failed", err);
      }
    }
  }

  // 3. 웹 검색 + AI 읽기
  const pending = entries.map((_, idx) => idx).filter((idx) => !results[idx]);
  if (pending.length > 0 && deps.webSearch && deps.createMessage) {
    let allowed = 0;
    try {
      const r = await deps.reserveSearches(pending.length);
      allowed = r.allowed;
      if (r.reached) {
        budgetReached = true;
        await deps.alertBudget().catch((err) => deps.logError?.("lookupOfficialNames: budget alert failed", err));
      }
    } catch (err) {
      deps.logError?.("lookupOfficialNames: budget reserve failed", err);
    }
    const toSearch = pending.slice(0, allowed);
    const evidence = new Map<number, WebSnippet[]>();
    let next = 0;
    const search = deps.webSearch;
    const worker = async () => {
      while (next < toSearch.length) {
        const idx = toSearch[next++];
        try {
          const out = await search(personQuery(entries[idx]));
          if (out.kind === "ok" && out.snippets.length > 0) evidence.set(idx, out.snippets);
        } catch {
          /* 그 칸만 못 찾음 */
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(WEB_CONCURRENCY, toSearch.length) }, worker));

    if (evidence.size > 0) {
      const items = [...evidence.entries()].map(([idx, snippets]) => ({
        i: idx + 1,
        name: entries[idx].name,
        affiliation: entries[idx].affiliation,
        snippets,
      }));
      let picks = new Map<number, FoundName>();
      try {
        picks = parseNamePick(await deps.createMessage(buildNamePickPrompt(items)));
      } catch (err) {
        deps.logError?.("lookupOfficialNames: pick call failed", err);
      }
      for (const [idx, snippets] of evidence) {
        const pick = picks.get(idx + 1);
        if (pick && pickBacked(pick, snippets)) results[idx] = settle(entries[idx], keepBackedLegal(pick, snippets), "web", input.entryUnit);
      }
    }
  }

  // 5. 못 찾음
  return { results: entries.map((e, idx) => results[idx] ?? notFound(e)), budgetReached };
}

/** 로그 · 시험용 요약. */
export function summarize(out: LookupOutput): { found: number; check: number } {
  const found = out.results.filter((r) => r.status === "found").length;
  return { found, check: out.results.length - found };
}

