/**
 * 엔트리 영상만 바꾸기 판정 — ENTRY-VIDEO-1 (대표 결정 2026-12-15 · 원장 D-163). 순수.
 *
 * 유튜브에서 사라진 영상을 같은 엔트리의 다른 영상으로 바꾼다. 이름 · 칸 번호 · 선택 기록 · Crown Score · 순위는
 * 그대로이고 `media.embed` 만 새 것이 된다. 내린 엔트리(D-93 · 되돌리기 없음)와 이미지 대회는 거절한다.
 *
 * 재생 구간(대표 결정 (가)): 관리자가 주소에 붙인 시작 시각(`t=`), 없으면 0초 → 15초 구간(D-12)을 영상 길이로 접는다.
 * 재생 가능 판정은 편집기 검수기와 같은 `buildVerdicts` 결과를 받는다 — 빨강(blocked · 없음)만 거절, 노랑은 통과.
 */
import { MAX_REASON_LENGTH } from "./entryTakedown";
import { parseYouTubeLink } from "../_embed/youtubeUrl";
import { buildWatchUrl, resolveLoopRange } from "../_embed/loopRange";
import { toVideoStatus, type LinkVerdict } from "../_embed/verdict";

export const ENTRY_VIDEO_CHANGE_ERROR_CODES = {
  NOT_FOUND: "not_found",
  WRONG_TOURNAMENT: "wrong_tournament",
  IMAGE_TOURNAMENT: "image_tournament",
  TAKEN_DOWN: "taken_down",
  REASON_REQUIRED: "reason_required",
  BAD_URL: "bad_url",
  SAME_VIDEO: "same_video",
  NOT_PLAYABLE: "not_playable",
} as const;
export type EntryVideoChangeErrorCode = (typeof ENTRY_VIDEO_CHANGE_ERROR_CODES)[keyof typeof ENTRY_VIDEO_CHANGE_ERROR_CODES];
const CODES = ENTRY_VIDEO_CHANGE_ERROR_CODES;

type Data = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** 주소 → 영상 번호 + 시작 초(없으면 0). 맨 영상 번호도 받는다(편집기 붙여넣기와 같은 규칙). */
export function parseChangeUrl(url: unknown): { ok: true; videoId: string; startSec: number } | { ok: false } {
  if (typeof url !== "string" || url.length > 2048) return { ok: false };
  const p = parseYouTubeLink(url);
  return p.ok ? { ok: true, videoId: p.videoId, startSec: p.startSec ?? 0 } : { ok: false };
}

export interface VideoChangeEmbed {
  videoId: string;
  start: number;
  end: number;
  sourceUrl: string;
  status: ReturnType<typeof toVideoStatus>;
}

export interface VideoChangeRecordData {
  tournamentId: string;
  contestantId: string;
  name: string;
  oldVideoId: string;
  oldSourceUrl: string;
  newVideoId: string;
  newSourceUrl: string;
  start: number;
  end: number;
  reason: string;
  byUid: string;
  atMs: number;
}

export type VideoChangePlan =
  | { ok: false; code: EntryVideoChangeErrorCode }
  | { ok: true; embed: VideoChangeEmbed; record: VideoChangeRecordData };

export function planVideoChange(input: {
  tournamentId: string;
  contestantId: string;
  reason: unknown;
  byUid: string;
  nowMs: number;
  tournament: Data | null;
  contestant: Data | null;
  videoId: string;
  startSec: number;
  verdict: LinkVerdict;
}): VideoChangePlan {
  const { tournament, contestant } = input;
  if (!tournament || !contestant) return { ok: false, code: CODES.NOT_FOUND };
  if (str(contestant.tournamentId) !== input.tournamentId) return { ok: false, code: CODES.WRONG_TOURNAMENT };
  if (tournament.mediaKind === "image") return { ok: false, code: CODES.IMAGE_TOURNAMENT };

  const media = (contestant.media ?? null) as Data | null;
  if (media?.takedown) return { ok: false, code: CODES.TAKEN_DOWN };

  const reason = str(input.reason).trim();
  if (!reason || reason.length > MAX_REASON_LENGTH) return { ok: false, code: CODES.REASON_REQUIRED };

  const oldEmbed = (media?.embed ?? null) as Data | null;
  const oldVideoId = str(oldEmbed?.videoId);
  if (oldVideoId === input.videoId) return { ok: false, code: CODES.SAME_VIDEO };

  const v = input.verdict;
  if (!v.exists || v.status === "blocked" || v.videoId !== input.videoId) return { ok: false, code: CODES.NOT_PLAYABLE };

  const range = resolveLoopRange({ startSec: input.startSec, durationSec: v.durationSec });
  const sourceUrl = buildWatchUrl(input.videoId, range.startSec);
  return {
    ok: true,
    embed: {
      videoId: input.videoId,
      start: range.startSec,
      end: range.endSec,
      sourceUrl,
      status: toVideoStatus(v, input.nowMs),
    },
    record: {
      tournamentId: input.tournamentId,
      contestantId: input.contestantId,
      name: str(contestant.name),
      oldVideoId,
      oldSourceUrl: str(oldEmbed?.sourceUrl),
      newVideoId: input.videoId,
      newSourceUrl: sourceUrl,
      start: range.startSec,
      end: range.endSec,
      reason,
      byUid: input.byUid,
      atMs: input.nowMs,
    },
  };
}
