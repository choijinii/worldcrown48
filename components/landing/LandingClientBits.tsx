"use client";

/**
 * 랜딩 페이지의 작은 클라이언트 조각 둘 (LANDING-1).
 *   LandingHeader      — 메뉴바가 숨은 때(런칭 전 커튼)의 머리: 로고 + 언어 바꾸기. 시안의 머리 그대로.
 *   LandingViewTracker — `landing_view {variant}` 한 번(§4-9 · 반달 교대 두 시안 비교). track() 이 분석 동의 문을 지난다.
 * 둘 다 익명 계정을 만들지 않는다(원장 D-41).
 */
import { useEffect } from "react";
import { LanguageToggle } from "@/components/i18n/LanguageToggle";
import { track } from "@/lib/analytics";
import type { LandingVariant } from "@/lib/landing/variant";
import s from "./landing.module.css";

export function LandingHeader(): JSX.Element {
  return (
    <header className={s.header} data-testid="landing-header">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={s.logo} src="/brand/wc48-branding-horizontal-dark.svg" alt="WorldCrown48" />
      <LanguageToggle />
    </header>
  );
}

export function LandingViewTracker({ variant }: { variant: LandingVariant }): null {
  useEffect(() => {
    void track("landing_view", { variant });
  }, [variant]);
  return null;
}
