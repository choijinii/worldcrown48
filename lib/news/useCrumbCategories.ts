/**
 * 분류 표시용 카테고리 목록(PRESS-1 PR 2a) — 뉴스 목록 · 기사 지면이 함께 쓴다.
 * loadCategories 의 모듈 캐시를 그대로 쓴다(한 화면 한 번). 읽기 전 · 실패 = null → 표시는 "WORLD PRESS" 만.
 */
"use client";

import { useEffect, useState } from "react";
import { loadCategories } from "@/lib/taxonomy/loadCategories";
import type { CrumbCategory } from "./articleCrumb";

export function useCrumbCategories(): CrumbCategory[] | null {
  const [cats, setCats] = useState<CrumbCategory[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadCategories()
      .then((list) => alive && setCats(list))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return cats;
}
