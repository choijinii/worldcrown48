/**
 * /arena layout — Domain 3 dark surface + global-chrome suppression.
 *
 * The Voter is a player, not a spectator: the global light Navbar is hidden on
 * the Arena (rendered by the ROOT layout, so a scoped :has() rule keyed off
 * [data-arena-root] hides it). 공용 바닥 띠(FooterPolicyRow)는 숨기지 않는다 — 이 틀이
 * 최소 100vh 라 띠는 첫 화면 아래에 놓인다(YT-FIX-1 PR A-1).
 *
 * BETA-GATE-2 §3-4 ③ — 2차 베타 모집이 끝나는 시각(서버 환경 변수 BETA2_CLOSE_AT)을 읽어 화면 부품에 내려 준다.
 * 완주 화면의 [설문 참여하기]가 그 시각까지만 보인다(components/beta/RunSurveyLink.tsx).
 */
import type { ReactNode } from "react";
import { Beta2WindowProvider } from "@/components/beta/Beta2Window";
import { beta2CloseAtMs } from "@/lib/landing/phase";

export default function ArenaLayout({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  return (
    <div data-arena-root style={{ minHeight: "100vh", background: "var(--color-bg-void)" }}>
      <style>{`
        body:has([data-arena-root]) .gnb { display: none !important; }
      `}</style>
      <Beta2WindowProvider closeAtMs={beta2CloseAtMs({ BETA2_CLOSE_AT: process.env.BETA2_CLOSE_AT })}>
        {children}
      </Beta2WindowProvider>
    </div>
  );
}
