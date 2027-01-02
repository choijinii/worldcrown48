/**
 * newsPlanningCore — 결정 R(대표 2026-11-30 · NEWS-3 PR 3b): 사설 · 기획은 대화로 기획한 뒤 만든다. 순수 모듈.
 *
 *   news_planning/{id} = { kind: "editorial" | "feature", category, tournamentIds[], brief, messages[{ role, text, at? }],
 *                          status: "open" | "drafted", draftSlug?, createdBy, createdAt }
 *   대화 = 대표 ↔ TIO 여러 번(우리 데이터만 · 바깥 검색 없음) · [초안 만들기] = 대화 기록 + 폼 → 1~4층 + 사설 · 기획 장 → 초안 1건.
 *   상한: 대화 한 건에 대표 메시지 20개 · 하루(KST) 대화 5건 · 초안은 대화 한 건에 1번.
 * 사설 · 기획 자동 초안 길은 없다(주간 칼럼 자동도 없음 · 옛 손 생성 콜러블은 NEWS-4 PR 4b 에서 없앴다).
 */
import type { KoTable } from "./newsKoTable";
import { withCrownBan } from "./newsCrownLock";
import type { ArticleDoc } from "../_news/articleDoc";
import { assembleLocalizedDraft } from "./newsDraftPipeline";
import { PERSON_COUNT_LINE } from "./newsPersonEntries";
import { TIO_FACT_SHEET, TIO_STYLE_SKILL, buildTioPrompt, type NewsPolicyLine } from "./tioKnowledge";

export const PLANNING_COLLECTION = "news_planning";
export const PLANNING_USAGE_COLLECTION = "news_planning_usage";
export const PLANNING_MAX_MESSAGES = 20;
export const PLANNING_DAILY_LIMIT = 5;
const MAX_TOURNAMENTS = 5;
const MAX_BRIEF = 2000;
const MAX_MESSAGE = 2000;

export type PlanningKind = "editorial" | "feature";
export interface PlanningMessage {
  role: "user" | "assistant";
  text: string;
  at?: number;
}
export interface PlanningDoc {
  kind: PlanningKind;
  category: string;
  tournamentIds: string[];
  brief: string;
  messages: PlanningMessage[];
  /** queued = [초안 만들기]를 눌렀지만 하루 자동 초안 한도가 차 대기 줄에 섬(NEWS-4 PR 4a · 원장 D-137). */
  status: "open" | "drafted" | "queued";
  draftSlug?: string;
  createdBy: string;
  createdAt: number;
}

export type PlanningCode =
  | "bad-shape" | "bad-kind" | "brief-required" | "brief-too-long" | "too-many-tournaments" | "daily-limit"
  | "text-required" | "text-too-long" | "message-limit" | "already-drafted";

export function planPlanningStart(input: unknown, uid: string, nowMs: number, todayCount: number):
  { ok: true; doc: PlanningDoc } | { ok: false; code: PlanningCode } {
  if (!input || typeof input !== "object") return { ok: false, code: "bad-shape" };
  const o = input as Record<string, unknown>;
  if (o.kind !== "editorial" && o.kind !== "feature") return { ok: false, code: "bad-kind" };
  const brief = typeof o.brief === "string" ? o.brief.trim() : "";
  if (!brief) return { ok: false, code: "brief-required" };
  if ([...brief].length > MAX_BRIEF) return { ok: false, code: "brief-too-long" };
  const ids = Array.isArray(o.tournamentIds) ? [...new Set(o.tournamentIds.filter((x): x is string => typeof x === "string" && x.length > 0 && !x.includes("/")))] : [];
  if (ids.length > MAX_TOURNAMENTS) return { ok: false, code: "too-many-tournaments" };
  if (todayCount >= PLANNING_DAILY_LIMIT) return { ok: false, code: "daily-limit" };
  const category = typeof o.category === "string" ? o.category.trim() : "";
  return { ok: true, doc: { kind: o.kind, category, tournamentIds: ids, brief, messages: [], status: "open", createdBy: uid, createdAt: nowMs } };
}

export function planPlanningMessage(doc: Pick<PlanningDoc, "messages" | "status">, text: unknown): { ok: true; text: string } | { ok: false; code: PlanningCode } {
  if (doc.status === "drafted") return { ok: false, code: "already-drafted" };
  const t = typeof text === "string" ? text.trim() : "";
  if (!t) return { ok: false, code: "text-required" };
  if ([...t].length > MAX_MESSAGE) return { ok: false, code: "text-too-long" };
  if (doc.messages.filter((m) => m.role === "user").length >= PLANNING_MAX_MESSAGES) return { ok: false, code: "message-limit" };
  return { ok: true, text: t };
}

const KIND_KO: Record<PlanningKind, string> = { editorial: "사설", feature: "기획" };

/** 대화용 TIO 지시(system) — 1 · 2층 + 기획 역할 + 폼 + 우리 데이터. */
export function buildPlanningSystem(doc: PlanningDoc, data: string, crownLocked = true, personEntries = false): string {
  return [
    TIO_FACT_SHEET,
    "",
    TIO_STYLE_SKILL,
    "",
    `[기획 대화] 당신은 WorldCrown48 뉴스룸의 TIO 다. 대표와 ${KIND_KO[doc.kind]} 기사를 기획한다.`,
    "할 일: 대표의 방향을 듣고, 아래 근거 데이터로 뒷받침되는지 확인하고, 기사 구성(훅 · 가운데 · 킥 · 클로저)을 제안한다.",
    "우리 데이터(아래 근거 데이터)만 쓴다. 바깥 검색을 하지 않는다. 데이터에 없는 숫자를 만들지 않는다 — 없으면 없다고 말한다.",
    "답은 짧게(한국어 · 문단 몇 개). 아직 기사를 쓰지 않는다 — 기사는 대표가 [초안 만들기]를 누르면 쓴다.",
    ...withCrownBan([], crownLocked).map((l) => l.text),
    ...(personEntries ? [PERSON_COUNT_LINE] : []),
    "",
    `폼 — 종류: ${KIND_KO[doc.kind]} · 분야: ${doc.category || "(없음)"} · 주제와 방향: ${doc.brief}`,
    "",
    data || "근거 데이터: (대회를 고르지 않았다)",
  ].join("\n");
}

function transcript(doc: PlanningDoc): string {
  return doc.messages.map((m) => `${m.role === "user" ? "대표" : "TIO"}: ${m.text}`).join("\n");
}

/** [초안 만들기] — 대화 기록 + 폼 → 1~4층 + 사설 · 기획 장 → 초안 1건(생성 뒤 검사 그대로 · status draft). */
export async function runPlanningDraft(
  doc: PlanningDoc,
  deps: { slug: string; data: string; policyLines: readonly NewsPolicyLine[]; createMessage: (prompt: string) => Promise<string>; logError?: (m: string, e: unknown) => void } & Partial<KoTable> & { crownLocked?: boolean; personEntries?: boolean },
): Promise<Omit<ArticleDoc, "createdAt">> {
  if (doc.status === "drafted") throw new Error("already-drafted");
  const prompt = buildTioPrompt({
    kind: doc.kind,
    task: [`[${KIND_KO[doc.kind]}] 주제와 방향: ${doc.brief}`, "", "[대표와 TIO 의 기획 대화 — 여기서 정한 구성과 방향을 따른다]", transcript(doc) || "(대화 없음 — 폼만으로 쓴다)"].join("\n"),
    policyLines: deps.policyLines,
    data: deps.data || "근거 데이터: (대회를 고르지 않았다)",
    personEntries: deps.personEntries,
  });
  return assembleLocalizedDraft(
    { slug: deps.slug, template: doc.kind, origin: "manual_planned", sourceLang: "ko", prompt, evidence: { asOf: "", stats: [] }, names: deps.names, koMissing: deps.koMissing, crownLocked: deps.crownLocked, personEntries: deps.personEntries, ...(doc.tournamentIds.length === 1 ? { tournamentId: doc.tournamentIds[0] } : {}) },
    { createMessage: deps.createMessage, logError: deps.logError },
  );
}
