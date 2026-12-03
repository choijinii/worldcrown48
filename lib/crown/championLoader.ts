/**
 * C-2 Crown Card · championLoader — the C-1 → C-2 seam.
 *
 * C-1's advanceRound writes a per-Voter `roundProgress/{uid}_{tournamentId}`
 * doc with `complete: true` and `championId` (handoff §0.3, ADR-0005). C-2 must
 * NOT wait on a global `tournaments.status` — there is no global Champion in the
 * per-Voter model (handoff §5 DON'T, §9 trap #1).
 *
 * This module is the field-name bridge: C-1 stores `championId`; the crown_cards
 * schema (부록 A) normalises to `championContestantId`. Keep the mapping here so
 * no other module hard-codes either name. Pure logic — node-env vitest (§11.2).
 */
import type { Contestant, Tournament } from "@/lib/types/tournament";
import { campaignForTournament } from "@/lib/lab/campaignSlugValidation";
import type { Lang } from "@/lib/cookieConsent";
import { localizedName } from "@/lib/contestantName";
import type { CrownData } from "./formats";
import { crownCardName } from "./cardName";
import { isTakenDown } from "@/lib/media/mediaSlot";
import { isValidVideoId } from "@/lib/embed/youtubeUrl";
import { posterSources } from "@/lib/media/stageCrop";

/** The slice of roundProgress this loader reads (mirrors C-1's RoundProgressEvent). */
export interface RoundProgressLike {
  complete?: boolean;
  championId?: string | null;
}

/** The fixed victory-route flow string (NOT a Round HUD — handoff §5 DON'T). */
export const VICTORY_PATH = "48 → 24 → 12 → 6 → THE FINAL";

/**
 * Pull the confirmed Champion's Contestant id out of a roundProgress doc.
 * Throws unless the Voter has completed THE FINAL with a real pick — only a
 * confirmed Champion may open a Crown Card (AC-1).
 */
export function resolveChampionId(progress: RoundProgressLike): string {
  if (progress.complete !== true) {
    throw new Error("Crown Card unavailable: roundProgress is not complete (no Champion yet).");
  }
  if (!progress.championId) {
    throw new Error("Crown Card unavailable: championId is missing on a complete roundProgress.");
  }
  return progress.championId;
}

/** First grapheme of the name, uppercased — the photo-fallback initial. */
function initialOf(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  return Array.from(trimmed)[0].toUpperCase();
}

/**
 * Map the resolved Champion Contestant + its Tournament to the pure render
 * contract consumed by drawLink / drawPortrait / CrownStaticCard.
 *
 * `url` — 딥링크화(2026-08-29 대표 확정, marketing-instrumentation-kick.md ③):
 * 예전엔 "worldcrown48.com" 고정이라 공유 링크·QR이 전부 홈으로만 갔다. 이제
 * `/arena/{tournamentId}/champion` 경로를 붙인다 — 그 대회의 Crown Card 목적지
 * 페이지(이미 구현돼 있음, app/arena/[tournamentId]/champion/page.tsx 참고)로
 * 실제로 이동한다. UTM 부착은 채널별로 shareIntents.ts의 withShareUtm이 담당하고,
 * 이 함수는 UTM 없는 "깨끗한" 경로만 만든다.
 *
 * `campaign` — UTM_RULES v1.0(marketing/00_strategy/UTM_RULES_v1.0.md, 대표 승인
 * 2026-08-31 A안): 공유 링크의 utm_campaign은 이 대회의 캠페인 이름표
 * (campaignSlug)이고, 이름표가 없는 대회(2026-08-31 이전 생성분)는 대회 ID를
 * 정규화한 값이다. 카드 그림에는 안 그려지고 공유 링크에만 쓰인다.
 *
 * 이름(NAME-I18N-1 · 원장 D-62): `name`·`initial` = 카드 안 이름 — 언어와 상관없이 영어
 * (crownCardName, 없으면 한글). `displayName` = 카드 바깥 문구("Your Crown is …"·공유 문구)에
 * 쓰는 화면 언어의 이름(localizedName).
 */
export function toCrownData(
  champion: Pick<Contestant, "name" | "nameI18n" | "media">,
  tournament: Pick<Tournament, "id" | "title" | "campaignSlug">,
  lang: Lang,
): CrownData {
  const cardName = crownCardName(champion);
  return {
    initial: initialOf(cardName),
    name: cardName,
    title: tournament.title,
    url: `worldcrown48.com/arena/${tournament.id}/champion`,
    path: VICTORY_PATH,
    campaign: campaignForTournament(tournament),
    displayName: localizedName(champion, lang),
    // IMAGE-1 — 사진이 있을 때만 싣는다(옛 모양 그대로).
    ...photoFields(crownPhotoSources(champion)),
  };
}

function photoFields(p: ReturnType<typeof crownPhotoSources>): Partial<CrownData> {
  if (!p) return {};
  return {
    photoUrl: p.url,
    ...(p.fallback ? { photoFallbackUrl: p.fallback } : {}),
    ...(typeof p.focusY === "number" ? { photoFocusY: p.focusY } : {}),
  };
}

/**
 * 크라운 카드 사진 자리(원장 D-77 결정 ② · IMAGE-1 PR 3): 그림 엔트리 → 그 그림(1600) · 영상 엔트리 →
 * 유튜브 썸네일(비율이 맞는 원본, 없으면 hqdefault — 무대 포스터와 같은 순서) · 내림 · 내려간 영상 · 없음 → null(이니셜).
 */
export function crownPhotoSources(
  champion: Pick<Contestant, "media">,
): { url: string; fallback?: string; focusY?: number } | null {
  const media = champion.media;
  if (!media || isTakenDown(media)) return null;
  const image = media.image;
  if (image?.url) return { url: image.url, ...(typeof image.focusY === "number" ? { focusY: image.focusY } : {}) };
  const embed = media.embed;
  if (embed && isValidVideoId(embed.videoId) && !embed.gone) {
    const [url, fallback] = posterSources(embed.videoId, embed.orientation === "portrait" ? "portrait" : "landscape");
    return { url, fallback };
  }
  return null;
}
