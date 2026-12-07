/**
 * SurveyLink — 2차 베타 설문으로 가는 링크 (BETA-GATE-2 §3-4). 주소 · 새 창 열기는 여기 한 곳에서 정한다.
 * 글자와 모양(className)은 쓰는 자리가 준다. 서버 · 클라이언트 어느 쪽에서도 그린다.
 */
import type { ReactNode } from "react";
import { BETA2_SURVEY_URL } from "@/lib/beta/survey";

interface Props {
  className?: string;
  children: ReactNode;
  "data-testid"?: string;
}

export function SurveyLink({ className, children, "data-testid": testId }: Props): JSX.Element {
  return (
    <a href={BETA2_SURVEY_URL} target="_blank" rel="noopener noreferrer" className={className} data-testid={testId}>
      {children}
    </a>
  );
}
