/**
 * 이미지 대회 휴대폰 세로 배치(A = side · B = stack)를 읽는다 (IMAGE-STAGE-1).
 * 서버 그림과 첫 클라이언트 그림이 같도록 기본값으로 시작하고, 그린 뒤 주소(`?imgStage=`)를 읽는다.
 */
"use client";

import { useEffect, useState } from "react";
import { IMAGE_PORTRAIT_ARRANGE, type PortraitArrange } from "@/lib/arena/stageLayout";
import { pickPortraitArrange } from "@/lib/arena/stageShape";

export function useImageStageArrange(): PortraitArrange {
  const [arrange, setArrange] = useState<PortraitArrange>(IMAGE_PORTRAIT_ARRANGE);
  useEffect(() => {
    setArrange(pickPortraitArrange(window.location.search));
  }, []);
  return arrange;
}
