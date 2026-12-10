"use client";

/**
 * SurveyGateModal — [설문 참여하기]를 눌렀을 때만 뜨는 큰 안내 창 (BETA-GATE-3 · 대표 2026-12-10 · 설계 그림 §2).
 *
 * 베타 테스터가 되는 순간은 설문을 시작할 때다. 아직 베타 신청을 하지 않은 분에게 베타 테스터가 무엇인지 · 특권 ·
 * 왜 로그인이 필요한지를 설명하고, 로그인 → 자동 베타 신청 → 설문 순서로 잇는다. 저절로 뜨지 않는다 —
 * 여는 곳은 SurveyLink 의 누름과 "구글 로그인을 다른 페이지로 다녀온 뒤" 둘뿐이다.
 *
 *   ① 로그인 전  [구글로 로그인하고 설문 시작하기] → 구글 로그인 → 자동 베타 신청 → 설문
 *   ② 로그인 됨  [베타 테스터로 설문 시작하기]     → 자동 베타 신청 → 설문
 *   두 창 모두 [그냥 둘러볼게요]로 닫으면 하던 화면 그대로다.
 *
 * 설문은 새 창으로 연다. 브라우저는 누름과 이어지지 않은 새 창을 팝업으로 막는다:
 *   ② 는 누르는 순간 빈 새 창을 먼저 열고, 자동 신청이 끝나면 그 창을 설문으로 보낸다(실패하면 그 창을 닫는다).
 *   ① 은 누름이 구글 로그인 창에 쓰인다 — 로그인 뒤 설문 창이 열리지 못하면 창 안에 [설문 열기] 버튼을 남긴다.
 *
 * 최상위 틀에 한 번만 놓인다(app/layout.tsx) — 로그인 직후 게스트 판을 옮기고 크라운 카드 페이지로 넘어가도 창이 남는다.
 * 밝은 창(화이트): 랜딩 · 매치 무대가 다크여도 창은 흰 바탕. 배너 자리는 두지 않는다(설문 직전 안내 창 · 원장 D-21 확인).
 * 문구는 승인본 글자 그대로(lib/i18n/messages.ts betaGate.*). 오류 안내는 새 글을 짓지 않고 승인된 글자를 다시 쓴다:
 * 로그인 실패 = 로그인 창의 안내 · 자동 신청 실패 = 버튼 글자가 "다시 시도"로 바뀐다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import FocusTrap from "focus-trap-react";
import { useAuthStore } from "@/lib/authStore";
import { getAuthInstance } from "@/lib/firebase";
import { useT } from "@/lib/i18n/useT";
import { showToast } from "@/lib/toast";
import { useEscapeClose } from "@/lib/ui/dismiss";
import { useAnalyticsConsent } from "@/components/policy/CookieConsentProvider";
import { signInFailedText } from "@/components/auth/LoginModal";
import { firstTouch } from "@/lib/launch/firstTouch";
import { BETA2_SURVEY_URL } from "@/lib/beta/survey";
import { PENDING_SURVEY_KEY, maskEmail } from "@/lib/beta/surveyGate";
import { useSurveyGateStore } from "@/lib/beta/surveyGateStore";
import { joinBeta2 } from "@/lib/beta/joinBeta2";
import s from "./SurveyGateModal.module.css";

/** ask = 안내(① 또는 ②) · working = 로그인 · 자동 신청 중 · ready = 신청 끝, [설문 열기]만 남음 */
type Phase = "ask" | "working" | "ready";
type Variant = "sign-in" | "join";

function accountUid(): string | null {
  const user = getAuthInstance().currentUser;
  return user && !user.isAnonymous ? user.uid : null;
}

export function SurveyGateModal(): JSX.Element | null {
  const open = useSurveyGateStore((st) => st.open);
  const openModal = useSurveyGateStore((st) => st.openModal);
  const closeModal = useSurveyGateStore((st) => st.closeModal);
  const markApplied = useSurveyGateStore((st) => st.markApplied);
  const user = useAuthStore((st) => st.user);
  const authLoading = useAuthStore((st) => st.loading);
  const signInWithGoogle = useAuthStore((st) => st.signInWithGoogle);
  const { t, lang } = useT();
  const analyticsConsent = useAnalyticsConsent();

  const [phase, setPhase] = useState<Phase>("ask");
  const [failed, setFailed] = useState(false);
  // 로그인이 끝나는 순간 ① 이 ② 로 바뀌어 보이지 않게, 일하는 동안에는 누른 때의 모양을 붙잡아 둔다.
  const [heldVariant, setHeldVariant] = useState<Variant | null>(null);
  // 버튼 누름이 로그인 · 자동 신청을 맡고 있는 동안에는 "다녀온 뒤" 처리가 끼어들지 않는다.
  const handlingRef = useRef(false);

  const signedIn = Boolean(user && !user.isAnonymous);
  const variant: Variant = heldVariant ?? (signedIn ? "join" : "sign-in");
  // 누르는 순간에는 신청 여부를 몰라 창 ②가 떴는데, 답이 "이미 신청"으로 온 분 — 더 물을 것이 없다. [설문 열기]만 남긴다.
  const alreadyApplied = useSurveyGateStore((st) => (user && signedIn ? st.appliedByUid[user.uid] === "applied" : false));
  const shown: Phase = phase === "ask" && alreadyApplied ? "ready" : phase;

  const close = useCallback(() => {
    closeModal();
    setPhase("ask");
    setFailed(false);
    setHeldVariant(null);
  }, [closeModal]);

  /** 자동 베타 신청 — 지금 로그인한 계정의 메일로(서버가 토큰에서 읽는다). 성공하면 참. */
  const join = useCallback(async (): Promise<boolean> => {
    const uid = accountUid();
    if (!uid) return false;
    try {
      await joinBeta2(lang, firstTouch.current(Date.now(), analyticsConsent));
      markApplied(uid);
      return true;
    } catch {
      return false;
    }
  }, [lang, analyticsConsent, markApplied]);

  // 구글 로그인을 다른 페이지로 다녀온 길(팝업이 막힌 브라우저 · 아이폰 사파리) — 돌아와서 로그인돼 있으면
  // 자동 신청을 마치고 창을 [설문 열기] 모양으로 연다. 누름이 없으니 설문 창을 저절로 열지 않는다.
  useEffect(() => {
    if (authLoading || handlingRef.current) return;
    if (sessionStorage.getItem(PENDING_SURVEY_KEY) !== "1") return;
    sessionStorage.removeItem(PENDING_SURVEY_KEY);
    if (!signedIn) return;
    handlingRef.current = true;
    setHeldVariant("sign-in");
    setPhase("working");
    openModal();
    void join().then((ok) => {
      handlingRef.current = false;
      setHeldVariant(null);
      setFailed(!ok);
      setPhase(ok ? "ready" : "ask");
    });
  }, [authLoading, signedIn, join, openModal]);

  useEscapeClose(close, open && phase !== "working");

  if (!open) return null;

  /** ① [구글로 로그인하고 설문 시작하기] */
  async function onSignIn() {
    if (phase === "working") return;
    handlingRef.current = true;
    setHeldVariant("sign-in");
    setPhase("working");
    setFailed(false);
    sessionStorage.setItem(PENDING_SURVEY_KEY, "1");
    try {
      await signInWithGoogle("other");
    } catch {
      sessionStorage.removeItem(PENDING_SURVEY_KEY);
      handlingRef.current = false;
      setHeldVariant(null);
      setPhase("ask");
      showToast(signInFailedText(lang), "error");
      return;
    }
    // 여기까지 왔으면 로그인 창으로 끝난 길이다(다른 페이지로 다녀오는 길은 화면이 새로 뜬다 — 위 effect 가 잇는다).
    if (!accountUid()) return;
    sessionStorage.removeItem(PENDING_SURVEY_KEY);
    const ok = await join();
    handlingRef.current = false;
    setHeldVariant(null);
    if (!ok) {
      setFailed(true);
      setPhase("ask");
      return;
    }
    // 누름은 로그인 창에 쓰였다 — 브라우저가 이 새 창을 막으면 [설문 열기] 버튼을 남긴다.
    const win = window.open(BETA2_SURVEY_URL, "_blank");
    if (win) {
      win.opener = null;
      close();
    } else {
      setPhase("ready");
    }
  }

  /** ② [베타 테스터로 설문 시작하기] — 누르는 순간 빈 새 창을 먼저 연다(자동 신청 뒤에 열면 팝업으로 막힌다). */
  async function onJoin() {
    if (phase === "working") return;
    handlingRef.current = true;
    setHeldVariant("join");
    setPhase("working");
    setFailed(false);
    const win = window.open("", "_blank");
    const ok = await join();
    handlingRef.current = false;
    setHeldVariant(null);
    if (!ok) {
      win?.close();
      setFailed(true);
      setPhase("ask");
      return;
    }
    if (win) {
      win.opener = null;
      win.location.replace(BETA2_SURVEY_URL);
      close();
    } else {
      setPhase("ready");
    }
  }

  const working = phase === "working";
  const masked = maskEmail(user?.email ?? "");

  return (
    <div
      className={s.scrim}
      role="dialog"
      aria-modal="true"
      aria-labelledby="survey-gate-title"
      data-theme="light"
      data-testid="survey-gate"
      data-variant={shown === "ready" ? "ready" : variant}
      data-phase={shown}
    >
      <FocusTrap focusTrapOptions={{ initialFocus: "#survey-gate-primary", escapeDeactivates: false }}>
        <div className={s.panel}>
          <h2 id="survey-gate-title" className={s.title}>
            {t("betaGate.title")}
          </h2>
          <p className={s.body}>{t("betaGate.intro")}</p>

          {shown !== "ready" && (
            <>
              <p className={s.label}>{t("landing.beta.perksLabel")}</p>
              <ul className={s.list} data-testid="survey-gate-perks">
                <li>{t("landing.beta.perk1")}</li>
                <li>{t("landing.beta.perk2")}</li>
                <li>{t("landing.beta.perk3")}</li>
              </ul>
            </>
          )}

          {shown !== "ready" && variant === "sign-in" && (
            <>
              <p className={s.label}>{t("betaGate.whyLabel")}</p>
              <p className={s.body} data-testid="survey-gate-why">
                {t("betaGate.why")}
              </p>
            </>
          )}

          {(shown === "ready" || variant === "sign-in") && (
            <>
              <p className={s.label}>{t("betaGate.stepsLabel")}</p>
              <ol className={s.list} data-testid="survey-gate-steps">
                <li>{t("betaGate.step1")}</li>
                <li>{t("betaGate.step2")}</li>
                <li>{t("betaGate.step3")}</li>
              </ol>
            </>
          )}

          {shown !== "ready" && variant === "join" && (
            <>
              <p className={s.label}>{t("betaGate.accountLabel")}</p>
              <p className={s.account} data-testid="survey-gate-account">
                {t("betaGate.account", { 메일: masked, email: masked })}
              </p>
            </>
          )}

          {shown === "ready" ? (
            <a
              id="survey-gate-primary"
              className={s.primary}
              href={BETA2_SURVEY_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={close}
              data-testid="survey-gate-open"
            >
              {t("betaGate.step3")}
            </a>
          ) : (
            <button
              id="survey-gate-primary"
              type="button"
              className={s.primary}
              onClick={variant === "sign-in" ? onSignIn : onJoin}
              disabled={working}
              data-testid={variant === "sign-in" ? "survey-gate-signin" : "survey-gate-join"}
              data-failed={failed ? "1" : undefined}
            >
              {working && <span className={s.spinner} aria-hidden="true" />}
              {failed ? t("arena.load.retry") : t(variant === "sign-in" ? "betaGate.signInCta" : "betaGate.joinCta")}
            </button>
          )}

          <button type="button" className={s.skip} onClick={close} disabled={working} data-testid="survey-gate-skip">
            {t("betaGate.skip")}
          </button>
        </div>
      </FocusTrap>
    </div>
  );
}
