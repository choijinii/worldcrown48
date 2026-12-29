/**
 * RunCompleteActions — 완주 화면의 액션 영역 (RUN-1 §6 · ENTER-FIX-1 §2-B).
 *
 * Crown Card 아래에 얹는다. 새 색·새 부품을 만들지 않고 `crown.module.css` 의 기존 버튼 스타일을 쓴다
 * (색은 전부 `var(--color-…)` 토큰 · 불변 원칙 #2-1).
 *
 *   [ 다시 참여 (2/5) ]                    ← 주 버튼 하나. 한도·마감·게스트 한도면 비활성 + 이유 한 줄
 *   [ Charts ][ Newsroom ][ Locker Room ]  ← 옮겨 갈 곳 셋(ENTER-FIX-1). 새 판을 못 할 때도 **항상** 보인다
 *
 * 막힘을 **버튼과 한 줄 안내**로만 표현하는 것이 설계다. 완주 화면을 차단 화면으로 갈아치우면
 * 팬이 방금 만든 Crown Card를 못 본다(차단 문구 원칙: 막고 나서 길을 열어준다).
 *
 * ENTER-FIX-1 — "이전 참여의 Crown Card (N)" 접힘 목록은 뺐다. 지난 카드는 Locker Room 에서 본다
 * (`components/locker/LockerCards.tsx`). `/arena/{id}/champion?run=N` 과 `lib/crown/pastCards.ts` 는 그대로다.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n/useT";
import { trackWithConsent } from "@/lib/analytics";
import type { ActiveRunState } from "@/lib/run/activeRun";
import {
  NEWSROOM_HOME,
  fetchTournamentArticles,
  latestArticleHref,
} from "@/lib/news/tournamentArticle";
import styles from "@/components/crown/crown.module.css";

interface RunCompleteActionsProps {
  run: ActiveRunState;
  tournamentId: string;
  /** 계측 공통 파라미터용(commonEventParams 와 같은 모양). */
  category: string;
  isGuest: boolean;
  onPlayAgain: () => void;
  /** 게스트가 한도로 막혔을 때 — 로그인 모달을 연다(Google 버튼이 있는 전환 지점). */
  onSignIn: () => void;
}

export type RunNavTarget = "charts" | "newsroom" | "locker";

export function RunCompleteActions({
  run,
  tournamentId,
  category,
  isGuest,
  onPlayAgain,
  onSignIn,
}: RunCompleteActionsProps): JSX.Element {
  const { t, lang } = useT();

  // [Newsroom] — 완주 화면이 뜬 뒤 한 번만 읽는다. 읽기 전 · 실패 · 기사 없음은 뉴스룸 홈(버튼은 항상 눌린다).
  const [newsHref, setNewsHref] = useState(NEWSROOM_HOME);
  useEffect(() => {
    let cancelled = false;
    void fetchTournamentArticles(tournamentId).then((rows) => {
      if (!cancelled) setNewsHref(latestArticleHref(rows, lang));
    });
    return () => {
      cancelled = true;
    };
  }, [tournamentId, lang]);

  // 게스트에게 보이는 남은 횟수 — 안내 3지점 중 ②(1판 완주 후 Crown Card 화면).
  const remaining = Math.max(0, run.limit - run.runsToday);

  const navLinks: { target: RunNavTarget; href: string; label: string }[] = [
    { target: "charts", href: `/arena/${tournamentId}/ranking`, label: t("arena.run.nav.charts") },
    { target: "newsroom", href: newsHref, label: t("arena.run.nav.newsroom") },
    // 게스트는 /account 의 기존 로그인 안내 화면이 나온다 — 그대로.
    { target: "locker", href: "/account", label: t("arena.run.nav.locker") },
  ];

  return (
    <div
      style={{
        maxWidth: 420,
        margin: "0 auto",
        // 크라운 카드 창 바로 아래(같은 무대 안)에 붙는다 — 위 여백은 무대의 간격이 맡는다(지시서 RUN-FIX-2 완주화면).
        padding: 0,
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-3)",
      }}
    >
      <button
        type="button"
        className={`${styles.shareBtn} ${styles.primary}`}
        onClick={run.canPlayAgain ? onPlayAgain : undefined}
        disabled={!run.canPlayAgain}
        style={{ opacity: run.canPlayAgain ? 1 : 0.4, cursor: run.canPlayAgain ? "pointer" : "default" }}
      >
        {t("arena.run.playAgain", { n: run.runsToday, limit: run.limit })}
      </button>

      {/* 막힌 이유를 말한다. "할 수 없다"는 이미 비활성 버튼이 눈으로 말하므로
          문구는 갈 곳을 말해야 한다(2026-09-05 대표 확정 차단 문구 원칙). */}
      {run.blockedReason === "daily_limit" ? (
        <p style={subStyle}>
          <strong style={{ display: "block", color: "var(--color-text)", fontWeight: 600 }}>
            {t("arena.vote.dailyLimit")}
          </strong>
          {t("arena.vote.dailyLimitSub")}
        </p>
      ) : null}

      {run.blockedReason === "deadline_passed" ? (
        <p style={subStyle}>{t("arena.run.deadlinePassed")}</p>
      ) : null}

      {run.blockedReason === "guest_limit" ? (
        <button type="button" className={styles.shareBtn} onClick={onSignIn}>
          {t("login.guest_limit.title")}
        </button>
      ) : null}

      {/* 게스트 안내 ② — 남은 참여 횟수 + 저장 잠금. 막히지 않았을 때만 보인다
          (막혔으면 위의 guest_limit 안내가 그 자리를 대신한다). */}
      {isGuest && run.blockedReason !== "guest_limit" ? (
        <p style={subStyle}>{t("arena.guest.remaining", { n: remaining })}</p>
      ) : null}

      {/* ENTER-FIX-1 §2-B — 옮겨 갈 곳 셋. 한 줄 같은 너비 3칸(390 폭에서도) · 기존 선 버튼(shareBtn) 그대로. */}
      <nav aria-label="Next" data-testid="run-nav" style={{ display: "flex", gap: "var(--space-2)" }}>
        {navLinks.map((l) => (
          <Link
            key={l.target}
            href={l.href}
            data-testid={`run-nav-${l.target}`}
            className={styles.shareBtn}
            style={{ flex: "1 1 0", minWidth: 0, textDecoration: "none", textAlign: "center", whiteSpace: "nowrap" }}
            onClick={() => {
              // 동의한 팬만(trackWithConsent) · 한 이벤트 + 어느 버튼인지 target.
              void trackWithConsent("run_complete_nav", {
                is_guest: isGuest,
                tournament_id: tournamentId,
                category,
                lang,
                target: l.target,
              });
            }}
          >
            {l.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** 안내 줄(남은 판 · 오늘 한도 · 마감) — 대표 지적(2026-11-25): 중요한 안내라 밝고 크게. 12px · muted → 15px · 본문 글자색. */
const subStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 15,
  lineHeight: 1.5,
  color: "var(--color-text)",
  textAlign: "center",
};
