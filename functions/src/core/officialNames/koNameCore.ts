/**
 * koNameCore — NEWS-15 가(대표 2027-01-01): 엔트리의 **한글** 공식 이름 찾기(기사 한국어판용).
 *
 * 순서: 이름이 이미 한글 → 저장된 것(news_ko_names) → 이름 사전(official_names) → 웹 검색 + AI 고르기(D-170 과 같은 월 한도) → 없음.
 * 소리 나는 대로 옮기지 않는다. 웹에서는 **한 검색 결과 글에 두 이름이 나란히** ("베이비몬스터(BABYMONSTER)") 있을 때만 쓴다.
 * 위키데이터는 쓰지 않는다 — 로마자 이름으로 찾으면 보통 낱말이 걸린다(HOOK → 갈고리 · Venus → 금성).
 * 던지지 않는다 — 실패하면 빈칸(기사는 영어 그대로 + 노랑). 무대 · 차트 · 카드의 이름 칸은 건드리지 않는다.
 */
import type { WebSearchOutcome, WebSnippet } from "../entryWebSearch";
import { hangulPart, hasHangul } from "../koNames";
import type { DictRow } from "./nameDictionary";
import { normName, personQuery, sameName } from "./nameEvidence";
import { buildNamePickPrompt, parseNamePick, pickBacked } from "./webPick";

/** 못 찾은 이름을 다시 찾아보는 간격. */
export const KO_NAME_RETRY_MS = 30 * 86_400_000;

export interface KoEntry {
  id: string;
  name: string;
  nameEn?: string;
  affiliation?: string;
  imageSearchKeyword?: string;
}
export interface SavedKoName {
  name: string;
  /** 빈칸 = 찾았지만 없었음. */
  ko: string;
  at: number;
}
export interface KoName {
  id: string;
  name: string;
  ko: string;
  en: string;
  source: "entry" | "saved" | "dictionary" | "web" | "none";
}
export interface KoNameDeps {
  loadSaved: (ids: string[]) => Promise<Map<string, SavedKoName>>;
  save: (rows: ({ id: string } & SavedKoName)[]) => Promise<void>;
  loadDictionary: () => Promise<DictRow[]>;
  webSearch?: (query: string) => Promise<WebSearchOutcome>;
  createMessage?: (prompt: string) => Promise<string>;
  reserveSearches: (want: number) => Promise<{ allowed: number; reached: boolean }>;
  alertBudget: () => Promise<void>;
  nowMs: () => number;
  logError?: (message: string, err: unknown) => void;
}

/** 사전에서 그 영어 이름의 한글 — 소속이 맞는 줄 먼저, 없으면 소속 빈 줄. 한글이 하나로 모일 때만(다른 사람일 수 있으면 고르지 않는다). */
function koFromDictionary(rows: readonly DictRow[], name: string, affiliation?: string): string {
  const same = rows.filter((r) => sameName(r.en, name) && hangulPart(r.ko));
  const aff = normName(affiliation);
  const mine = aff ? same.filter((r) => normName(r.affiliation) === aff) : same;
  const use = mine.length > 0 ? mine : same.filter((r) => normName(r.affiliation) === "");
  const kos = new Set(use.map((r) => hangulPart(r.ko)));
  return kos.size === 1 ? [...kos][0] : "";
}

/** 외신 이름표(ko · en) — 한글이 없는 줄만 사전으로 채운다. */
export function fillKoFromDictionary<T extends { ko: string; en: string }>(names: readonly T[], rows: readonly DictRow[]): T[] {
  return names.map((n) => (hasHangul(n.ko) ? n : { ...n, ko: koFromDictionary(rows, n.en) || n.ko }));
}

const loose = (s: string) => s.normalize("NFKC").trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*");
/** 한 결과 글에 두 이름이 괄호 · 빗금 · 쉼표 같은 기호 하나로 나란히 있는가. */
function pairedIn(snippets: readonly WebSnippet[], ko: string, en: string): boolean {
  const mark = "\\s*[(\\[/,·:'\"“‘「|\\-]\\s*";
  const re = new RegExp(`(?<![가-힣])${loose(ko)}${mark}${loose(en)}(?![\\p{L}\\p{N}])|(?<![\\p{L}\\p{N}])${loose(en)}${mark}${loose(ko)}(?![가-힣])`, "iu");
  return snippets.some((s) => re.test(s.title.normalize("NFKC")) || re.test(s.description.normalize("NFKC")));
}

export async function resolveKoNames(entries: readonly KoEntry[], deps: KoNameDeps): Promise<KoName[]> {
  const out: KoName[] = entries.map((e) => {
    const name = (e.name ?? "").trim();
    const en = (e.nameEn ?? "").trim();
    return hasHangul(name) ? { id: e.id, name, ko: name, en, source: "entry" } : { id: e.id, name, ko: "", en: en || name, source: "none" };
  });
  const open = () => out.map((_, i) => i).filter((i) => out[i].name && !out[i].ko);
  const attempt = async <T,>(what: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      deps.logError?.(`koNames: ${what} failed`, err);
      return fallback;
    }
  };
  if (open().length === 0) return out;

  const saved = await attempt("load saved", () => deps.loadSaved(open().map((i) => out[i].id)), new Map<string, SavedKoName>());
  const rested = new Set<number>();
  for (const i of open()) {
    const s = saved.get(out[i].id);
    if (!s || s.name !== out[i].name) continue;
    if (s.ko) Object.assign(out[i], { ko: s.ko, source: "saved" });
    else if (deps.nowMs() - s.at < KO_NAME_RETRY_MS) rested.add(i);
  }

  if (open().length > 0) {
    const dict = await attempt("dictionary", deps.loadDictionary, []);
    for (const i of open()) {
      const ko = koFromDictionary(dict, out[i].name, entries[i].affiliation);
      if (ko) Object.assign(out[i], { ko, source: "dictionary" });
    }
  }

  const want = open().filter((i) => !rested.has(i));
  if (want.length === 0 || !deps.webSearch || !deps.createMessage) return out;
  const budget = await attempt("budget", () => deps.reserveSearches(want.length), { allowed: 0, reached: false });
  if (budget.reached) await attempt("budget alert", deps.alertBudget, undefined);
  const search = deps.webSearch;
  const evidence = new Map<number, WebSnippet[]>();
  await Promise.all(
    want.slice(0, budget.allowed).map(async (i) => {
      const r = await attempt("web search", () => search(personQuery({ ...entries[i], name: out[i].name })), { kind: "error" } as WebSearchOutcome);
      if (r.kind === "ok") evidence.set(i, r.snippets);
    }),
  );
  const withText = [...evidence].filter(([, s]) => s.length > 0);
  let picks: ReturnType<typeof parseNamePick> | null = new Map();
  if (withText.length > 0) {
    const create = deps.createMessage;
    const items = withText.map(([i, snippets]) => ({ i: i + 1, name: out[i].name, affiliation: entries[i].affiliation, snippets }));
    picks = await attempt("pick", async () => parseNamePick(await create(buildNamePickPrompt(items))), null);
  }
  if (!picks) return out;
  for (const [i, snippets] of withText) {
    const p = picks.get(i + 1);
    if (p && sameName(p.en, out[i].name) && pickBacked(p, snippets) && pairedIn(snippets, p.ko, p.en)) Object.assign(out[i], { ko: p.ko, source: "web" });
  }
  // 검색이 끝난 이름만 적는다 — 한도 · 오류로 못 본 것을 "없음"으로 적지 않는다.
  const rows = [...evidence.keys()].map((i) => ({ id: out[i].id, name: out[i].name, ko: out[i].ko, at: deps.nowMs() }));
  if (rows.length > 0) await attempt("save", () => deps.save(rows), undefined);
  return out;
}
