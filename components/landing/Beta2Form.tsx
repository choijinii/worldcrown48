"use client";

/**
 * Beta2Form — 랜딩 페이지 2차 베타 신청 칸 (LANDING-1 §4-8 · 결정 C "신청은 아주 쉽고 간단해야 한다").
 *
 * 이메일 한 칸 + 단추 + 동의 한 줄(읽는 글 — 구글 신청서에서 쓰던 승인 문구) + 보관 기간 한 줄. 등록 함수 registerBeta2 가
 * 정규화 · 중복 판정 · 저장을 서버에서 한다. 브라우저는 신청 명단을 읽지도 쓰지도 못한다.
 * 로그인 없이 부른다 — 익명 계정을 만들지 않는다(원장 D-41).
 *
 * 오류 안내는 사전 등록 폼의 승인 문구(launch.waitlist.*)를 다시 쓴다 — 새 문구를 짓지 않는다.
 *
 * BETA-GATE-2 (대표 2026-12-07) — 칸 안내 글은 "구글 이메일 주소"를 청하고 칸 아래에 왜인지 한 줄. 신청이 성공하면
 * 정중한 로그인 요청 한 줄 + [구글로 로그인하기] + 설문 한 줄. 버튼이 하는 일은 서버가 정해 준다(afterApply):
 *   "beta-page" → `/beta`(거기서 구글 로그인 → 통과증) · "sign-in" → 그 자리에서 구글 로그인 뒤 `/`.
 * 베타 테스터는 반드시 로그인한다 — 런칭 뒤에도 같은 문구 · 같은 버튼이다. 문구는 승인본 글자 그대로(§4).
 * 같은 메일로 다시 신청한 분도 같은 버튼 · 설문 줄을 본다 — 첫 줄만 "이미 신청하셨어요…"(대표 2026-12-07).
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
import type { AfterApplyEntry } from "@/lib/landing/phase";
import { useAuthStore } from "@/lib/authStore";
import { getAuthInstance } from "@/lib/firebase";
import { BETA_PATH } from "@/lib/launch/curtain";
import { SurveyLink } from "@/components/beta/SurveyLink";
import type { LandingVariant } from "@/lib/landing/variant";

type Beta2State = "default" | "loading" | WaitlistOutcome;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signedInWithAccount(): boolean {
  const user = getAuthInstance().currentUser;
  return Boolean(user && !user.isAnonymous);
}

/**
 * 신청 성공 뒤 · 같은 메일로 다시 신청한 뒤 — 로그인 요청 한 줄 + 버튼 하나 + 설문 한 줄.
 * 다시 신청한 분(again)은 첫 줄만 "이미 신청하셨어요…"이고 버튼 · 설문 줄은 똑같다(대표 2026-12-07).
 */
function AfterApply({ entry, again }: { entry: AfterApplyEntry; again: boolean }): JSX.Element {
  const { t } = useT();
  const signInWithGoogle = useAuthStore((st) => st.signInWithGoogle);
  const [signingIn, setSigningIn] = useState(false);

  // 커튼이 없는 때(런칭 뒤) — /beta 는 / 로 넘어가므로 그 자리에서 구글 로그인을 부르고, 로그인되면 / 로 보낸다.
  const onSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      if (!signedInWithAccount()) await signInWithGoogle("other");
      if (signedInWithAccount()) window.location.assign("/");
    } catch {
      // 창을 닫음 · 취소 — 그대로 둔다(다시 누를 수 있다).
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="wl-after" data-testid="beta2-after" data-entry={entry}>
      <p className="wl-thanks" role="status" aria-live="polite">
        {t(again ? "landing.beta.again" : "landing.beta.thanks")}
      </p>
      {entry === "beta-page" ? (
        <a className="wl-submit" href={BETA_PATH} data-testid="beta2-signin">
          {t("landing.beta.signIn")}
        </a>
      ) : (
        <button type="button" className="wl-submit" onClick={onSignIn} disabled={signingIn} data-testid="beta2-signin">
          {t("landing.beta.signIn")}
        </button>
      )}
      <p className="wl-survey">
        <SurveyLink data-testid="beta2-survey-after">{t("beta2.survey.cta")}</SurveyLink>
        <span>{t("beta2.survey.note")}</span>
      </p>
    </div>
  );
}

export function Beta2Form({ variant, afterApply }: { variant: LandingVariant; afterApply: AfterApplyEntry }): JSX.Element {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<Beta2State>("default");
  const { t, lang } = useT();
  const analyticsConsent = useAnalyticsConsent();
  const inputId = useId();
  const hintId = useId();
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

  // 같은 메일로 다시 신청한 분(duplicate)은 오류가 아니다 — 로그인 요청 · 버튼 · 설문 줄을 보인다.
  const isError = state === "invalid" || state === "rateLimited";
  const errMsg =
    state === "invalid"
        ? t("launch.waitlist.errInvalid")
        : state === "rateLimited"
          ? t("launch.waitlist.errRateLimited")
          : "";

  return (
    <div className="beta2" data-testid="beta2-form" data-state={state}>
      {state === "success" || state === "duplicate" ? (
        <AfterApply entry={afterApply} again={state === "duplicate"} />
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
                placeholder={t("landing.beta.emailPlaceholder")}
                aria-describedby={hintId}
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
          <p className="wl-hint" id={hintId} data-testid="beta2-hint">
            {t("landing.beta.emailHint")}
          </p>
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
