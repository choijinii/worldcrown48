/**
 * beta2Submit — 랜딩 페이지 2차 베타 박스 ↔ 등록 함수 registerBeta2 (LANDING-1 §4-8).
 *
 * 넘기는 값(메일 · 처음 들어온 경로 · 화면 언어)과 결과 해석은 사전 등록(waitlistSubmit)과 같다.
 * 로그인 없이 부른다(원장 D-41) — 이 경로는 익명 계정을 만들지 않는다.
 */
import { httpsCallable } from "firebase/functions";
import { getFunctionsInstance } from "@/lib/firebase";
import {
  waitlistOutcomeFromError,
  waitlistOutcomeFromResult,
  type WaitlistOutcome,
  type WaitlistPayload,
} from "@/lib/launch/waitlistSubmit";

export const REGISTER_BETA2_FN = "registerBeta2";

export async function callRegisterBeta2(payload: WaitlistPayload): Promise<WaitlistOutcome> {
  try {
    const call = httpsCallable<WaitlistPayload, unknown>(getFunctionsInstance(), REGISTER_BETA2_FN);
    const res = await call(payload);
    return waitlistOutcomeFromResult(res.data);
  } catch (err) {
    const outcome = waitlistOutcomeFromError(err);
    if (outcome === "invalid") console.warn("Beta2Form: submit failed", err);
    return outcome;
  }
}
