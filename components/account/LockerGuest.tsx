"use client";

/**
 * LockerGuest — 로그인 전 라커룸 (LOCKER-1 PR A · 시안 Pre-launch 2i · 2j · 부록 B · NAV-1 에서 바뀜).
 *
 * 흰 바탕(D-40). 1·2칸 큰 상자: 왕관 · "로그인하고 내 라커룸을 열어 보세요" · 설명 · 로그인 버튼(글자 =
 * 저장 잠금 승인본 lockCopy.cta 그대로) · 다시 로그인 안내. 3칸: 관심 카테고리 뉴스(기사 = PR C) · 300×250
 * locker-side. 맨 아래 가로 띠 locker-below.
 *
 * 이 화면을 열기만 해서는 익명 계정을 만들지 않는다(원장 D-41) — 로그인 버튼을 눌렀을 때만 Google 로그인을 부른다.
 */
import { useAuthStore } from "@/lib/authStore";
import { useT } from "@/lib/i18n/useT";
import { LOCK_COPY } from "@/lib/crown/lockCopy";
import { BannerSlot } from "@/components/layout/BannerSlot";
import styles from "@/components/locker/locker.module.css";

export function LockerGuest(): JSX.Element {
  const { t, lang } = useT();
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const signIn = () => void signInWithGoogle("account").catch(() => {});

  return (
    <main className={styles.page} data-testid="locker-guest" data-locker-guest="">
      <div className={styles.inner}>
        <h1 className={styles.eyebrow}>{t("locker.guest.eyebrow")}</h1>
        <div className={styles.grid}>
          <div className={styles.colWide}>
            <section className={styles.guestCard}>
              <svg className={styles.crown} viewBox="0 0 56 56" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="28" cy="28" r="27" />
                <path d="M15 36 L13 21 L21 27 L28 17 L35 27 L43 21 L41 36 Z" strokeLinejoin="round" />
                <path d="M16 40 H40" />
                <circle cx="28" cy="13" r="2" />
              </svg>
              <h2 className={styles.guestTitle}>{t("locker.guest.signInTitle")}</h2>
              <p className={styles.guestDesc}>{t("locker.guest.signInDesc")}</p>
              <button type="button" className={styles.signIn} onClick={signIn} data-testid="locker-guest-signin">
                <span aria-hidden="true">G</span>
                {LOCK_COPY[lang].cta}
              </button>
              <p className={styles.notice} data-testid="locker-guest-relogin">
                <span aria-hidden="true">ⓘ </span>
                {t("locker.guest.relogin")}
              </p>
            </section>
          </div>
          <aside className={styles.colSide} data-testid="locker-news">
            <h2 className={styles.sideTitle}>{t("locker.news.title")}</h2>
            <div className={styles.sideAd}>
              <BannerSlot slot="locker-side" variant="rect" onSignIn={signIn} className={styles.slot} />
            </div>
          </aside>
        </div>
        <div className={styles.below}>
          <BannerSlot slot="locker-below" variant="leaderboard" onSignIn={signIn} className={styles.slot} />
        </div>
      </div>
    </main>
  );
}
