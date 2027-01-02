/**
 * newsPlanning — 사설 · 기획 대화(NEWS-3 PR 3b · 결정 R · 대표 2026-11-30). 관리자만. 화면(폼 · 대화 창)은 A줄 newsdesk 탭.
 *
 *   startNewsPlanning { kind: "editorial" | "feature", category, tournamentIds: string[](0~5), brief } → { id }
 *   sendNewsPlanningMessage { id, text } → { reply, messages }   — TIO 답(Haiku 5.5 · 우리 데이터만 · 바깥 검색 없음)
 *   draftFromNewsPlanning { id } → { slug }                     — 대화 + 폼 → 초안 1건(template editorial|feature · origin manual_planned)
 *     · NEWS-4 PR 4a(원장 D-137) — 하루 자동 초안 한도에 센다. 자리가 없으면 { slug: null, queued: true } — 대화는 status "queued" 로
 *       대기 줄 맨 끝(가치 순서 마지막)에 서고, 다음 날 대기 줄 크론이 만든다.
 *   거절 invalid-argument / failed-precondition details.code = bad-kind | brief-required | brief-too-long | too-many-tournaments |
 *        daily-limit | text-required | text-too-long | message-limit | already-drafted · not-found
 * 상한: 대화 한 건에 대표 메시지 20개 · 하루(KST) 대화 5건 · 초안은 대화 한 건에 1번.
 * 기록 news_planning/{id} — 관리자만 읽는다 · 쓰기는 이 콜러블(admin SDK)만(firestore.rules).
 */
import Anthropic from "@anthropic-ai/sdk";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { kstDate } from "./core/voteRecord";
import { NEWS_AUDIT_MODEL, NEWS_AUDIT_THINKING } from "./core/models";
import { buildResultDigest, rankingRowFromCache, runsTotalFromCache } from "./core/newsDigestCore";
import { evidenceLines } from "./core/newsPrompts";
import {
  PLANNING_COLLECTION,
  PLANNING_USAGE_COLLECTION,
  buildPlanningSystem,
  planPlanningMessage,
  planPlanningStart,
  runPlanningDraft,
  type PlanningDoc,
} from "./core/newsPlanningCore";
import { articlePersonEntries, makeNewsCreateMessage, newNewsSlug, kstStamp, loadCrownLocked, loadNewsPolicyLines, writeNewsDraft } from "./newsShared";
import { chartKoTable } from "./newsKoNames";
import { koTableLines, type KoTable } from "./core/newsKoTable";
import { autoDraftGate } from "./newsAutoStore";
import type { AutoGate } from "./core/newsAutoQuota";

const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_API_KEY");
const CHAT_MAX_TOKENS = 1500;
const opts = { secrets: [ANTHROPIC_API_KEY, "BRAVE_SEARCH_API_KEY", "ADMIN_UID"], cors: ALLOWED_ORIGINS, timeoutSeconds: 120 };

function fail(code: string): never {
  if (code === "not-found") throw new HttpsError("not-found", "대화를 찾을 수 없습니다.", { code });
  const pre = ["daily-limit", "message-limit", "already-drafted"];
  throw new HttpsError(pre.includes(code) ? "failed-precondition" : "invalid-argument", "처리할 수 없습니다.", { code });
}

/** 고른 대회들의 근거 데이터(대회 제목 · 차트 윗자리 · 정본 이름) — 우리 데이터만. */
async function planningData(ids: string[], createMessage: (prompt: string) => Promise<string>): Promise<{ data: string } & KoTable> {
  const table = await chartKoTable(ids, createMessage).catch((e) => {
    logger.error("news planning: korean names failed", e);
    return { names: [], koMissing: [] } as KoTable;
  });
  const parts: string[] = [];
  for (const id of ids) {
    const [t, c] = await Promise.all([adminDb.collection("tournaments").doc(id).get(), adminDb.collection("ranking_cache").doc(id).get()]);
    if (!t.exists) continue;
    const td = t.data()!;
    const meta = { id, title: String(td.title ?? ""), category: String(td.category ?? ""), totalContestants: Number(td.totalContestants ?? 48) };
    const rows = ((c.data()?.rankings ?? []) as Record<string, unknown>[]).map(rankingRowFromCache);
    const digest = buildResultDigest({ meta, rankings: rows, asOf: kstStamp(Date.now()), runsTotal: runsTotalFromCache(c.data()) });
    parts.push(`[대회 "${meta.title}"]\n${evidenceLines(digest)}`);
  }
  return { data: [parts.join("\n\n"), ...koTableLines(table)].join("\n").trim(), ...table };
}

/** NEWS-16 — 대회 하나를 골랐고 그 엔트리가 사람일 때만(초안에 이어지는 대회와 같은 조건). */
const planningPersonEntries = (doc: PlanningDoc) => articlePersonEntries({ tournamentId: doc.tournamentIds.length === 1 ? doc.tournamentIds[0] : undefined });

async function loadConv(id: unknown): Promise<{ ref: FirebaseFirestore.DocumentReference; doc: PlanningDoc }> {
  if (typeof id !== "string" || !id || id.includes("/")) fail("bad-shape");
  const ref = adminDb.collection(PLANNING_COLLECTION).doc(id as string);
  const snap = await ref.get();
  if (!snap.exists) fail("not-found");
  return { ref, doc: snap.data() as PlanningDoc };
}

export const startNewsPlanning = onCall(opts, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const usage = adminDb.collection(PLANNING_USAGE_COLLECTION).doc(kstDate());
  const ref = adminDb.collection(PLANNING_COLLECTION).doc();
  await adminDb.runTransaction(async (tx) => {
    const n = Number((await tx.get(usage)).get("count") ?? 0);
    const plan = planPlanningStart(req.data, req.auth!.uid, Date.now(), n);
    if (!plan.ok) fail(plan.code);
    tx.set(ref, plan.doc);
    tx.set(usage, { count: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  });
  return { id: ref.id };
});

export const sendNewsPlanningMessage = onCall(opts, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const d = (req.data ?? {}) as { id?: unknown; text?: unknown };
  const { ref, doc } = await loadConv(d.id);
  const ok = planPlanningMessage(doc, d.text);
  if (!ok.ok) fail(ok.code);
  const history = [...doc.messages, { role: "user" as const, text: ok.text }];
  const anthropic = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value() });
  const resp = await anthropic.messages.create({
    model: NEWS_AUDIT_MODEL,
    max_tokens: CHAT_MAX_TOKENS,
    thinking: NEWS_AUDIT_THINKING,
    system: buildPlanningSystem(doc, (await planningData(doc.tournamentIds, makeNewsCreateMessage(ANTHROPIC_API_KEY.value()))).data, await loadCrownLocked(), await planningPersonEntries(doc)),
    messages: history.map((m) => ({ role: m.role, content: m.text })),
  });
  logger.info("news planning usage", { model: NEWS_AUDIT_MODEL, input: resp.usage?.input_tokens, output: resp.usage?.output_tokens });
  const block = resp.content.find((b) => b.type === "text");
  const reply = block && block.type === "text" ? block.text : "";
  const now = Date.now();
  const messages = [...doc.messages, { role: "user" as const, text: ok.text, at: now }, { role: "assistant" as const, text: reply, at: now }];
  await ref.update({ messages });
  return { reply, messages };
});

/**
 * 대화 한 건 → 초안. 콜러블과 대기 줄 크론이 함께 쓴다. 문(gate)이 닫히면 대화를 "queued" 로 두고 만들지 않는다.
 * 돌려주는 값: written(slug) · deferred · gone(대화가 없거나 이미 초안이 됨).
 */
export async function draftPlanningById(
  id: string,
  apiKey: string,
  gate: AutoGate,
): Promise<{ outcome: "written"; slug: string } | { outcome: "deferred" | "gone" }> {
  const ref = adminDb.collection(PLANNING_COLLECTION).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { outcome: "gone" };
  const doc = snap.data() as PlanningDoc;
  if (doc.status === "drafted") return { outcome: "gone" };
  if (!(await gate({ kind: doc.kind, planningId: id }))) {
    await ref.update({ status: "queued" });
    return { outcome: "deferred" };
  }
  const slug = newNewsSlug(kstDate());
  const createMessage = makeNewsCreateMessage(apiKey);
  const draft = await runPlanningDraft(doc, {
    slug,
    ...(await planningData(doc.tournamentIds, createMessage)),
    crownLocked: await loadCrownLocked(),
    personEntries: await planningPersonEntries(doc),
    policyLines: await loadNewsPolicyLines(),
    createMessage,
    logError: (m, e) => logger.error(m, e),
  });
  await writeNewsDraft(draft);
  await ref.update({ status: "drafted", draftSlug: slug });
  return { outcome: "written", slug };
}

export const draftFromNewsPlanning = onCall({ ...opts, timeoutSeconds: 180 }, async (req): Promise<{ slug: string | null; queued?: true }> => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const { ref, doc } = await loadConv((req.data as { id?: unknown } | null)?.id);
  if (doc.status === "drafted") fail("already-drafted");
  // 이미 대기 줄에 선 대화를 또 누르면 그대로 "줄에 있음"(자리를 다시 두드리지 않는다).
  if (doc.status === "queued") return { slug: null, queued: true };
  const r = await draftPlanningById(ref.id, ANTHROPIC_API_KEY.value(), autoDraftGate);
  if (r.outcome === "written") return { slug: r.slug };
  if (r.outcome === "deferred") return { slug: null, queued: true };
  return fail("already-drafted");
});
