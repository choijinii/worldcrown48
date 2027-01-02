/**
 * newsPublishCore — NEWS-10(원장 D-168): [발행] · [다시 발행] = 서버 한 번.
 *
 *   ① 한국어를 마지막 번역 때 한국어(translatedKo)와 비교 — 다르면(또는 기록 없음 · 영어 · 스페인어가 빔) translateArticleCore 로
 *      영어 · 스페인어를 만든다(그림 · 요약 띠 글자 포함 · 엔트리 이름 표 = draftSeed.names). 한 언어라도 실패하면 아무것도 쓰지 않는다.
 *   ② 세 판 빨강 검사(checkPatchFor — 내린 사진 · 이미 푼 경고 존중).
 *   ③ 빨강 0 → 글 · 검사 칸 · 번역 기록 · 발행을 한 번에. 빨강 → 번역 · 검사 칸 · 기록만 적고 멈춘다(blocked).
 * 노랑은 막지 않는다. AI 꺼짐(시험 서버)이면 번역 없이 ②③.
 * 쓰기는 읽은 글이 그대로일 때만(번역하는 사이 대표가 저장했으면 changed — 다시 누르면 새 글로).
 */
import type { ArticleBlock, LocalizedBlocks, LocalizedText } from "../_news/articleDoc";
import { hasTextRevision, revisionWorkDoc } from "../_news/articleRevision";
import { koText, needsTranslation, photoSynced, translationBase } from "../_news/translateOnPublish";
import { checkPatchFor } from "./newsCheckState";

type Doc = Record<string, unknown>;
export interface Text3 {
  title: LocalizedText;
  subhead: LocalizedText;
  body: LocalizedBlocks;
}

type PrevText = { title: string; subhead: string; body: ArticleBlock[] };
export interface TranslateInput {
  title: string;
  subhead: string;
  body: ArticleBlock[];
  /** 공식 이름 표 — 대회(TIOZ-CHECK-1 · en · es) + 엔트리(draftSeed.names) + 외신이 읽은 출처의 이름(sourceNames). */
  names?: { ko: string; en: string; es?: string }[];
  /** 직전 영어 · 스페인어 판(이름 철자 참고). 빈 판은 없음. */
  previous?: Partial<Record<"en" | "es", PrevText>>;
}
export interface PublishCoreDeps {
  aiOn: boolean;
  /** 한국어 → 세 판(한국어 그대로). 한 언어라도 실패하면 null. */
  translate(input: TranslateInput): Promise<Text3 | null>;
  missingPhotoIds(body: unknown): Promise<Set<string>>;
  /** NEWS-15 나 — 크라운 카드 언급 잠금. 없으면 잠김. */
  crownLocked?(): Promise<boolean>;
  /** NEWS-16 — 기사에 이어진 대회의 엔트리가 사람인가. */
  personEntries?(article: Doc): Promise<boolean>;
  /**
   * TIOZ-CHECK-1(2026-12-22) — 기사 대회의 공식 이름(대회 문서 titleI18n). 이름표 맨 앞에 넣어 영어 · 스페인어 판이
   * 대회 이름을 뜻으로 옮기지 않게 한다('Love Options' → 'Love Conditions' · 20261221-d80ba3). 없으면 지금처럼.
   */
  loadTournamentNames?(tournamentId: string): Promise<LocalizedText | null>;
}
export interface PublishStoreDeps extends PublishCoreDeps {
  getArticle(slug: string): Promise<Doc | null>;
  /** 읽은 글(read)이 그대로일 때만 patch 를(publish 면 상태 · 발행 시각도) 쓴다. 그 사이 바뀌었으면 false. */
  commit(slug: string, read: Doc, patch: Doc, publish: boolean): Promise<boolean>;
}
export interface RepublishPrepDeps extends PublishCoreDeps {
  getBoth(slug: string): Promise<{ article: Doc | null; revision: Doc | null }>;
  /** 읽은 고친 판(read)이 그대로일 때만 고친 판에 patch 를 쓴다. 그 사이 바뀌었으면 false. */
  writeRevision(slug: string, read: Doc, patch: Doc): Promise<boolean>;
}

export type PublishOutcome = "published" | "blocked" | "translate-failed" | "changed" | "not-draft" | "not-found";

const textOf = (d: Doc): Text3 => ({ title: d.title as LocalizedText, subhead: d.subhead as LocalizedText, body: d.body as LocalizedBlocks });
type Name = { ko: string; en: string; es?: string };
const nameList = (v: unknown): Name[] =>
  Array.isArray(v) ? (v as Name[]).filter((n) => typeof n?.ko === "string" && typeof n?.en === "string" && n.ko.trim() && n.en.trim()) : [];
/** 기사의 대회 공식 이름(영어 이름이 있을 때만) — 읽기가 실패하면 없이 간다(번역은 그대로). */
async function tournamentNameOf(d: Doc, deps: PublishCoreDeps): Promise<Name[]> {
  const tid = typeof d.tournamentId === "string" ? d.tournamentId.trim() : "";
  if (!tid || !deps.loadTournamentNames) return [];
  try {
    const n = await deps.loadTournamentNames(tid);
    if (!n || !n.ko?.trim() || !n.en?.trim()) return [];
    return [{ ko: n.ko.trim(), en: n.en.trim(), ...(n.es?.trim() ? { es: n.es.trim() } : {}) }];
  } catch {
    return [];
  }
}
/** 대회 이름이 맨 앞 · 엔트리 이름 표 · 외신 이름 표를 뒤에(같은 한글 이름은 앞의 것). */
const namesOf = (d: Doc, tournament: Name[] = []) => {
  const seen = new Set<string>();
  const out = [...tournament, ...nameList((d.draftSeed as { names?: unknown } | undefined)?.names), ...nameList(d.sourceNames)].filter(
    (n) => !seen.has(n.ko.trim()) && !!seen.add(n.ko.trim()),
  );
  return out.length > 0 ? out : undefined;
};
/** 직전 판 — 제목이 있는 영어 · 스페인어 판만. */
const previousOf = (t: Text3): TranslateInput["previous"] => {
  const out: Partial<Record<"en" | "es", PrevText>> = {};
  for (const l of ["en", "es"] as const) {
    if (String(t.title?.[l] ?? "").trim()) out[l] = { title: t.title[l], subhead: t.subhead?.[l] ?? "", body: t.body?.[l] ?? [] };
  }
  return Object.keys(out).length > 0 ? out : undefined;
};

/** ①② — 번역(필요할 때) → 세 판 빨강. 쓸 칸과 막힘을 돌려준다. */
async function translateAndCheck(slug: string, work: Doc, base: ReturnType<typeof translationBase>, deps: PublishCoreDeps): Promise<{ patch: Doc; blocked: boolean } | "translate-failed"> {
  let text = textOf(work);
  const patch: Doc = {};
  if (deps.aiOn && needsTranslation(work, base)) {
    const ko = koText(work);
    const previous = previousOf(text);
    const t = await deps.translate({ ...ko, names: namesOf(work, await tournamentNameOf(work, deps)), ...(previous ? { previous } : {}) });
    if (!t) return "translate-failed";
    // 한국어 판은 언제나 대표가 쓴 그대로.
    text = { title: { ...t.title, ko: ko.title }, subhead: { ...t.subhead, ko: ko.subhead }, body: { ...t.body, ko: ko.body } };
    patch.translatedKo = ko;
  } else if (deps.aiOn) {
    // 번역하지 않는다 — 사진만 넣고 · 바꾸고 · 뺐으면 영어 · 스페인어 판의 같은 자리에 맞춘다(글은 대표가 둔 그대로).
    const ko = text.body.ko ?? [];
    text = { ...text, body: { ko, en: photoSynced(ko, text.body.en ?? []) ?? text.body.en, es: photoSynced(ko, text.body.es ?? []) ?? text.body.es } };
  } else {
    // 시험 서버에서 AI 를 끈 때(NEWS_DRAFT_AI=off)만 — 번역 대신 빈 언어 판을 한국어 그대로 채운다(옛 번역 실패 때와 같은 모양).
    // 실서비스는 늘 AI 가 켜져 있다. translatedKo 는 적지 않는다 — AI 가 켜진 뒤의 발행은 번역한다.
    const ko = koText(work);
    const blank = (v?: string) => !String(v ?? "").trim();
    const t = text;
    if (blank(t.title.en) || blank(t.title.es)) {
      const s1 = (v: string, k: string) => (blank(v) ? k : v);
      const b1 = <B,>(v: B[] | undefined, k: B[]) => (!v || v.length === 0 ? k : v);
      text = {
        title: { ko: t.title.ko, en: s1(t.title.en, ko.title), es: s1(t.title.es, ko.title) },
        subhead: { ko: t.subhead.ko, en: s1(t.subhead.en, ko.subhead), es: s1(t.subhead.es, ko.subhead) },
        body: { ko: t.body.ko, en: b1(t.body.en, ko.body), es: b1(t.body.es, ko.body) },
      };
    }
  }
  const check = checkPatchFor({ ...work, ...text, slug }, await deps.missingPhotoIds(text.body), { crownLocked: await deps.crownLocked?.(), personEntries: await deps.personEntries?.(work) });
  return { patch: { ...text, ...check, ...patch }, blocked: check.checkBlocked };
}

export async function publishNewsCore(slug: string, deps: PublishStoreDeps): Promise<{ outcome: PublishOutcome }> {
  const a = await deps.getArticle(slug);
  if (!a) return { outcome: "not-found" };
  if (a.status !== "draft" && a.status !== "archived") return { outcome: "not-draft" };
  const r = await translateAndCheck(slug, a, translationBase(a), deps);
  if (r === "translate-failed") return { outcome: r };
  const ok = await deps.commit(slug, a, r.patch, !r.blocked);
  if (!ok) return { outcome: "changed" };
  return { outcome: r.blocked ? "blocked" : "published" };
}

/**
 * [다시 발행] 앞 단계 — 글 고친 판이면 한국어 비교 · 번역 → 세 판 검사 칸을 고친 판에 적는다. 그 뒤 republishPlan 이
 * 고친 판의 checkBlocked(세 판)로 옮길지 정한다. 글 고친 판이 없거나 지면이 발행 상태가 아니면 nothing.
 */
export async function prepareRepublishCore(slug: string, deps: RepublishPrepDeps): Promise<"ready" | "nothing" | "translate-failed" | "changed"> {
  const { article, revision } = await deps.getBoth(slug);
  if (!article || article.status !== "published" || !revision || !hasTextRevision(revision)) return "nothing";
  const work = revisionWorkDoc(article, revision);
  const r = await translateAndCheck(slug, work, translationBase(article, revision), deps);
  if (r === "translate-failed") return r;
  return (await deps.writeRevision(slug, revision, r.patch)) ? "ready" : "changed";
}
