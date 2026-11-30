/**
 * /account — Locker Room (LOCKER-1 PR A · 시안 Pre-launch · 지시서 LOCKER-1 v1.0).
 *
 *   로그인 안 함 · 익명 → LockerGuest(로그인 전 라커룸 · 리다이렉트 없음 · NAV-1)
 *   로그인 확인 중     → 조용한 자리(계정 칸이 방문자에게 번쩍이지 않게)
 *   로그인             → LockerAccount(프로필 · 계정 설정 · 배너 2곳 — 완주 · 배지 PR B · 카드 · 뉴스 PR C)
 *
 * App Router SSR 은 Firebase 로그인을 보지 못한다. 이 페이지를 열기만 해서는 익명 계정을 만들지 않는다(원장 D-41).
 */

"use client";

import { useAuthStore } from "@/lib/authStore";
import { accountView } from "@/lib/account/accountView";
import { LockerGuest } from "@/components/account/LockerGuest";
import { LockerAccount } from "@/components/locker/LockerAccount";
import { useI18n } from "@/lib/i18n";

export default function AccountPage(): JSX.Element {
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);
  const { lang } = useI18n();

  const view = accountView({ loading, user });

  if (view === "guest") return <LockerGuest />;

  if (view === "loading" || !user) {
    return (
      <main
        style={{
          minHeight: "100vh",
          padding: "64px var(--page-gutter)",
          fontFamily: "var(--font-sans)",
          color: "var(--color-text-sub-light)",
          background: "var(--color-surface-light)",
        }}
      >
        <div role="status">{lang === "ko" ? "확인 중…" : "Loading…"}</div>
      </main>
    );
  }

  return <LockerAccount user={user} />;
}
