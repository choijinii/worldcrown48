/**
 * newsShared — non-pure helpers shared by the ND-1 callable/triggers/cron (the
 * Anthropic client + slug minting + KST label). Kept out of core/ because these
 * touch the SDK + crypto; the tested decisions live in core/news*.
 */
import Anthropic from "@anthropic-ai/sdk";
import * as crypto from "node:crypto";
import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { HAIKU_MODEL } from "./core/models";
import { buildSlug, type ArticleDoc } from "./_news/articleDoc";
import type { ExistingDraftKey } from "./core/newsDraftAssembly";
import { NEWS_POLICY_DOC, policyLinesFromDoc } from "./core/newsPolicyCore";
import type { NewsPolicyLine } from "./core/tioKnowledge";
import { withCrownBan } from "./core/newsCrownLock";
import { readCrownLock } from "./core/newsCrownLockStore";
import { loadPersonEntries } from "./core/newsPersonEntries";
import { NEWS_TOPICS_DOC, topicsFrom, type NewsTopics } from "./core/newsSettingsCore";

const NEWS_MAX_TOKENS = 2048;

/** A createMessage bound to a Haiku call — the injected dep for the pipeline. */
export function makeNewsCreateMessage(
  apiKey: string,
): (prompt: string) => Promise<string> {
  const anthropic = new Anthropic({ apiKey });
  return async (prompt: string): Promise<string> => {
    const resp = await anthropic.messages.create({
      model: HAIKU_MODEL,
      max_tokens: NEWS_MAX_TOKENS,
      messages: [{ role: "user", content: prompt }],
    });
    const block = resp.content[0];
    return block && block.type === "text" ? block.text : "";
  };
}

/** {YYYYMMDD}-{6 hex}. hex ⊂ base36, so buildSlug validates it. */
export function newNewsSlug(kstDay: string): string {
  const token = crypto.randomBytes(3).toString("hex"); // 6 chars, 0-9a-f
  return buildSlug({ dateYYYYMMDD: kstDay, token });
}

const kstStampFmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Epoch ms → "YYYY-MM-DD HH:mm KST" (the AI-Report DATA {기준시각} label). */
export function kstStamp(ms: number): string {
  // sv-SE yields "YYYY-MM-DD HH:mm".
  return `${kstStampFmt.format(new Date(ms))} KST`;
}

/**
 * Existing (origin, tournamentId) keys for one Tournament — feeds newsDraftExists
 * for trigger idempotency. Uses a single-field tournamentId equality (auto-indexed,
 * no composite index needed); origin is compared in memory.
 */
export async function existingDraftKeys(
  tournamentId: string,
): Promise<ExistingDraftKey[]> {
  const snap = await adminDb
    .collection("news")
    .where("tournamentId", "==", tournamentId)
    .get();
  return snap.docs.map((d) => ({
    origin: String(d.data().origin ?? ""),
    tournamentId: String(d.data().tournamentId ?? ""),
  }));
}

/** Persist a draft under its slug doc id, stamping createdAt server-side. */
export async function writeNewsDraft(
  draft: Omit<ArticleDoc, "createdAt">,
): Promise<void> {
  await adminDb
    .collection("news")
    .doc(draft.slug)
    .set({ ...draft, createdAt: FieldValue.serverTimestamp() });
}

/** NEWS-15 나 — 크라운 카드 언급 잠금. 읽지 못하면 잠김. */
export async function loadCrownLocked(): Promise<boolean> {
  try {
    return (await readCrownLock(adminDb)).locked;
  } catch (e) {
    logger.error("news crown lock read failed — treating as locked", e);
    return true;
  }
}

/** NEWS-16 — 기사에 이어진 대회의 엔트리가 사람인가(대회가 없거나 읽지 못하면 아니다). */
export const articlePersonEntries = (article: { tournamentId?: unknown }): Promise<boolean> =>
  loadPersonEntries(adminDb, article, (m, e) => logger.error(m, e));

/**
 * NEWS-1 4층 — config/newsPolicy 의 줄(모양이 틀린 줄은 버린다). 문서가 없으면 빈 목록.
 * NEWS-15 — 잠긴 동안 크라운 카드 금지 줄이 맨 앞에 붙는다: 모든 지시문이 이 함수의 줄을 받는다. 방침을 못 읽어도 금지 줄은 남는다.
 */
export async function loadNewsPolicyLines(): Promise<NewsPolicyLine[]> {
  const [locked, lines] = await Promise.all([
    loadCrownLocked(),
    adminDb.doc(NEWS_POLICY_DOC).get().then((s) => (s.exists ? policyLinesFromDoc(s.data()) : [])).catch((e) => {
      logger.error("news policy read failed — drafting without policy lines", e);
      return [] as NewsPolicyLine[];
    }),
  ]);
  return withCrownBan(lines, locked);
}

/** NEWS-3 결정 S — 기사거리 켬 · 끔(config/newsTopics · 없으면 모두 켬). */
export async function loadNewsTopics(): Promise<NewsTopics> {
  return topicsFrom((await adminDb.doc(NEWS_TOPICS_DOC).get()).data());
}
