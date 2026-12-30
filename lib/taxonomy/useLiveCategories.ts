"use client";

/**
 * useLiveCategories — 서랍(☰)이 열릴 때마다 공개(live) 카테고리 목록을 받는다 (CELEB-1A).
 *
 * useLiveSections 와 같은 움직임: 받는 동안에는 지난번 답을 그대로 두고(줄이 사라졌다 나타나지 않게),
 * 한 번도 못 받았거나 실패하면 빈 목록 = CELEB 줄 없음.
 */
import { useEffect, useState } from "react";
import { fetchLiveCategories } from "./liveCategories";

/** 이 탭에서 마지막으로 받은 답 — 페이지를 옮겨도 쓰려고 모듈에 둔다. */
let lastAnswer: readonly string[] = [];

export function useLiveCategories(active: boolean): readonly string[] {
  const [live, setLive] = useState<readonly string[]>(lastAnswer);

  useEffect(() => {
    if (!active) return;
    let stale = false;
    void fetchLiveCategories().then((got) => {
      lastAnswer = got;
      if (!stale) setLive(got);
    });
    return () => {
      stale = true;
    };
  }, [active]);

  return live;
}
