"use client";

/**
 * Beta2Window — 2차 베타 모집이 끝나는 시각을 화면 부품에 내려 준다 (BETA-GATE-2 §3-4 ③).
 *
 * 마감 시각은 서버 환경 변수 BETA2_CLOSE_AT(lib/landing/phase.ts beta2CloseAtMs)이라 화면 부품이 직접 읽지 못한다.
 * 아레나 틀(app/arena/[tournamentId]/layout.tsx · 서버)이 읽어 여기로 넘긴다. 넘기는 곳이 없으면 코드 기본값(12/20 23:59 KST).
 */
import { createContext, useContext, type ReactNode } from "react";
import { BETA2_CLOSE_AT_DEFAULT_MS } from "@/lib/landing/phase";

const Beta2CloseAtContext = createContext<number>(BETA2_CLOSE_AT_DEFAULT_MS);

export function Beta2WindowProvider({ closeAtMs, children }: { closeAtMs: number; children: ReactNode }): JSX.Element {
  return <Beta2CloseAtContext.Provider value={closeAtMs}>{children}</Beta2CloseAtContext.Provider>;
}

export function useBeta2CloseAtMs(): number {
  return useContext(Beta2CloseAtContext);
}
