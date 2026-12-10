"use client";

/**
 * RunSurveyLink — 완주 화면(크라운 카드가 나온 뒤)의 [설문 참여하기] (BETA-GATE-2 §3-4 ③).
 *
 * 2차 베타 모집이 끝나는 시각(BETA2_CLOSE_AT)까지만 보인다 — 그 뒤에는 아무것도 그리지 않는다.
 * 완주 판정 · 크라운 카드 · 공유 동작은 건드리지 않는다: 이 부품은 [다시 참여] 영역 아래에 단추 하나와 한 줄을 더할 뿐이다.
 * 모양은 완주 화면의 기존 선 단추(crown.module.css shareBtn)를 그대로 쓴다 — 새 색을 만들지 않는다.
 */
import { useT } from "@/lib/i18n/useT";
import { surveyAction } from "@/lib/beta/surveyGate";
import { useBeta2CloseAtMs } from "./Beta2Window";
import { SurveyLink } from "./SurveyLink";
import styles from "@/components/crown/crown.module.css";

export function RunSurveyLink(): JSX.Element | null {
  const { t } = useT();
  const closeAtMs = useBeta2CloseAtMs();
  // 마감 뒤에는 단추가 없다. 마감 전의 동작(바로 열기 · 큰 안내 창)은 SurveyLink 가 누른 사람을 보고 고른다(BETA-GATE-3).
  if (surveyAction({ signedIn: false, applied: false, place: "run", closeAtMs, nowMs: Date.now() }) === "hidden") return null;
  return (
    <div className={styles.runSurvey} data-testid="run-survey">
      <SurveyLink className={styles.shareBtn} data-testid="run-survey-link">
        {t("beta2.survey.cta")}
      </SurveyLink>
      <p className={styles.runSurveyNote}>{t("beta2.survey.note")}</p>
    </div>
  );
}
