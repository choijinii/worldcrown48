"use client";

/**
 * M3 · WaitlistForm — 사전등록 (PRE-REG-1: 등록 함수 registerWaitlist 경유).
 *
 * 6 states per Handoff Brief §4:
 *   default → focused → loading → success / duplicate / invalid
 * + rateLimited (PRE-REG-1 — 같은 연결에서 너무 잦을 때 함수가 막는다).
 *
 * 브라우저는 `waitlist` 에 쓰지도 읽지도 않는다(규칙으로 닫힘). 메일 · 처음 들어온 경로
 * (lib/launch/firstTouch) · 화면 언어를 함수에 넘기고, 함수가 중복 판정 · 선착순 번호 ·
 * 저장을 서버에서 한다. 함수는 번호를 돌려주지 않는다 — 화면·이벤트에 번호가 나가지 않는다.
 * 로그인 없이 부른다 — 익명 계정을 만들지 않는다(원장 D-41).
 *
 * 기존 작은 글씨(스팸 없음) 아래에 보관 기간 한 줄(원장 D-57) — 처리방침 1.1 로 잇는다.
 *
 * GA 이벤트 이름은 그대로(waitlist_submit · waitlist_duplicate — 8/31). 처음 경로를
 * first_utm_* 로 붙인다. track() 이 분석 동의 문을 지난다(COOKIE-1).
 *
 * LANDING-1 (2026-12-06) — 이 폼은 랜딩 페이지의 사전 등록 박스 안에 놓인다(런칭 전만). 동작은 그대로,
 * 글자와 모양만 박스에 맞춘다: 머리글은 박스 제목이 대신하고, 칸 · 단추 글자는 승인본
 * (landing.emailLabel · landing.prereg.submit). 모양(wl-* 클래스)은 박스가 정한다
 * (components/landing/SignupBoxes.module.css). 단추가 커서를 따라 움직이던 효과는 뺐다(시안에 없음).
 * `variant` = 반달 교대 시안 번호 — waitlist_submit 이벤트에 붙여 두 시안을 비교한다(§4-9).
 */

import { useId, useState } from "react";
import { hashEmail, track } from "@/lib/analytics";
import { useT } from "@/lib/i18n/useT";
import { useAnalyticsConsent } from "@/components/policy/CookieConsentProvider";
import { firstTouch, firstTouchEventParams } from "@/lib/launch/firstTouch";
import { callRegisterWaitlist, waitlistPayload } from "@/lib/launch/waitlistSubmit";
import { DELETION_REQUEST_EMAIL, retentionNoteParts, retentionPolicyHref } from "@/lib/launch/retentionNote";
import type { LandingVariant } from "@/lib/landing/variant";

type WaitlistState =
  | "default"
  | "focused"
  | "loading"
  | "success"
  | "duplicate"
  | "invalid"
  | "rateLimited";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function WaitlistForm({ variant }: { variant?: LandingVariant } = {}) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<WaitlistState>("default");
  const inputId = useId();
  const { t, lang } = useT();
  const analyticsConsent = useAnalyticsConsent();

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
    const outcome = await callRegisterWaitlist(waitlistPayload(v, utm, lang));
    setState(outcome);
    if (outcome === "success" || outcome === "duplicate") {
      const email_hash = await hashEmail(v);
      void track(outcome === "success" ? "waitlist_submit" : "waitlist_duplicate", {
        email_hash,
        ...(variant ? { variant } : {}),
        ...firstTouchEventParams(utm),
      });
    }
  }

  const retention = retentionNoteParts(t("launch.waitlist.retention"));
  const deletionText = t("launch.waitlist.deletion");
  const deletionAt = deletionText.indexOf(DELETION_REQUEST_EMAIL);
  const deletion = {
    before: deletionText.slice(0, deletionAt),
    after: deletionText.slice(deletionAt + DELETION_REQUEST_EMAIL.length),
  };

  const isError = state === "invalid" || state === "duplicate" || state === "rateLimited";
  const errMsg =
    state === "duplicate"
      ? t("launch.waitlist.errDuplicate")
      : state === "invalid"
        ? t("launch.waitlist.errInvalid")
        : state === "rateLimited"
          ? t("launch.waitlist.errRateLimited")
          : "";

  const formClass = [
    "wl-form",
    state === "focused" ? "is-focused" : "",
    isError ? "is-error" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className="waitlist" data-state={state} aria-label="Waitlist">
      {state === "success" ? (
        <div className="wl-success" role="status" aria-live="polite">
          <span aria-hidden="true">✓</span> {t("launch.waitlist.success")}
        </div>
      ) : (
        <>
          <form className={formClass} onSubmit={handleSubmit} noValidate>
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
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (isError) {
                    setState("default");
                  }
                }}
                onFocus={() => {
                  if (state === "default") setState("focused");
                }}
                onBlur={() => {
                  if (state === "focused") setState("default");
                }}
              />
            </div>
            <button
              type="submit"
              className="wl-submit"
              disabled={state === "loading"}
            >
              {state === "loading" ? (
                <>
                  <span className="wl-spinner" aria-hidden="true" /> {t("launch.waitlist.submitting")}
                </>
              ) : (
                t("landing.prereg.submit")
              )}
            </button>
          </form>
          <div
            className={`wl-msg${isError ? " err" : ""}`}
            role="status"
            aria-live="polite"
          >
            {errMsg}
          </div>
        </>
      )}

      <p className="wl-privacy">{t("launch.waitlist.privacy")}</p>
      {/* 보관 기간 — 등록하는 자리에서 알린다(원장 D-57). 끝 낱말 = 처리방침 1.1 링크. */}
      <p className="wl-retention">
        {retention.before}
        {retention.link && <a href={retentionPolicyHref(lang)}>{retention.link}</a>}
      </p>
      {/* 삭제 요청 주소 — 보관 기간 줄 바로 아래(원장 D-60). 주소만 mailto 링크. */}
      <p className="wl-deletion">
        {deletion.before}
        <a href={`mailto:${DELETION_REQUEST_EMAIL}`}>{DELETION_REQUEST_EMAIL}</a>
        {deletion.after}
      </p>
    </section>
  );
}
