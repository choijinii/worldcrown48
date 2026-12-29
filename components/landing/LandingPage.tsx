/**
 * 랜딩 페이지 (LANDING-1) — `/` 와 `/launch` 가 함께 그리는 첫 화면. 기한 없이 첫 화면이다(대표 2026-12-04~06).
 *
 * 역할 셋: ① 인기 매치를 맨 앞에 두어 바로 참가 ② 이벤트 창구(지금은 2차 베타 신청) ③ 친절한 안내.
 * 런칭 전에는 사전 등록 + 2차 베타 신청 박스 둘, 런칭 뒤에는 2차 베타 박스 하나.
 *
 * 서버 컴포넌트 — 요청마다 시각 · 쿼리 · 쿠키로 아래 넷을 정해 내려 준다(화면에서 정하면 첫 그림이 깜빡인다):
 *   phase     런칭 전/뒤 (기존 LAUNCH_AT · curtainLaunchAtMs)
 *   variant   반달 교대 — 한국 날짜 1~15일 1번 · 16일~ 2번 · `?landing=1|2` 강제 (결정 A)
 *   pickMode  [참가하기]가 매치 무대로 갈 수 있나(커튼 통과) / 신청 박스로 스크롤
 *   beta2Open 2차 베타 박스 (BETA2_CLOSE_AT)
 *
 * 배너 자리 없음(결정 B — 원장 D-21 의 예외). 익명 계정을 만들지 않는다(원장 D-41).
 * 피치(대회 목록)는 `/pitch` — 가는 길은 메뉴바 하나(대표 2026-12-06: [모든 대회 보기] 단추는 만들지 않는다).
 */
import { cookies } from "next/headers";
import { BETA_COOKIE, verifyBetaPass } from "@/lib/launch/betaPass";
import { PREVIEW_COOKIE, hideNavOnLaunch, isCurtainOn } from "@/lib/launch/curtain";
import { REVIEW_COOKIE, verifyReviewKey } from "@/lib/launch/reviewPass";
import { afterApplyEntry, isBeta2Open, landingPhase, pickMode, signupAnchor, type LandingEnv } from "@/lib/landing/phase";
import { loadLiveLandingMatches } from "@/lib/landing/liveMatchesData";
import { landingVariant } from "@/lib/landing/variant";
import { CinemaScreens } from "./CinemaScreens";
import { LandingHeader, LandingViewTracker } from "./LandingClientBits";
import { LandingIntro } from "./LandingIntro";
import { RisingMatch } from "./RisingMatch";
import { SignupBoxes } from "./SignupBoxes";
import s from "./landing.module.css";

export type LandingSearchParams = Record<string, string | string[] | undefined>;

interface Props {
  searchParams?: LandingSearchParams;
  /** `/launch` 로 들어온 요청인가 — 커튼 중에는 메뉴바가 숨으므로 시안의 머리를 그린다. */
  onLaunchPath?: boolean;
}

export default async function LandingPage({ searchParams, onLaunchPath = false }: Props): Promise<JSX.Element> {
  const env: LandingEnv = {
    LAUNCH_CURTAIN: process.env.LAUNCH_CURTAIN,
    LAUNCH_AT: process.env.LAUNCH_AT,
    BETA2_CLOSE_AT: process.env.BETA2_CLOSE_AT,
  };
  const nowMs = Date.now();
  const jar = cookies();
  const previewCookie = jar.get(PREVIEW_COOKIE)?.value;

  const query = searchParams?.landing;
  const variant = landingVariant({ nowMs, query: typeof query === "string" ? query : undefined });
  const phase = landingPhase(env, nowMs);
  const beta2Open = isBeta2Open(env, nowMs);

  // 통과증 확인(HMAC)은 커튼이 켜져 있을 때만 — middleware 와 같은 순서.
  const curtainOn = isCurtainOn(env, nowMs);
  const betaPassValid = curtainOn
    ? await verifyBetaPass(jar.get(BETA_COOKIE)?.value, process.env.BETA_PASS_SECRET, nowMs)
    : false;
  const reviewPassValid =
    curtainOn && !betaPassValid
      ? await verifyReviewKey(jar.get(REVIEW_COOKIE)?.value, process.env.REVIEW_PASS_SECRET, nowMs)
      : false;
  const mode = pickMode({ env, nowMs, previewCookie, betaPassValid, reviewPassValid });
  const anchor = signupAnchor(phase, beta2Open);

  // 대표 매치(5개 고정 · LANDING-PERF-1 · 1번 = 베스티 커버 — 추가 지시 2).
  // 마감이 지났거나 공개가 아닌 대회는 뺀다(LANDING-DEADLINE-1 · 서버에서 읽고 60초 기억 · 실패면 5개 그대로).
  const matches = await loadLiveLandingMatches(nowMs);

  const navHidden = onLaunchPath && hideNavOnLaunch({ env, nowMs, previewCookie });

  return (
    <main
      className={s.page}
      data-testid="landing"
      data-landing-variant={variant}
      data-landing-phase={phase}
      data-pick-mode={mode}
    >
      <LandingViewTracker variant={variant} />
      {/* 장면 — 1번은 1440 에서 멈추고, 2번은 1920 까지 넓어진다(양옆 스크린이 더 보인다). */}
      <div className={variant === 2 ? s.sceneWide : s.inner}>
        {navHidden && <LandingHeader />}
        {variant === 2 ? (
          <CinemaScreens variant={variant} pickMode={mode} anchor={anchor} matches={matches} />
        ) : (
          <RisingMatch variant={variant} pickMode={mode} anchor={anchor} matches={matches} />
        )}
      </div>
      <div className={s.inner}>
        <SignupBoxes phase={phase} beta2Open={beta2Open} variant={variant} afterApply={afterApplyEntry(env, nowMs)} />
        <LandingIntro />
      </div>
    </main>
  );
}
