/**
 * `/apply` — 메일 · 쪽지 · 인스타 링크가 신청 박스에 바로 닿게 하는 길 (LANDING-1 §4-1).
 *
 * 화면이 없다. middleware 가 런칭 전에는 `/launch#beta`, 런칭 뒤에는 `/#beta` 로 307 한다.
 * 붙어 온 쿼리(utm_* · lang)는 그대로 넘긴다. 2차 베타가 닫히면 조각 없이(런칭 전에는 사전 등록 박스로).
 */
import { APPLY_PATH, CURTAIN_TARGET } from "@/lib/launch/curtain";
import { isBeta2Open, landingPhase, signupAnchor, type LandingEnv } from "@/lib/landing/phase";

/** `/apply` · `/apply/…` 가 아니면 null. */
export function applyRedirect(url: URL, env: LandingEnv, nowMs: number): URL | null {
  const { pathname } = url;
  if (pathname !== APPLY_PATH && !pathname.startsWith(`${APPLY_PATH}/`)) return null;
  const phase = landingPhase(env, nowMs);
  const anchor = signupAnchor(phase, isBeta2Open(env, nowMs));
  const to = new URL(url.href);
  to.pathname = phase === "pre" ? CURTAIN_TARGET : "/";
  to.hash = anchor ?? "";
  return to;
}
