"use client";

/**
 * Beta2Form — 랜딩 페이지 2차 베타 신청 칸 (LANDING-1 §4-8 · 결정 C "신청은 아주 쉽고 간단해야 한다").
 *
 * 이메일 한 칸 + 단추 + 동의 한 줄(읽는 글 — 구글 신청서에서 쓰던 승인 문구) + 보관 기간 한 줄. 등록 함수 registerBeta2 가
 * 정규화 · 중복 판정 · 저장을 서버에서 한다. 브라우저는 신청 명단을 읽지도 쓰지도 못한다.
 * 로그인 없이 부른다 — 익명 계정을 만들지 않는다(원장 D-41).
 *
 * 상태 안내는 사전 등록 폼의 승인 문구(launch.waitlist.*)를 다시 쓴다 — 새 문구를 짓지 않는다.
 * 모양(wl-* 클래스)은 박스가 정한다(SignupBoxes.module.css) — 사전 등록 칸과 같은 모양.
 */
import { useId, useState } from "react";
import { track } from "@/lib/analytics";
import { useT } from "@/lib/i18n/useT";
import { useAnalyticsConsent } from "@/components/policy/CookieConsentProvider";
import { firstTouch, firstTouchEventParams } from "@/lib/launch/firstTouch";
import { retentionNoteParts, retentionPolicyHref } from "@/lib/launch/retentionNote";
import { waitlistPayload, type WaitlistOutcome } from "@/lib/launch/waitlistSubmit";
import { callRegisterBeta2 } from "@/lib/landing/beta2Submit";
import type { LandingVariant } from "@/lib/landing/variant";

type Beta2State = "default" | "loading" | WaitlistOutcome;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Beta2Form({ variant }: { variant: LandingVariant }): JSX.Element {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<Beta2State>("default");
  const { t, lang } = useT();
  const analyticsConsent = useAnalyticsConsent();
  const inputId = useId();
  const retention = retentionNoteParts(t("launch.waitlist.retention"));

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "loading") return;
    const v = email.trim().toLowerCase();
    if (!EMAIL_RE.test(v)) {
      setState("invalid");
      return;
    }
    setState("loading");
    const utm = firstTouch.current(Date.now(), analyticsConsent);
    const outcome = await callRegisterBeta2(waitlistPayload(v, utm, lang));
    setState(outcome);
    if (outcome === "success") void track("beta2_submit", { variant, ...firstTouchEventParams(utm) });
  }

  const isError = state === "invalid" || state === "duplicate" || state === "rateLimited";
  const errMsg =
    state === "duplicate"
      ? t("launch.waitlist.errDuplicate")
      : state === "invalid"
        ? t("launch.waitlist.errInvalid")
        : state === "rateLimited"
          ? t("launch.waitlist.errRateLimited")
          : "";

  return (
    <div className="beta2" data-testid="beta2-form" data-state={state}>
      {state === "success" ? (
        <div className="wl-success" role="status" aria-live="polite">
          <span aria-hidden="true">✓</span> {t("launch.waitlist.success")}
        </div>
      ) : (
        <>
          <form className={`wl-form${isError ? " is-error" : ""}`} onSubmit={handleSubmit} noValidate>
            <div className="wl-field">
              <label className="wl-label" htmlFor={inputId}>
                {t("landing.emailLabel")}
              </label>
              <input
                id={inputId}
                type="email"
                placeholder={t("landing.emailLabel")}
                autoComplete="email"
                value={email}
                data-testid="beta2-email"
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (isError) setState("default");
                }}
              />
            </div>
            <button type="submit" className="wl-submit" disabled={state === "loading"} data-testid="beta2-submit">
              {state === "loading" ? (
                <>
                  <span className="wl-spinner" aria-hidden="true" /> {t("launch.waitlist.submitting")}
                </>
              ) : (
                t("landing.beta.submit")
              )}
            </button>
          </form>
          <div className={`wl-msg${isError ? " err" : ""}`} role="status" aria-live="polite">
            {errMsg}
          </div>
        </>
      )}
      <p className="wl-privacy">{t("landing.beta.consent")}</p>
      {/* 보관 기간 — 사전 등록 박스와 같은 승인 문구 그대로(대표 2026-12-06). 끝 낱말 = 처리방침 링크. */}
      <p className="wl-retention">
        {retention.before}
        {retention.link && <a href={retentionPolicyHref(lang)}>{retention.link}</a>}
      </p>
    </div>
  );
}
