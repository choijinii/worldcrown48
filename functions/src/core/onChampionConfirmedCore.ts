/**
 * onChampionConfirmedCore — pure transition guard for the Crown Card trigger
 * (handoff §3, 부록 D, ADR-0005).
 *
 * The trigger fires on every roundProgress write. A Crown Card must be generated
 * exactly once, on the false→true edge of `complete`, and only when the doc
 * carries a real Champion (championId + userId + tournamentId). A redelivered
 * "already complete" event (before.complete === true) must be a no-op — that,
 * plus the crown_cards existence check in the trigger, gives idempotency.
 */
import type { CrownData } from "../_crown/formats";
import { crownCardName } from "../_crown/cardName";
import { campaignForTournament } from "../_crown/campaignSlugValidation";
import { isAnonymousAccount } from "./runCountCore";

const VICTORY_PATH = "48 → 24 → 12 → 6 → THE FINAL";
export interface RoundProgressData {
  /** RUN-1: 이 판의 회차. 옛 문서에는 없다 → 읽는 쪽에서 1로 본다. */
  runIndex?: number;
  userId?: string | null;
  tournamentId?: string | null;
  complete?: boolean;
  championId?: string | null;
}

export function shouldGenerateCrownCard(
  before: RoundProgressData | undefined,
  after: RoundProgressData | undefined,
): boolean {
  if (!after) return false;
  // Only the false→true edge — never a redelivered already-complete event.
  if (before?.complete === true) return false;
  if (after.complete !== true) return false;
  // Must carry a real Champion + identity.
  return Boolean(after.championId && after.userId && after.tournamentId);
}

/**
 * CARD-NO-1 — 이 카드가 일련번호를 받는 계정의 것인가. 로그인 수단이 있는 계정만 번호를 받는다.
 * 익명 계정(게스트 판) · 없는 계정은 번호 없음. 계정 조회가 실패해도 번호 없이 카드는 저장한다 —
 * 그런 카드는 지난 카드 채우기 스크립트가 나중에 채운다.
 */
export function isNumberedAccount(
  lookup: { ok: true; user: { providerData?: readonly unknown[] } | null } | { ok: false },
): boolean {
  return lookup.ok && !isAnonymousAccount(lookup.user);
}

/**
 * 서버가 그리는 카드 그림의 입력. 카드 안 이름은 화면 카드와 같은 crownCardName —
 * 언어와 상관없이 영어, 없으면 한글 (NAME-I18N-1 · 원장 D-62). `campaign` 은 그림에 그리지
 * 않지만 CrownData 가 요구한다 — 값 규칙은 클라이언트와 같은 함수(UTM_RULES v1.0 §1).
 */
export function crownPngInput(args: {
  tournamentId: string;
  tournament: { title?: unknown; campaignSlug?: unknown };
  contestant: { name?: unknown; nameI18n?: unknown };
}): CrownData {
  const raw = (args.contestant.nameI18n ?? null) as { ko?: unknown; en?: unknown; es?: unknown } | null;
  const nameI18n = raw && typeof raw === "object" ? { en: typeof raw.en === "string" ? raw.en : "" } : null;
  const name = crownCardName({ name: String(args.contestant.name ?? ""), nameI18n });
  return {
    initial: name.trim() ? Array.from(name.trim())[0].toUpperCase() : "?",
    name,
    title: String(args.tournament.title ?? ""),
    url: "worldcrown48.com",
    path: VICTORY_PATH,
    campaign: campaignForTournament({
      id: args.tournamentId,
      campaignSlug: typeof args.tournament.campaignSlug === "string" ? args.tournament.campaignSlug : undefined,
    }),
  };
}

/**
 * IMAGE-1 (원장 D-77) — 공유 카드 사진 자리에 그릴 그림.
 *   그림 엔트리 → 그 그림(우리 Storage 대회 경로 — 대회 경로가 아닌 값은 믿지 않는다)
 *   영상 엔트리 → 유튜브 썸네일 주소 두 개(IMAGE-1 PR 3 · 무대 포스터와 같은 순서 — 가로 hq720 · 세로 oar2 → hqdefault)
 *   내린 엔트리(D-93) · 내려간 영상 · 없음 → null(이니셜)
 */
export type ChampionPhoto =
  | { kind: "storage"; storagePath: string; focusY: number }
  | { kind: "youtube"; urls: string[] };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export function championPhoto(contestant: { media?: unknown }, thumbBase = "https://i.ytimg.com"): ChampionPhoto | null {
  const media = contestant.media as
    | {
        image?: { storagePath?: unknown; focusY?: unknown };
        embed?: { videoId?: unknown; gone?: unknown; orientation?: unknown };
        takedown?: unknown;
      }
    | undefined;
  if (!media || media.takedown) return null;
  const image = media.image;
  const path = typeof image?.storagePath === "string" ? image.storagePath : "";
  if (/^entry-images\/tournaments\/[A-Za-z0-9]+\/\d{1,2}\.jpg$/.test(path)) {
    const f = typeof image?.focusY === "number" && Number.isFinite(image.focusY) ? image.focusY : 40;
    return { kind: "storage", storagePath: path, focusY: Math.min(100, Math.max(0, f)) };
  }
  const id = typeof media.embed?.videoId === "string" ? media.embed.videoId : "";
  if (VIDEO_ID.test(id) && media.embed?.gone !== true) {
    const primary = media.embed?.orientation === "portrait" ? "oar2.jpg" : "hq720.jpg";
    return { kind: "youtube", urls: [`${thumbBase}/vi/${id}/${primary}`, `${thumbBase}/vi/${id}/hqdefault.jpg`] };
  }
  return null;
}
