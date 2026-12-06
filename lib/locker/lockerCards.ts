/**
 * lockerCards — 라커룸 "내 크라운 카드" 줄의 순수 규칙(LOCKER-1 PR C · 지시서 §4-8 · 설계 2026-12-03).
 *
 * 카드 문서(crown_cards) → 줄에 놓을 값 · 카드 수 글자(en/es 1장 단수 — 대표 12-03) · 한국 시각 날짜 ·
 * 그림(세로 9:16 story — 시안 정본 · 대표 2026-12-04)을 그릴 CrownData. 대회 문서는 마감 · 숨김이면 팬이 못 읽으므로 제목은 카드에
 * 적힌 tournamentTitle 로, 캠페인 이름표만 대회 문서가 있을 때 쓴다(없으면 대회 id — campaignForTournament).
 */
import type { Contestant } from "@/lib/types/tournament";
import type { MessageKey } from "@/lib/i18n/messages";
import type { Lang } from "@/lib/cookieConsent";
import type { CrownData, FormatKey } from "@/lib/crown/formats";
import { toCrownData } from "@/lib/crown/championLoader";
import { toMs } from "@/lib/news/articleRecord";

/** 한 번에 읽는 장수 — 줄 끝에 닿으면 다음 장수만큼 더. */
export const LOCKER_CARDS_PAGE = 24;

/** 카드 줄 · 크게 보는 창의 그림 모양 — 세로 9:16 스토리형(시안 정본 · 대표 눈검사 2026-12-04). */
export const LOCKER_CARD_FORMAT: FormatKey = "story";

export interface LockerCard {
  id: string;
  tournamentId: string;
  championContestantId: string;
  tournamentTitle: string;
  /** 대회 카테고리 id(KPOP · CREATOR). 없으면 null. */
  category: string | null;
  createdAtMs: number | null;
  /** 일련번호 표시 글 "No. 26N-0000002"(CARD-NO-1 · 서버가 매김). 아직 없으면 빈 글 — 번호 자리를 비운다. */
  serialLabel: string;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export function toLockerCard(id: string, data: Record<string, unknown>): LockerCard | null {
  const tournamentId = str(data.tournamentId);
  const championContestantId = str(data.championContestantId);
  if (!tournamentId || !championContestantId) return null;
  return {
    id,
    tournamentId,
    championContestantId,
    tournamentTitle: str(data.tournamentTitle),
    category: str(data.tournamentCategory) || null,
    createdAtMs: toMs(data.createdAt),
    serialLabel: str(data.serialLabel),
  };
}

/** 카드 수 글자 키 — 1장이면 단수(en "1 card" · es "1 tarjeta"), 그 밖은 복수. 한국어는 둘 다 "{n}장". */
export function cardCountKey(n: number): MessageKey {
  return n === 1 ? "locker.cards.count.one" : "locker.cards.count.other";
}

const kst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });

/** 카드 만든 날(한국 시각) "2026.11.24". 시각이 없으면 빈 글. */
export function formatCardDate(ms: number | null): string {
  if (ms == null || !Number.isFinite(ms)) return "";
  return kst.format(new Date(ms)).replace(/-/g, ".");
}

export function lockerCardData(
  card: LockerCard,
  champion: Pick<Contestant, "name" | "nameI18n" | "media"> | null,
  tournament: { campaignSlug?: string } | null,
  lang: Lang,
): CrownData {
  return toCrownData(
    champion ?? { name: "" },
    { id: card.tournamentId, title: card.tournamentTitle, campaignSlug: tournament?.campaignSlug },
    lang,
  );
}
