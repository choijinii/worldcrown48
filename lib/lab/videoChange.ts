/**
 * Lab [영상 바꾸기] — 순수 판정 (ENTRY-VIDEO-1 · 대표 결정 2026-12-15 · 원장 D-163).
 *
 * 사라진 유튜브 영상을 같은 엔트리의 다른 영상으로 바꾼다. 판정 · 쓰기는 서버(changeEntryVideo)가 다시 한다 — 여기는
 * 창이 무엇을 보이고 언제 [이 영상으로 저장]을 열지만 정한다. 서버와 같은 규칙: 빨강(blocked · 없음)만 막고 노랑은 통과.
 * 거기에 더해 창 안의 실제 플레이어가 재생 불가 오류(100 · 101 · 150)를 내면 막는다 — "우리 사이트 안에서 재생되는지".
 */
import { parseYouTubeLink } from "@/lib/embed/youtubeUrl";
import type { LinkVerdict } from "@/lib/embed/verdict";
import type { MessageKey } from "@/lib/i18n/messages";
import type { TakedownKind, TakedownRow } from "@/lib/lab/takedown";

/** 승인 문구 6개(대표 2026-12-15 21:22) + 이미 화면에 쓰는 승인 글자. 새 글자는 대표에게 묻는다. */
export const VIDEO_CHANGE_COPY = {
  button: "lab.videoChange.button",
  urlLabel: "lab.videoChange.urlLabel",
  reasonLabel: "lab.videoChange.reasonLabel",
  blocked: "lab.videoChange.blocked",
  save: "lab.videoChange.save",
  done: "lab.videoChange.done",
  badUrl: "lab.embed.reason.noVideoId",
  reasonRequired: "lab.takedown.reasonRequired",
  cancel: "lab.list.deleteCancel",
  checkFail: "lab.embed.error.failed",
  saveFail: "lab.toast.publishFail",
} as const satisfies Record<string, MessageKey>;

/** 영상 대회의 영상 있는 줄에만. 내린 줄에는 없다(되돌리기 없음 — D-93). */
export function showVideoChange(kind: TakedownKind, row: TakedownRow): boolean {
  return kind === "video" && row.state === "can";
}

/** 재생 불가로 보는 플레이어 오류 — 없음/비공개(100) · 소유자가 바깥 재생을 막음(101 · 150). */
const BLOCKING_PLAYER_ERRORS = new Set([100, 101, 150]);

/**
 * 저장을 막는 이유. null = 열림.
 *   empty · same · checking 은 안내 글 없이 잠근다 · bad_url · not_playable 은 안내를 보인다.
 */
export type VideoChangeBlock = "empty" | "bad_url" | "same" | "checking" | "not_playable";

export function videoChangeBlock(input: {
  url: string;
  currentVideoId: string;
  verdict: LinkVerdict | null;
  playerError: number | null;
}): VideoChangeBlock | null {
  if (!input.url.trim()) return "empty";
  const p = parseYouTubeLink(input.url);
  if (!p.ok) return "bad_url";
  if (p.videoId === input.currentVideoId) return "same";
  const v = input.verdict;
  if (!v || v.videoId !== p.videoId) return "checking";
  if (!v.exists || v.status === "blocked") return "not_playable";
  if (input.playerError !== null && BLOCKING_PLAYER_ERRORS.has(input.playerError)) return "not_playable";
  return null;
}

export function canSaveVideoChange(block: VideoChangeBlock | null): boolean {
  return block === null;
}
