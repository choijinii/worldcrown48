/**
 * stageShape — 무대 칸 모양을 고르는 규칙 (IMAGE-STAGE-1 · 대표 2026-12-21).
 *
 *   · 이미지 대회 = 정사각형 칸(같은 크기 · 확대 없음 · 사진 통째로). 영상 대회 = 지금 16:9 무대 그대로.
 *   · 판단은 대회 문서의 대회 종류(mediaKind · 원장 D-90)가 먼저다. 없는 옛 대회는 엔트리로 본다 —
 *     그림 엔트리가 있고 영상 엔트리가 하나도 없으면 이미지 대회.
 *   · 휴대폰 세로 배치 기본값은 IMAGE_PORTRAIT_ARRANGE(A안 side). 주소 `?imgStage=stack|side` 는
 *     대표가 미리 보기에서 두 안을 비교하는 용도다 — 그 화면만 바뀌고 저장되는 것은 없다.
 */
import type { ContestantMedia } from "@/lib/media/mediaSlot";
import { IMAGE_PORTRAIT_ARRANGE, type PortraitArrange } from "@/lib/arena/stageLayout";

const hasVideo = (m: ContestantMedia | undefined): boolean => Boolean(m?.embed?.videoId);
const hasImage = (m: ContestantMedia | undefined): boolean => Boolean(m?.image?.url) && !hasVideo(m);

export function isImageTournament(
  tournament: { mediaKind?: "video" | "image" } | null | undefined,
  contestants: ReadonlyArray<{ media?: ContestantMedia }>,
): boolean {
  if (tournament?.mediaKind === "image") return true;
  if (tournament?.mediaKind === "video") return false;
  if (contestants.some((c) => hasVideo(c.media))) return false;
  return contestants.some((c) => hasImage(c.media));
}

export function pickPortraitArrange(search: string | null | undefined): PortraitArrange {
  const v = new URLSearchParams(search ?? "").get("imgStage");
  return v === "stack" || v === "side" ? v : IMAGE_PORTRAIT_ARRANGE;
}
