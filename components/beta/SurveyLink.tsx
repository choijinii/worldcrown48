"use client";

/**
 * SurveyLink — 2차 베타 설문으로 가는 링크 (BETA-GATE-2 §3-4). 주소 · 새 창 열기는 여기 한 곳에서 정한다.
 * 글자와 모양(className)은 쓰는 자리가 준다.
 *
 * BETA-GATE-3 (대표 2026-12-10) — 누른 사람에 따라 동작이 갈린다(lib/beta/surveyGate.ts):
 *   로그인 + 베타 신청 있음 → 링크 그대로 설문을 새 창으로 연다
 *   그 밖(로그인 안 함 · 신청 안 함) → 링크를 막고 큰 안내 창(SurveyGateModal)을 연다
 * 창은 누른 사람에게만 뜬다. 로그인 계정의 신청 여부는 단추에 손이 갈 때(마우스를 올림 · 초점 · 손가락이 닿음) 미리
 * 물어 둔다 — 누른 뒤에 물으면 그 뒤에 여는 새 창을 브라우저가 팝업으로 막는다. 누르는 순간까지 답이 안 왔으면 큰 안내 창
 * ②가 뜨고, 답이 "이미 신청"으로 오면 그 창이 [설문 열기]만 남긴다(SurveyGateModal). 화면이 뜨는 것만으로는 묻지 않는다.
 */
import { type MouseEvent, type ReactNode } from "react";
import { BETA2_SURVEY_URL } from "@/lib/beta/survey";
import { surveyAction } from "@/lib/beta/surveyGate";
import { useSurveyGateStore } from "@/lib/beta/surveyGateStore";
import { useAuthStore } from "@/lib/authStore";

interface Props {
  className?: string;
  children: ReactNode;
  "data-testid"?: string;
}

export function SurveyLink({ className, children, "data-testid": testId }: Props): JSX.Element {
  const user = useAuthStore((st) => st.user);
  const uid = user && !user.isAnonymous ? user.uid : null;
  const applied = useSurveyGateStore((st) => (uid ? st.appliedByUid[uid] : undefined)) === "applied";
  const ensureApplied = useSurveyGateStore((st) => st.ensureApplied);
  const openModal = useSurveyGateStore((st) => st.openModal);

  const warm = () => {
    if (uid) ensureApplied(uid);
  };

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (surveyAction({ signedIn: Boolean(uid), applied }) === "open") return;
    e.preventDefault();
    warm();
    openModal();
  };

  return (
    <a
      href={BETA2_SURVEY_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      data-testid={testId}
      data-survey-action={surveyAction({ signedIn: Boolean(uid), applied })}
      onPointerEnter={warm}
      onTouchStart={warm}
      onFocus={warm}
      onClick={onClick}
      onAuxClick={onClick}
    >
      {children}
    </a>
  );
}
