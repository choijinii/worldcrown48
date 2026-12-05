"use client";

/**
 * 랜딩 페이지 맨 아래 소개 (LANDING-1 §5 "소개" — 대표 승인 문구). 머리 작은 글자는 3언어 공통.
 */
import { useT } from "@/lib/i18n/useT";
import s from "./landing.module.css";

export function LandingIntro(): JSX.Element {
  const { t } = useT();
  return (
    <section className={s.intro}>
      <span className={s.introTag}>GLOBAL FAN ARENA</span>
      <p className={s.tagline}>{t("landing.intro.tagline")}</p>
      <p className={s.introBody}>
        <span>{t("landing.intro.body1")}</span>
        <span>{t("landing.intro.body2")}</span>
        <span>{t("landing.intro.body3")}</span>
      </p>
    </section>
  );
}
