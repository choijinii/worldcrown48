/**
 * articleRecord — the client/server-neutral shape of a `news` doc (timestamps
 * flattened to ms) + its pure decoder. Kept free of "use client" and of any
 * firebase import so BOTH the client data layer (newsClient) and the server
 * metadata fetch (newsServer) can map a Firestore snapshot the same way.
 */
import {
  emptyLocalizedText,
  emptyLocalizedBlocks,
  isValidArticlePhoto,
  type ArticleDoc,
  type ArticleCheckWarning,
  type ArticleSource,
  type ArticleStatus,
  type ArticleTemplate,
  type Lang,
  type LocalizedText,
  type LocalizedBlocks,
} from "./articleDoc";

/** NEWS-3 결정 Q(D-126) — 노랑(확인 필요) 한 줄. 서버만 쓴다(functions/src/core/newsProofCore.ts ProofItem 과 같은 모양). */
export interface ArticleProofItem {
  id: string;
  lang: Lang;
  /** "title" · "subhead" · "body.N" */
  field: string;
  original: string;
  suggestion: string;
  reason: string;
  /** NEWS-15 — 이름 노랑: 영어 이름 · 한글 이름(빈칸 = 확인하지 못함). 화면이 이 칸으로 그 언어 문구를 만든다. */
  name?: { en: string; ko: string };
  state: "open" | "fixed" | "kept";
}

function toProofItems(v: unknown): ArticleProofItem[] {
  if (!Array.isArray(v)) return [];
  const str = (x: unknown): x is string => typeof x === "string";
  return v.filter((i): i is ArticleProofItem => {
    const o = (i ?? {}) as Record<string, unknown>;
    return (
      typeof i === "object" && i !== null &&
      str(o.id) && str(o.field) && str(o.original) && str(o.suggestion) &&
      (o.lang === "ko" || o.lang === "en" || o.lang === "es") &&
      (o.state === "open" || o.state === "fixed" || o.state === "kept")
    );
  }).map((i) => ({ ...i, reason: typeof i.reason === "string" ? i.reason : "" }));
}

export interface ArticleRecord
  extends Omit<ArticleDoc, "createdAt" | "publishedAt" | "checkWarnings" | "clearedWarnings" | "sources" | "rewriteCount" | "revisedAt" | "templateApplyCount"> {
  createdAtMs: number | null;
  publishedAtMs: number | null;
  checkWarnings: ArticleCheckWarning[];
  clearedWarnings: NonNullable<ArticleDoc["clearedWarnings"]>;
  sources: ArticleSource[];
  rewriteCount: number;
  templateApplyCount: number;
  /** PRESS-1 PR 3 — [다시 발행]으로 고친 판이 나간 시각. 없으면 null(줄을 그리지 않는다). */
  revisedAtMs: number | null;
  /** D-126 노랑 목록(남음 · 고침 · 그대로 둠). 옛 기사에는 없다 → 빈 목록. */
  proofItems: ArticleProofItem[];
  /** D-126 — 남은 노랑이 있으면 true(서버만 씀) → 발행 · 다시 발행 불가. */
  proofBlocked?: boolean;
}

export function toMs(v: unknown): number | null {
  return v && typeof (v as { toMillis?: () => number }).toMillis === "function"
    ? (v as { toMillis: () => number }).toMillis()
    : null;
}

/** Decode a raw `news` doc into an ArticleRecord (defensive defaults throughout). */
export function toArticleRecord(
  id: string,
  data: Record<string, unknown>,
): ArticleRecord {
  return {
    slug: String(data.slug ?? id),
    template: data.template as ArticleTemplate,
    status: data.status as ArticleStatus,
    title: (data.title as LocalizedText) ?? emptyLocalizedText(),
    subhead: (data.subhead as LocalizedText) ?? emptyLocalizedText(),
    body: (data.body as LocalizedBlocks) ?? emptyLocalizedBlocks(),
    evidence: (data.evidence as ArticleDoc["evidence"]) ?? { asOf: "", stats: [] },
    origin: data.origin as ArticleDoc["origin"],
    tournamentId: data.tournamentId as string | undefined,
    // PRESS-1 PR 2a — 외신 기사의 분야 칸(분류 표시 "{분야} · WORLD PRESS"). 옛 기사에는 없다.
    category: typeof data.category === "string" && data.category ? (data.category as ArticleDoc["category"]) : undefined,
    createdAtMs: toMs(data.createdAt),
    publishedAtMs: toMs(data.publishedAt),
    // PRESS-1 PR 2-2 — 편집기가 읽는 칸(검사 · 출처 · 다시 쓰기). 옛 기사에는 없으므로 안전한 기본값.
    checkWarnings: Array.isArray(data.checkWarnings) ? (data.checkWarnings as ArticleCheckWarning[]) : [],
    checkedText: data.checkedText && typeof data.checkedText === "object" ? (data.checkedText as ArticleDoc["checkedText"]) : undefined,
    checkBlocked: typeof data.checkBlocked === "boolean" ? data.checkBlocked : undefined,
    clearedWarnings: Array.isArray(data.clearedWarnings) ? (data.clearedWarnings as ArticleRecord["clearedWarnings"]) : [],
    sources: Array.isArray(data.sources) ? (data.sources as ArticleSource[]) : [],
    rewriteCount: typeof data.rewriteCount === "number" ? data.rewriteCount : 0,
    photoKeyword: typeof data.photoKeyword === "string" ? data.photoKeyword : undefined,
    // PRESS-1 PR 3 — 기사 사진(모양이 틀리면 버린다 · 옛 기사에는 없다) · 고친 시각.
    photo: isValidArticlePhoto(data.photo) ? data.photo : undefined,
    revisedAtMs: toMs(data.revisedAt),
    proofItems: toProofItems(data.proofItems),
    proofBlocked: typeof data.proofBlocked === "boolean" ? data.proofBlocked : undefined,
    // NEWS-4 PR 4a · 4b — [템플릿 다시 적용] 횟수(옛 초안 0) · 다시 쓰기의 TIO 답(다시 쓴 초안에만).
    templateApplyCount: typeof data.templateApplyCount === "number" ? data.templateApplyCount : 0,
    rewriteReply: typeof data.rewriteReply === "string" && data.rewriteReply.trim() ? data.rewriteReply : undefined,
  };
}
