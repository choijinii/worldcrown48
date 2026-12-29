/**
 * 이름 검색비 한도 설정 — 화면 쪽 호출 (ENTRY-NAME 화면 PR A · 원장 D-170 · 승인 문구 8).
 * 서버 = functions/src/nameLookupSettings.ts(관리자만). 읽기 실패는 null — 화면은 띠를 띄우지 않고 칸을 숨긴다.
 */
import { httpsCallable } from "firebase/functions";
import { getFunctionsInstance } from "@/lib/firebase";

export interface NameLookupSettings {
  monthlyBudgetUsd: number;
  /** 이번 달(한국 시각) 한도에 닿음 — 편집기 위 띠(문구 7). */
  reached: boolean;
}

export async function getNameLookupSettings(): Promise<NameLookupSettings | null> {
  try {
    const c = httpsCallable<Record<string, never>, NameLookupSettings>(getFunctionsInstance(), "getNameLookupSettings");
    return (await c({})).data;
  } catch {
    return null;
  }
}

export async function saveNameLookupSettings(monthlyBudgetUsd: number): Promise<NameLookupSettings> {
  const c = httpsCallable<{ monthlyBudgetUsd: number }, NameLookupSettings>(getFunctionsInstance(), "saveNameLookupSettings");
  return (await c({ monthlyBudgetUsd })).data;
}
