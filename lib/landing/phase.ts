/**
 * 랜딩 페이지가 요청마다 정하는 것들 (LANDING-1) — 런칭 전/뒤 · 2차 베타 마감 · [참가하기]가 가는 곳.
 *
 * 런칭 시각은 기존 `curtainLaunchAtMs`(환경 변수 `LAUNCH_AT` · 기본 launchAt.ts) 하나를 그대로 쓴다.
 * 커튼 스위치(`LAUNCH_CURTAIN`)와는 상관없다 — 스위치는 "막을지"이고 여기는 "어느 판을 보일지"다.
 */
import { curtainLaunchAtMs, shouldCurtain, type CurtainEnv } from "@/lib/launch/curtain";

export type LandingPhase = "pre" | "post";

export interface LandingEnv extends CurtainEnv {
  BETA2_CLOSE_AT?: string;
}

export function landingPhase(env: CurtainEnv, nowMs: number): LandingPhase {
  return nowMs < curtainLaunchAtMs(env) ? "pre" : "post";
}

/** 2차 베타 모집 마감 — 12/20(일) 23:59 KST. 닫는 시점은 대표가 정한다(환경 변수로만 바꾼다). */
export const BETA2_CLOSE_AT_DEFAULT_MS = Date.parse("2026-12-20T23:59:59+09:00");

export function beta2CloseAtMs(env: LandingEnv): number {
  const parsed = env.BETA2_CLOSE_AT ? Date.parse(env.BETA2_CLOSE_AT) : NaN;
  return Number.isFinite(parsed) ? parsed : BETA2_CLOSE_AT_DEFAULT_MS;
}

export function isBeta2Open(env: LandingEnv, nowMs: number): boolean {
  return nowMs <= beta2CloseAtMs(env);
}

export type PickMode = "arena" | "scroll";

/**
 * [참가하기]가 가는 곳. 이 방문자가 매치 무대로 갔을 때 커튼에 걸리면 "scroll"(신청 박스로),
 * 아니면 "arena". 커튼 판정을 그대로 불러서, 통과 규칙이 바뀌어도 단추가 따라간다.
 */
export function pickMode(input: {
  env: CurtainEnv;
  nowMs: number;
  previewCookie: string | undefined;
  betaPassValid: boolean;
  reviewPassValid: boolean;
}): PickMode {
  return shouldCurtain({ ...input, pathname: "/arena/x" }) ? "scroll" : "arena";
}

/** 신청 박스 자리(id). 2차 베타가 열려 있으면 그 박스, 닫혔으면 사전 등록(런칭 전만), 둘 다 없으면 null. */
export function signupAnchor(phase: LandingPhase, beta2Open: boolean): "beta" | "preregister" | null {
  if (beta2Open) return "beta";
  return phase === "pre" ? "preregister" : null;
}
