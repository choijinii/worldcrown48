/**
 * changeEntryVideo 콜러블 배선 (ENTRY-VIDEO-1 · 원장 D-163). 판정과 쓰기는 전부 서버가 한다.
 * 거절 사유는 HttpsError details.code(functions/src/core/entryVideoChange.ts 의 코드)로 온다.
 */
import { httpsCallable } from "firebase/functions";
import { getFunctionsInstance } from "@/lib/firebase";

export async function changeEntryVideo(input: {
  tournamentId: string;
  contestantId: string;
  url: string;
  reason: string;
}): Promise<{ changeId: string; cards: number }> {
  const call = httpsCallable<typeof input, { changeId: string; cards: number }>(getFunctionsInstance(), "changeEntryVideo");
  const res = await call(input);
  return res.data;
}

/** 서버 거절 사유 코드(없으면 빈 글자). */
export function videoChangeErrorCode(err: unknown): string {
  const d = (err as { details?: { code?: unknown } } | null)?.details;
  return typeof d?.code === "string" ? d.code : "";
}
