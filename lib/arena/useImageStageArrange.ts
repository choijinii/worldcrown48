/**
 * 이미지 대회 휴대폰 세로 배치(A = side · B = stack)를 읽는다 (IMAGE-STAGE-1).
 *
 * 첫 그림부터 주소(`?imgStage=`)를 따른다 — 그린 뒤에 바꾸면 칸이 A안 크기로 그려졌다가 B안으로 0.3초 동안
 * 움직인다(2026-12-21 E2E 실측). 서버 그림과 어긋나지 않는다: 배치 값은 휴대폰 화면(측정 뒤)에서만 쓰이고,
 * 서버 그림은 언제나 데스크톱 · 칸 크기 없음이다(useStageViewport).
 */
"use client";

import { useState } from "react";
import { IMAGE_PORTRAIT_ARRANGE, type PortraitArrange } from "@/lib/arena/stageLayout";
import { pickPortraitArrange } from "@/lib/arena/stageShape";

export function useImageStageArrange(): PortraitArrange {
  const [arrange] = useState<PortraitArrange>(() =>
    typeof window === "undefined" ? IMAGE_PORTRAIT_ARRANGE : pickPortraitArrange(window.location.search),
  );
  return arrange;
}
