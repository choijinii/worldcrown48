"use client";

/**
 * 랜딩 페이지의 신청 박스 (LANDING-1 §4-8 · 결정 C).
 *
 * 박스 = 면색 없이 금색 선만. 위에서부터 제목 · 첫 줄 · 목록(특권 · 참여 순서) · 마감 · 이메일 칸과 단추.
 *   런칭 전: 2칸 — 왼쪽 2차 베타(`id="beta"`) · 오른쪽 사전 등록(`id="preregister"`)
 *   런칭 뒤: 2차 베타 박스 하나(가로 배치 — 왼쪽 글, 오른쪽 마감 · 이메일 칸)
 *   2차 베타 마감(BETA2_CLOSE_AT)이 지나면 2차 베타 박스는 없다.
 * `/apply` 와 [참가하기](런칭 전)가 이 id 로 내려온다. 배너 자리는 없다(결정 B).
 */
import type { ReactNode } from "react";
import { WaitlistForm } from "@/components/launch/WaitlistForm";
import { useT } from "@/lib/i18n/useT";
import type { MessageKey } from "@/lib/i18n/messages";
import type { LandingPhase } from "@/lib/landing/phase";
import type { LandingVariant } from "@/lib/landing/variant";
import { Beta2Form } from "./Beta2Form";
import s from "./SignupBoxes.module.css";

interface Props {
  phase: LandingPhase;
  beta2Open: boolean;
  variant: LandingVariant;
}

function Copy({ kind, perksLabel }: { kind: "beta" | "prereg"; perksLabel: MessageKey }) {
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
          <li>{k("step3")}</li>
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

function Box({ id, wide, children }: { id: string; wide?: boolean; children: ReactNode }) {
  return (
    <div id={id} className={`${s.box}${wide ? ` ${s.wide}` : ""}`} data-testid={`landing-box-${id}`}>
      {children}
    </div>
  );
}

export function SignupBoxes({ phase, beta2Open, variant }: Props): JSX.Element {
  const { t } = useT();
  const showPrereg = phase === "pre";

  return (
    <section className={s.section}>
      <h1 className={s.headline}>{t("landing.headline")}</h1>

      {beta2Open && showPrereg && (
        <div className={s.grid}>
          <Box id="beta">
            <Copy kind="beta" perksLabel="landing.beta.perksLabel" />
            <Deadline kind="beta" />
            <div className={s.form}>
              <Beta2Form variant={variant} />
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
            <Copy kind="beta" perksLabel="landing.beta.perksLabel" />
          </div>
          <div className={s.wideForm}>
            <Deadline kind="beta" />
            <Beta2Form variant={variant} />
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
