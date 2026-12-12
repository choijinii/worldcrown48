"use client";

/**
 * useLiveSections — 서랍(☰)이 열릴 때마다 "발행 기사가 있는 뉴스 분류" 목록을 받는다 (DRAWER-FIX-1 · 대표 2026-12-12).
 *
 *   · 열릴 때마다 새로 받는다 — 기사가 생기면 서랍을 새로 열었을 때 그 분류가 링크가 된다(서버 캐시 30초).
 *   · 받는 동안에는 지난번 답을 그대로 둔다(같은 탭에서 다시 열 때 줄이 흐렸다 켜졌다 하지 않게).
 *     한 번도 못 받았으면 빈 목록 = 분류 7줄 모두 흐림.
 *   · 실패하면 빈 목록 — 깨진 링크 대신 흐린 줄.
 */
import { useEffect, useState } from "react";
import { fetchLiveSections } from "./liveSections";
import type { NewsSection } from "./newsSection";

/** 이 탭에서 마지막으로 받은 답. 서랍은 닫힐 때 DOM 에서 내려가지만 Navbar 가 살아 있어 훅 상태도 남는다 — 페이지 이동 뒤에도 쓰려고 모듈에 둔다. */
let lastAnswer: readonly NewsSection[] = [];

export function useLiveSections(active: boolean): readonly NewsSection[] {
  const [sections, setSections] = useState<readonly NewsSection[]>(lastAnswer);

  useEffect(() => {
    if (!active) return;
    let stale = false;
    void fetchLiveSections().then((got) => {
      lastAnswer = got;
      if (!stale) setSections(got);
    });
    return () => {
      stale = true;
    };
  }, [active]);

  return sections;
}
