/**
 * Edge middleware — 다섯 가지 일.
 *
 * 1) /admin 아래에 noindex 를 붙인다. Firebase 로그인은 브라우저(IndexedDB)에 있어서 Edge
 *    middleware 는 방문자가 운영자인지 볼 수 없다(handoff §9 trap #13). 진짜 막기는 화면의
 *    AdminAuthGuard 가 하고, 여기는 검색엔진에 운영 화면이 잡히지 않게 하는 덧막이다.
 * 2) 런칭 전 커튼(CURTAIN-1) — 공개 화면 요청을 /launch 로 307 이동(쿼리 그대로). 판정은
 *    lib/launch/curtain.ts. 301 은 쓰지 않는다 — 런칭 뒤에 홈이 /launch 로 기억되면 안 된다.
 * 3) 1차 베타(BETA-PASS-1) — 서명이 맞고 만료 전인 통과증 쿠키 `wc48_beta` 는 커튼을 지난다
 *    (검증 = lib/launch/betaPass.ts · 비밀 = 환경 변수 BETA_PASS_SECRET). 들어오는 문 /beta 는
 *    noindex 이고, 런칭 시각이 지나면 / 로 307.
 * 4) 유튜브 심사(REVIEW-PASS-1) — `/review?k=<열쇠>` 의 열쇠가 맞으면 쿠키 `wc48_review` 를 심고 / 로 307
 *    (열쇠는 주소에서 뗀다). 틀리면 /launch 로 307. 커튼이 없으면(꺼짐 · 런칭 뒤) / 로 307. 화면은 없다.
 *    유효한 `wc48_review` 쿠키는 커튼을 지난다(검증 = lib/launch/reviewPass.ts · 비밀 = REVIEW_PASS_SECRET).
 * 5) 신청 박스로 넘기기(LANDING-1) — `/apply` 는 런칭 전 /launch#beta, 런칭 뒤 /#beta 로 307(쿼리 그대로 · noindex).
 *    판정 = lib/landing/apply.ts. 화면은 없다.
 */
import { NextResponse, type NextRequest } from "next/server";
import { isAdminPath } from "@/lib/lab/adminGate";
import { applyRedirect } from "@/lib/landing/apply";
import { BETA_COOKIE, verifyBetaPass } from "@/lib/launch/betaPass";
import { REVIEW_COOKIE, reviewCookieString, reviewKeyExpiryMs, verifyReviewKey } from "@/lib/launch/reviewPass";
import {
  BETA_PATH,
  CURTAIN_TARGET,
  PREVIEW_COOKIE,
  betaRedirectAfterLaunch,
  curtainRedirect,
  isCurtainOn,
  reviewPathAction,
  shouldCurtain,
} from "@/lib/launch/curtain";

const NOINDEX = "noindex, nofollow";

/** 쿼리 · 조각을 모두 뗀 같은 사이트의 길 — /review 의 열쇠가 주소창 · 방문 통계에 남지 않게. */
function bareUrl(req: NextRequest, pathname: string): URL {
  const to = new URL(req.nextUrl.href);
  to.pathname = pathname;
  to.search = "";
  to.hash = "";
  return to;
}

async function reviewResponse(req: NextRequest, action: "check" | "home", nowMs: number): Promise<NextResponse> {
  if (action === "home") {
    const res = NextResponse.redirect(bareUrl(req, "/"), 307);
    res.headers.set("X-Robots-Tag", NOINDEX);
    return res;
  }
  const key = req.nextUrl.searchParams.get("k") ?? undefined;
  const ok = await verifyReviewKey(key, process.env.REVIEW_PASS_SECRET, nowMs);
  const res = NextResponse.redirect(bareUrl(req, ok ? "/" : CURTAIN_TARGET), 307);
  if (ok && key) {
    res.headers.append("Set-Cookie", reviewCookieString(key, reviewKeyExpiryMs(key) ?? nowMs, nowMs));
  }
  res.headers.set("X-Robots-Tag", NOINDEX);
  return res;
}

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;
  const env = { LAUNCH_CURTAIN: process.env.LAUNCH_CURTAIN, LAUNCH_AT: process.env.LAUNCH_AT };
  const nowMs = Date.now();

  const applyTo = applyRedirect(req.nextUrl, { ...env, BETA2_CLOSE_AT: process.env.BETA2_CLOSE_AT }, nowMs);
  if (applyTo) {
    const res = NextResponse.redirect(applyTo, 307);
    res.headers.set("X-Robots-Tag", NOINDEX);
    return res;
  }

  if (betaRedirectAfterLaunch(pathname, env, nowMs)) {
    const to = new URL(req.nextUrl.href);
    to.pathname = "/";
    to.hash = "";
    return NextResponse.redirect(to, 307);
  }

  const reviewAction = reviewPathAction(pathname, env, nowMs);
  if (reviewAction !== "none") return reviewResponse(req, reviewAction, nowMs);

  // 통과증 · 심사 쿠키 확인(HMAC)은 커튼이 켜져 있을 때만 한다 — 런칭 뒤에는 쓰이지 않는다.
  const curtainOn = isCurtainOn(env, nowMs);
  const betaPassValid = curtainOn
    ? await verifyBetaPass(req.cookies.get(BETA_COOKIE)?.value, process.env.BETA_PASS_SECRET, nowMs)
    : false;
  const reviewPassValid =
    curtainOn && !betaPassValid
      ? await verifyReviewKey(req.cookies.get(REVIEW_COOKIE)?.value, process.env.REVIEW_PASS_SECRET, nowMs)
      : false;

  if (
    shouldCurtain({
      pathname,
      previewCookie: req.cookies.get(PREVIEW_COOKIE)?.value,
      betaPassValid,
      reviewPassValid,
      env,
      nowMs,
    })
  ) {
    return NextResponse.redirect(curtainRedirect(req.nextUrl), 307);
  }
  const res = NextResponse.next();
  if (isAdminPath(pathname) || pathname === BETA_PATH || pathname.startsWith(`${BETA_PATH}/`)) {
    res.headers.set("X-Robots-Tag", NOINDEX);
  }
  return res;
}

export const config = {
  // 모든 페이지 길 — 정적 파일(점이 든 길)과 Next 내부 정적 묶음은 건너뛴다.
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
