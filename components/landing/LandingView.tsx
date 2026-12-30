/**
 * 랜딩 페이지의 그림 부분 — LandingPage(서버)가 시각 · 쿠키로 정한 값을 받아 그린다.
 * 대표 매치가 0개면 매치 장면(1번 떠오르는 매치 · 2번 영화관 스크린)을 빼고 신청 상자부터 보여 준다(대표 2026-12-27 · 새 문구 없음).
 * /launch 커튼 중의 머리(LandingHeader)는 장면이 없어도 남는다.
 */
import type { AfterApplyEntry, LandingPhase, PickMode } from "@/lib/landing/phase";
import type { LandingMatch } from "@/lib/landing/matches";
import type { LandingVariant } from "@/lib/landing/variant";
import { CinemaScreens } from "./CinemaScreens";
import { LandingHeader, LandingViewTracker } from "./LandingClientBits";
import { LandingIntro } from "./LandingIntro";
import { RisingMatch } from "./RisingMatch";
import { SignupBoxes } from "./SignupBoxes";
import s from "./landing.module.css";

export interface LandingViewProps {
  variant: LandingVariant;
  phase: LandingPhase;
  pickMode: PickMode;
  anchor: "beta" | "preregister" | null;
  beta2Open: boolean;
  afterApply: AfterApplyEntry;
  navHidden: boolean;
  matches: readonly LandingMatch[];
}

export function LandingView({
  variant,
  phase,
  pickMode: mode,
  anchor,
  beta2Open,
  afterApply,
  navHidden,
  matches,
}: LandingViewProps): JSX.Element {
  const hasScene = matches.length > 0;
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
      {hasScene ? (
        <div className={variant === 2 ? s.sceneWide : s.inner} data-testid="landing-scene">
          {navHidden && <LandingHeader />}
          {variant === 2 ? (
            <CinemaScreens variant={variant} pickMode={mode} anchor={anchor} matches={matches} />
          ) : (
            <RisingMatch variant={variant} pickMode={mode} anchor={anchor} matches={matches} />
          )}
        </div>
      ) : (
        navHidden && (
          <div className={s.inner}>
            <LandingHeader />
          </div>
        )
      )}
      <div className={s.inner}>
        <SignupBoxes phase={phase} beta2Open={beta2Open} variant={variant} afterApply={afterApply} />
        <LandingIntro />
      </div>
    </main>
  );
}
