/**
 * stageCrop — 무대 영상 자료 (ARENA-1 PR 1 · YT-FIX-1 · 원장 D-76).
 *
 * 정사각 크롭은 폐기했다(D-76) — 플레이어는 16:9 상자에 자르지 않고 넣고, 세로 영상의 포스터는
 * 같은 상자 안에 양옆 검은 띠로 놓는다. 여기는 포스터 주소와 재생 구간만 다룬다.
 */
import { isValidVideoId } from "@/lib/embed/youtubeUrl";
import { isTakenDown, type ContestantMedia, type EmbedOrientation } from "@/lib/media/mediaSlot";
import { sourceHost } from "@/lib/media/storageUrl";

export type { EmbedOrientation };

/** 세로 영상의 기본 잘림 기준 — 위 40 : 아래 60 (D-11). */
export const DEFAULT_FOCUS_Y = 40;

/**
 * 무대의 한 엔트리 재생 구간 = 시작점부터 60초 (STAGE-FIX-1 · 대표 2026-12-11 · D-12 "15초"가 무대에서만 바뀜).
 *
 * 무대 전용 값이다. `LOOP_SECONDS`(15 · lib/embed/constants)는 그대로다 — 검수 판정의 "너무 짧음" ·
 * 킬링 파트 계산 · The Lab 검수기 미리 보기는 15초를 쓴다. DB 에 저장된 `embed.end`(= start + 15)도 고치지 않는다.
 */
export const STAGE_PLAY_SECONDS = 60;

function clampFocus(focusY: number | undefined): number {
  const v = typeof focusY === "number" && Number.isFinite(focusY) ? focusY : DEFAULT_FOCUS_Y;
  return Math.min(100, Math.max(0, v));
}

/**
 * 포스터 원본 — **영상과 같은 비율의 그림**이어야 위 크롭이 성립한다.
 *
 * 유튜브 기본 썸네일 `hqdefault` 는 480×360(4:3)이라, 세로 숏츠는 양옆에 흐린 띠가,
 * 가로 영상은 위아래에 검은 띠가 그림 안에 박혀 있다(2026-09-19 실측). cover 로 자르면
 * 그 띠가 칸에 그대로 보인다. 그래서 비율이 맞는 원본을 먼저 쓰고, 없으면 hqdefault 로
 * 물러난다(두 번째 주소).
 *   세로 → oar2.jpg (원본 비율, 숏츠 1080×1920)
 *   가로 → hq720.jpg (1280×720)
 */
export function posterSources(videoId: string, orientation: EmbedOrientation): string[] {
  const base = `https://i.ytimg.com/vi/${videoId}`;
  const primary = orientation === "portrait" ? "oar2.jpg" : "hq720.jpg";
  return [`${base}/${primary}`, `${base}/hqdefault.jpg`];
}

export interface StageMedia {
  videoId: string;
  orientation: EmbedOrientation;
  focusY: number;
  startSec: number;
  endSec: number;
}

/**
 * Contestant 의 영상 자료를 무대가 쓰는 모양으로. 영상이 없거나 id 가 틀리면 null —
 * 무대는 정지 포스터(없으면 이니셜) 그대로 둔다 (D-12 "영상이 없으면 정지 포스터 그대로").
 *
 * 옛 문서(orientation·focusY 없음)는 가로 · 40 으로 읽는다.
 *
 * 재생 구간의 끝은 저장된 `embed.end` 를 읽지 않고 언제나 start + 60초다(STAGE-FIX-1) — 이미 만든 대회도
 * 1분이 된다. 영상이 그보다 짧으면 영상이 끝날 때 플레이어의 "끝남" 처리가 시작점으로 돌린다.
 */
export function resolveStageMedia(media: ContestantMedia | undefined): StageMedia | null {
  if (isTakenDown(media)) return null; // IMAGE-1 PR 3 — 내린 엔트리(D-93)
  const embed = media?.embed;
  if (!embed || !isValidVideoId(embed.videoId) || embed.gone) return null;
  const startSec = typeof embed.start === "number" && embed.start > 0 ? Math.floor(embed.start) : 0;
  const endSec = startSec + STAGE_PLAY_SECONDS;
  return {
    videoId: embed.videoId,
    orientation: embed.orientation === "portrait" ? "portrait" : "landscape",
    focusY: clampFocus(embed.focusY),
    startSec,
    endSec,
  };
}

/**
 * IMAGE-1 (원장 D-77 · D-76) — 그림 엔트리의 무대 정지 그림. 16:9 상자에 cover 로 놓고
 * `focusY` 로 위아래를 자른다. 출처는 도메인 글자만(링크 없음) — 파일 올리기(upload)는 출처 없음.
 *
 * 유효 영상이 있으면 null: 무대는 영상이 먼저다(resolveStageMedia). 영상 함수는 건드리지 않는다 —
 * 재생기가 StageMedia 를 그대로 쓰기 때문이다.
 */
export interface StageImage {
  url: string;
  focusY: number;
  sourceHost: string;
}

export function resolveStageImage(media: ContestantMedia | undefined): StageImage | null {
  if (isTakenDown(media) || resolveStageMedia(media)) return null;
  const image = media?.image;
  if (!image?.url) return null;
  return {
    url: image.url,
    focusY: clampFocus(image.focusY),
    sourceHost: image.origin === "upload" ? "" : sourceHost(image.sourcePage),
  };
}
