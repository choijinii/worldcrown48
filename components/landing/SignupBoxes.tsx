"use client";

/**
 * 랜딩 페이지의 신청 박스 (LANDING-1 §4-8 · 결정 C).
 *
 * 박스 = 면색 없이 금색 선만. 위에서부터 제목 · 첫 줄 · 목록(특권 · 참여 순서) · 마감 · 이메일 칸과 단추.
 * 2차 베타 박스에는 설문 링크 둘(참여 순서 3번 · 마감 줄 아래 [설문 참여하기]) — BETA-GATE-2 §3-4 ①.
 *   런칭 전: 2칸 — 왼쪽 2차 베타(`id="beta"`) · 오른쪽 사전 등록(`id="preregister"`)
 *   런칭 뒤: 2차 베타 박스 하나(가로 배치 — 왼쪽 글, 오른쪽 마감 · 이메일 칸)
 *   2차 베타 마감(BETA2_CLOSE_AT)이 지나면 2차 베타 박스는 없다.
 * `/apply` 와 [참가하기](런칭 전)가 이 id 로 내려온다. 배너 자리는 없다(결정 B).
 */
import { useState, type ReactNode } from "react";
import { WaitlistForm } from "@/components/launch/WaitlistForm";
import { SurveyLink } from "@/components/beta/SurveyLink";
import { useT } from "@/lib/i18n/useT";
import type { MessageKey } from "@/lib/i18n/messages";
import type { AfterApplyEntry, LandingPhase } from "@/lib/landing/phase";
import type { LandingVariant } from "@/lib/landing/variant";
import { Beta2Form } from "./Beta2Form";
import { useAuthStore } from "@/lib/authStore";
import { hideSurveyUntilSignIn } from "@/lib/beta/surveyGate";
import s from "./SignupBoxes.module.css";

interface Props {
  phase: LandingPhase;
  beta2Open: boolean;
  variant: LandingVariant;
  /** 2차 베타 신청 성공 뒤 [구글로 로그인하기]가 하는 일 — 서버가 커튼 기준으로 정해 내려 준다(BETA-GATE-2 §3-2). */
  afterApply: AfterApplyEntry;
}

/** `step3AsText` — 신청을 마쳤지만 로그인 전이면 3번 줄은 링크가 아니라 글자(글자는 그대로 · 누를 수만 없다 · 대표 2026-12-10). */
function Copy({ kind, perksLabel, step3AsText = false }: { kind: "beta" | "prereg"; perksLabel: MessageKey; step3AsText?: boolean }) {
  const { t } = useT();
  const k = (name: string) => t(`landing.${kind}.${name}` as MessageKey);
  return (
    <>
      <h2 className={s.boxTitle}>{k("title")}</h2>
      <p className={s.lead}>{k("lead")}</p>
      <div>
        <span className={s.label}>{t(perksLabel)}</span>
        <ul className={s.list}>
          <li>{k("perk1")}</li>
          <li>{k("perk2")}</li>
          <li>{k("perk3")}</li>
        </ul>
      </div>
      <div>
        <span className={s.label}>{t("landing.stepsLabel")}</span>
        <ol className={s.list}>
          <li>{k("step1")}</li>
          <li>{k("step2")}</li>
          {/* BETA-GATE-2 §3-4 ① — 2차 베타의 3번 "짧은 설문에 답하기"는 누를 수 있는 링크. */}
          <li>
            {kind !== "beta" ? (
              k("step3")
            ) : step3AsText ? (
              <span data-testid="beta2-survey-step-text">{k("step3")}</span>
            ) : (
              <SurveyLink className={s.stepLink} data-testid="beta2-survey-step">
                {k("step3")}
              </SurveyLink>
            )}
          </li>
        </ol>
      </div>
    </>
  );
}

function Deadline({ kind }: { kind: "beta" | "prereg" }) {
  const { t } = useT();
  return (
    <p className={s.deadline}>
      <span className={s.deadlineLabel}>{t("landing.deadlineLabel")}</span>
      <span className={s.deadlineDate}>{t(`landing.${kind}.deadline` as MessageKey)}</span>
    </p>
  );
}

/**
 * BETA-GATE-2 §3-4 ① — 마감 줄 아래의 [설문 참여하기](선 단추 · 노란 신청 버튼보다 작다).
 * 신청을 마쳤지만 아직 로그인 전이면 숨긴다 — 그때는 안내 문장과 [구글로 로그인하기] 하나만 보인다(대표 2026-12-10).
 */
function SurveyButton({ hidden }: { hidden: boolean }) {
  const { t } = useT();
  if (hidden) return null;
  return (
    <SurveyLink className={s.surveyBtn} data-testid="beta2-survey-button">
      {t("beta2.survey.cta")}
    </SurveyLink>
  );
}

function Box({ id, wide, children }: { id: string; wide?: boolean; children: ReactNode }) {
  return (
    <div id={id} className={`${s.box}${wide ? ` ${s.wide}` : ""}`} data-testid={`landing-box-${id}`}>
      {children}
    </div>
  );
}

export function SignupBoxes({ phase, beta2Open, variant, afterApply }: Props): JSX.Element {
  const { t } = useT();
  const showPrereg = phase === "pre";
  const [applied, setApplied] = useState(false);
  const user = useAuthStore((st) => st.user);
  // 신청을 마쳤지만 로그인 전 — 설문으로 가는 길 셋(3번 줄 · 단추 · 신청 뒤 설문 줄)을 닫는다. 로그인이 끝나면 다시 열린다.
  const hideSurvey = hideSurveyUntilSignIn({ applied, signedIn: Boolean(user && !user.isAnonymous) });

  return (
    <section className={s.section}>
      <h1 className={s.headline}>{t("landing.headline")}</h1>

      {beta2Open && showPrereg && (
        <div className={s.grid}>
          <Box id="beta">
            <Copy kind="beta" perksLabel="landing.beta.perksLabel" step3AsText={hideSurvey} />
            <Deadline kind="beta" />
            <SurveyButton hidden={hideSurvey} />
            <div className={s.form}>
              <Beta2Form variant={variant} afterApply={afterApply} onAppliedChange={setApplied} />
            </div>
          </Box>
          <Box id="preregister">
            <Copy kind="prereg" perksLabel="landing.prereg.perksLabel" />
            <Deadline kind="prereg" />
            <div className={s.form}>
              <WaitlistForm variant={variant} />
            </div>
          </Box>
        </div>
      )}

      {beta2Open && !showPrereg && (
        <Box id="beta" wide>
          <div className={s.wideCopy}>
            <Copy kind="beta" perksLabel="landing.beta.perksLabel" step3AsText={hideSurvey} />
          </div>
          <div className={s.wideForm}>
            <Deadline kind="beta" />
            <SurveyButton hidden={hideSurvey} />
            <Beta2Form variant={variant} afterApply={afterApply} onAppliedChange={setApplied} />
          </div>
        </Box>
      )}

      {!beta2Open && showPrereg && (
        <div className={s.single}>
          <Box id="preregister">
            <Copy kind="prereg" perksLabel="landing.prereg.perksLabel" />
            <Deadline kind="prereg" />
            <div className={s.form}>
              <WaitlistForm variant={variant} />
            </div>
          </Box>
        </div>
      )}
    </section>
  );
}
