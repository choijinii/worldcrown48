/**
 * newsPersonEntries — NEWS-16 가(대표 2027-01-02 · 쪽지 D-191): 엔트리가 사람인 대회의 기사에서는 엔트리를 "명"으로 센다("48명").
 * 사람 대회 = 대회 문서의 엔트리 단위가 "individual"로 적힌 대회. 값이 없는 옛 대회 · 대회에 이어지지 않은 기사는 아니다(지금 그대로 빨강).
 */
import type { Firestore } from "firebase-admin/firestore";

export const PERSON_COUNT = "48명";
/** 개인 대회 기사의 지시문 한 줄(지시서 글자 그대로). */
export const PERSON_COUNT_LINE = "이 대회의 엔트리는 사람이다. 엔트리를 셀 때 '명'으로 쓴다(예: 48명 가운데).";

export function isPersonTournament(t: unknown): boolean {
  return (t as { entryUnit?: unknown } | null | undefined)?.entryUnit === "individual";
}

/** 기사(또는 기획)에 이어진 대회가 사람 대회인가 — 이어진 대회가 없거나 읽지 못하면 false. */
export async function loadPersonEntries(
  db: Firestore,
  article: { tournamentId?: unknown },
  logError: (message: string, err: unknown) => void = () => undefined,
): Promise<boolean> {
  const id = typeof article.tournamentId === "string" ? article.tournamentId.trim() : "";
  if (!id || id.includes("/")) return false;
  try {
    return isPersonTournament((await db.doc(`tournaments/${id}`).get()).data());
  } catch (e) {
    logError("news entry unit read failed — treating as not people", e);
    return false;
  }
}
