/**
 * joinBeta2 — 화면 ↔ 콜러블 joinBeta2 (BETA-GATE-3). 로그인한 계정의 메일로 베타 신청을 확인하거나 자동 신청한다.
 * 메일은 보내지 않는다 — 서버가 로그인 토큰의 메일을 쓴다. 브라우저는 신청 명단을 읽지 못한다(firestore.rules).
 */
import { httpsCallable } from "firebase/functions";
import { getFunctionsInstance } from "@/lib/firebase";
import type { Lang } from "@/lib/cookieConsent";
import type { Utm } from "@/lib/launch/firstTouch";

export const JOIN_BETA2_FN = "joinBeta2";

type Status = "applied" | "none" | "registered" | "duplicate";

interface JoinPayload {
  mode: "check" | "join";
  lang?: Lang;
  utm?: Utm;
}

function call(payload: JoinPayload) {
  return httpsCallable<JoinPayload, { status?: Status }>(getFunctionsInstance(), JOIN_BETA2_FN)(payload);
}

/** 지금 로그인한 계정이 베타 신청을 했는가. 아무것도 쓰지 않는다. */
export async function checkBeta2Applied(): Promise<boolean> {
  const { data } = await call({ mode: "check" });
  return data?.status === "applied";
}

/** 자동 베타 신청 — 지금 로그인한 계정의 메일로. 이미 신청한 분은 그대로다(통과 명단에 없으면 그때 더한다). */
export async function joinBeta2(lang: Lang, utm: Utm | null): Promise<void> {
  const { data } = await call({ mode: "join", lang, ...(utm ? { utm } : {}) });
  if (data?.status !== "registered" && data?.status !== "duplicate") throw new Error("joinBeta2: unexpected result");
}
