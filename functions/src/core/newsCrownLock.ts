/**
 * newsCrownLock — NEWS-15 나(대표 2027-01-01): 기사에서 크라운 카드를 말하지 않는다. 두 조건이 모두 차면 자동으로 풀린다. 순수 모듈.
 *
 *   ① 최근 30일에 로그인한 계정(익명 제외)이 1,000명을 넘고 ② 공개 대회(시험 · 숨김 제외 · 마감 포함)가 100개를 넘을 때.
 *   하루 한 번 센다(scheduleNewsAutoQueue) · 한 번 풀리면 다시 잠그지 않는다 · 손으로 켜고 끄는 스위치는 없다.
 * 잠긴 동안 = 모든 기사 지시문에 금지 줄(withCrownBan) + 생성 뒤 · 발행 전 검사 빨강(crown_card).
 * 사실표의 크라운 카드 줄은 그대로 둔다 — 서비스 지식이지 기사에 쓰라는 뜻이 아니다. SNS · 메일 · 사이트 화면은 대상이 아니다.
 */
import { isTestTournament } from "../_news/e2eLeftovers";
import type { NewsPolicyLine } from "./tioKnowledge";

/** 서버만 읽고 쓴다(firestore.rules). */
export const CROWN_LOCK_DOC = "config/newsCrownLock";
/** 이 수를 **넘어야** 한다. */
export const CROWN_LOCK_FANS = 1000;
export const CROWN_LOCK_TOURNAMENTS = 100;
const WINDOW_MS = 30 * 86_400_000;

export interface CrownLock {
  locked: boolean;
  fans: number;
  tournaments: number;
  /** 풀린 시각(ms) — 잠긴 동안 null. */
  unlockedAt: number | null;
  countedAt: number | null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** 문서 → 상태. 풀림은 locked:false 와 풀린 시각이 둘 다 있을 때만 — 없거나 깨졌으면 잠김. */
export function crownLockFrom(d: unknown): CrownLock {
  const x = (d ?? {}) as Record<string, unknown>;
  const at = num(x.unlockedAt);
  const open = x.locked === false && at !== null;
  return { locked: !open, fans: num(x.fans) ?? 0, tournaments: num(x.tournaments) ?? 0, unlockedAt: open ? at : null, countedAt: num(x.countedAt) };
}

export function nextCrownLock(prev: CrownLock, count: { fans: number; tournaments: number }, nowMs: number): CrownLock {
  const open = !prev.locked || (count.fans > CROWN_LOCK_FANS && count.tournaments > CROWN_LOCK_TOURNAMENTS);
  return { locked: !open, ...count, unlockedAt: open ? (prev.unlockedAt ?? nowMs) : null, countedAt: nowMs };
}

export interface AuthUserLike {
  providerData?: readonly unknown[];
  metadata?: { lastSignInTime?: string | null };
}
/** 최근 30일에 로그인한 계정 — 로그인 수단이 없는 계정(익명)은 세지 않는다. */
export function countSignedInFans(users: readonly AuthUserLike[], nowMs: number): number {
  return users.filter((u) => (u.providerData?.length ?? 0) > 0 && Date.parse(u.metadata?.lastSignInTime ?? "") >= nowMs - WINDOW_MS).length;
}

/** 공개 대회 — 마감해도 status 는 active 그대로다(숨김 hidden · 임시 저장 draft 는 빠진다). */
export function countPublicTournaments(docs: readonly Record<string, unknown>[]): number {
  return docs.filter((d) => d.status === "active" && !isTestTournament(d)).length;
}

export const CROWN_CARD_BAN_LINE =
  "지금은 기사에 크라운 카드(Crown Card · Tarjeta Crown)를 쓰지 않는다 — 제목 · 부제 · 본문 · 그림 글자 모두, 세 언어 모두. 사실표에 나와도 기사에는 쓰지 않는다. 마무리(closer)는 크라운 카드 대신 팬과 엔트리의 이야기로 닫는다.";

/** 지시문 맨 끝 줄(buildTioPrompt) — 사실표가 크라운 카드를 설명하고 있어, 가운데의 금지 줄만으로는 마무리에서 되살아났다. */
export const CROWN_CARD_LAST_CHECK =
  "내보내기 전 마지막 확인: 제목부터 마지막 마무리 블록까지 '크라운 카드' · 'Crown Card' · 'Tarjeta Crown'이 한 번도 없어야 한다. 카드가 만들어졌다 · 카드를 공유한다는 문장도 쓰지 않는다. 있으면 그 문장을 팬과 엔트리의 이야기로 바꿔 쓴다.";

/** 편집 방침 줄 맨 앞에 금지 줄 — 초안 · 외신 · 사설 · 기획 · 다시 쓰기 · 다시 적용이 모두 이 줄들을 받는다. */
export function withCrownBan(lines: readonly NewsPolicyLine[], locked: boolean): NewsPolicyLine[] {
  return locked ? [{ text: CROWN_CARD_BAN_LINE, reason: "NEWS-15 · 대표 2027-01-01", addedAt: "2027-01-01", group: "ban" }, ...lines] : [...lines];
}

/** "크라운" 한 낱말 · "마감과 최종 크라운" · Crown Score 는 걸리지 않는다. */
const CROWN_CARD = /크라운\s*-?\s*카드|crown[\s-]*cards?|tarjetas?\s*(?:de\s+(?:la\s+)?)?-?\s*(?:crown|corona)/giu;
export function findCrownCard(text: string): string[] {
  return [...new Set([...(text ?? "").matchAll(CROWN_CARD)].map((m) => m[0]))];
}
