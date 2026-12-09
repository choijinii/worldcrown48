"use client";

/**
 * LockerAccount — 로그인한 팬의 라커룸 (LOCKER-1 PR A · 시안 Pre-launch 2a · 2b · 2g · 2h · 2z).
 *
 *   1칸: 내 프로필(큰 알약 · 사진 · 표시 이름 · 관심 카테고리 · 마친 시각) ↔ [설정 수정] 뒤 계정 설정(같은 자리 · 같은 크기)
 *   2칸: 완주 기록 · 젬 · 배지 자리(PR B) — 이번엔 비어 있다
 *   3칸: 관심 카테고리 뉴스 — 기사 3개 → 300×250 배너 locker-side → 그 아래 기사 3개
 *   아래: 가로 띠 배너 locker-below. 프로필 칸 안에는 배너를 두지 않는다(지시서 §3).
 *
 * PR B: 2칸 = 완주 기록 · 내 젬(가) · 내 배지(LockerProgress) · 이름 옆 가장 높은 배지 · 축하 한 번 ·
 * "기록이 보이지 않나요?"(ZeroRecordHint)는 0번 완주 · 배지 없음일 때만(대표 2026-11-30).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { useAuthStore } from "@/lib/authStore";
import { useT } from "@/lib/i18n/useT";
import { useCookieConsent } from "@/components/policy/CookieConsentProvider";
import { DeleteAccountModal } from "@/components/auth/DeleteAccountModal";
import { BannerSlot } from "@/components/layout/BannerSlot";
import { ProfilePill } from "@/components/locker/ProfilePill";
import { useEscapeClose } from "@/lib/ui/dismiss";
import { loadCategories } from "@/lib/taxonomy/loadCategories";
import { selectCategories, type CategoryDoc } from "@/lib/taxonomy/category";
import { DISPLAY_NAME_MAX, normalizeDisplayName, pillView, validateDisplayName, type UserProfileDoc } from "@/lib/locker/profile";
import { avatarErrorKey, type AvatarFailure } from "@/lib/locker/avatarResize";
import {
  removeAvatar,
  saveDisplayName,
  saveFavoriteCategories,
  setNewsEmail,
  uploadAvatar,
} from "@/lib/locker/userProfileClient";
import { useMyProfile } from "@/lib/locker/useMyProfile";
import { earnedBadges, highestBadge, showZeroHint, unseenBadges, type BadgeState } from "@/lib/locker/badges";
import { markBadgesSeen } from "@/lib/locker/userProfileClient";
import { BadgesCard, CompletedCard, GemsCard, badgeSrc } from "@/components/locker/LockerProgress";
import { LockerCards } from "@/components/locker/LockerCards";
import { LockerNews } from "@/components/locker/LockerNews";
import { COOKIE_ROW_NAMES, cookieSummary } from "@/lib/locker/cookieSummary";
import { policyLinkHref } from "@/lib/policySectionId";
import styles from "./locker.module.css";

type Lang = "ko" | "en" | "es";

const dateKst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
function fmtDate(d: Date | null | undefined): string {
  if (!d || Number.isNaN(d.getTime())) return "—";
  return dateKst.format(d);
}

export function LockerAccount({ user }: { user: User }): JSX.Element {
  const { t } = useT();
  const { profile, avatarUrl, ready } = useMyProfile();
  const [mode, setMode] = useState<"profile" | "settings">("profile");

  return (
    <main className={styles.page} data-testid="locker-account">
      <div className={styles.inner}>
        <h1 className={styles.eyebrow}>{t("locker.guest.eyebrow")}</h1>
        <div className={styles.grid}>
          <div className={styles.colMain}>
            {mode === "profile" ? (
              <ProfileCard user={user} profile={profile} ready={ready} avatarUrl={avatarUrl} onOpenSettings={() => setMode("settings")} />
            ) : (
              <SettingsCard user={user} profile={profile} onClose={() => setMode("profile")} />
            )}
          </div>
          {/* PR B — 완주 기록 · 젬 · 배지 */}
          <div className={styles.colMid} data-testid="locker-col-progress">
            <CompletedCard completedRuns={badgeState(profile).completedRuns} />
            <GemsCard />
            <BadgesCard state={badgeState(profile)} />
          </div>
          {/* PR C — 내 크라운 카드(1·2칸 폭 · 2번째 줄). 휴대폰은 젬 다음 · 뉴스 앞(DOM 순서). */}
          <div className={styles.colWide}>
            <LockerCards uid={user.uid} />
          </div>
          <aside className={styles.colSide} data-testid="locker-news">
            <h2 className={styles.sideTitle}>{t("locker.news.title")}</h2>
            {/* 기사 3개 → 300×250 → 그 아래 기사 3개(대표 승인 2026-11-27) */}
            <LockerNews
              favorites={profile?.favoriteCategories ?? []}
              banner={
                <div className={styles.sideAd}>
                  <BannerSlot slot="locker-side" variant="rect" className={styles.slot} />
                </div>
              }
            />
          </aside>
        </div>
        <div className={styles.below}>
          <BannerSlot slot="locker-below" variant="leaderboard" className={styles.slot} />
        </div>
      </div>
    </main>
  );
}

/** 배지 계산 입력 — 내 대회 수는 유저 대회(MVP 1.5) 전이라 0. */
function badgeState(profile: UserProfileDoc | null): BadgeState {
  return { completedRuns: Number(profile?.completedRuns ?? 0) || 0, ownedTournaments: 0, badges: profile?.badges ?? null };
}

function ProfileCard({
  user,
  profile,
  ready,
  avatarUrl,
  onOpenSettings,
}: {
  user: User;
  profile: UserProfileDoc | null;
  /** users/{uid} 를 한 번 읽었는지 — 문서가 아직 없는 처음 온 팬도 "읽음"(0번 완주). */
  ready: boolean;
  avatarUrl: string | null;
  onOpenSettings: () => void;
}): JSX.Element {
  const { t, lang } = useT();
  const view = pillView({ user, profile, avatarUrl, lang: lang as Lang });
  const state = badgeState(profile);
  const earned = earnedBadges(state);
  const top = highestBadge(earned);

  return (
    <section className={styles.card} data-testid="locker-profile">
      <div className={styles.cardHead}>
        <h2 className={styles.h2}>{t("locker.profile.title")}</h2>
        <button type="button" className={styles.btn} onClick={onOpenSettings} data-testid="locker-settings-open">
          <span aria-hidden="true">⚙</span>
          {t("locker.settings.open")}
        </button>
      </div>
      <div className={styles.pillRow}>
        <ProfilePill
          name={view.name}
          photo={view.photo}
          initial={view.initial}
          size="locker"
          testId="locker-pill"
          badge={top ? { src: badgeSrc(top, 96), label: t(`locker.badge.${top}` as "locker.badge.turquoise") } : null}
        />
        <PhotoControls uid={user.uid} hasPhoto={Boolean(profile?.avatarPath)} />
      </div>
      <NameField uid={user.uid} profile={profile} fallback={user.displayName ?? ""} />
      <Congrats uid={user.uid} profile={profile} earned={earned} />
      {ready && showZeroHint(state) ? <ZeroRecordHint /> : null}
      <hr className={styles.divider} />
      <CategoryField uid={user.uid} profile={profile} lang={lang as Lang} />
      {profile?.profileCompletedAt != null ? (
        <p className={styles.done} data-testid="locker-profile-complete">
          {t("locker.profile.complete")}
        </p>
      ) : null}
    </section>
  );
}

function PhotoControls({ uid, hasPhoto }: { uid: string; hasPhoto: boolean }): JSX.Element {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  // LOCKER-FIX-2 — 실패하면 이유를 안내한다(이전 사진은 그대로 남는다).
  const [failure, setFailure] = useState<AvatarFailure | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setFailure(null);
    setBusy(true);
    try {
      const result = await uploadAvatar(uid, file);
      if (!result.ok) setFailure(result.reason);
    } catch {
      setFailure("failed");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div>
      <div className={styles.photoRow}>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          data-testid="locker-photo-input"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <button type="button" className={styles.linkBtn} disabled={busy} onClick={() => input.current?.click()} data-testid="locker-photo-pick">
          {hasPhoto ? t("locker.photo.change") : t("locker.photo.upload")}
        </button>
        {hasPhoto ? (
          <button
            type="button"
            className={styles.linkBtn}
            disabled={busy}
            data-testid="locker-photo-remove"
            onClick={() => {
              setFailure(null);
              setBusy(true);
              void removeAvatar()
                .catch(() => setFailure("failed"))
                .finally(() => setBusy(false));
            }}
          >
            {t("locker.photo.remove")}
          </button>
        ) : null}
      </div>
      {failure ? (
        <p className={styles.error} role="alert" data-testid="locker-photo-error">
          {t(avatarErrorKey(failure))}
        </p>
      ) : null}
    </div>
  );
}

function NameField({ uid, profile, fallback }: { uid: string; profile: UserProfileDoc | null; fallback: string }): JSX.Element {
  const { t } = useT();
  const saved = profile?.displayName ?? "";
  const [value, setValue] = useState(saved || fallback);
  const [error, setError] = useState<"short" | "chars" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (saved) setValue(saved);
  }, [saved]);

  const save = async () => {
    const check = validateDisplayName(value);
    if (check === "short") return setError("short");
    if (check !== "ok") return setError("chars");
    setError(null);
    setBusy(true);
    try {
      await saveDisplayName(uid, profile, value);
      setValue(normalizeDisplayName(value)); // 저장된 꼴(앞뒤 공백 지움 · 여러 칸 → 한 칸)을 칸에도 보인다
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="locker-name">
      <div className={styles.fieldHead}>
        <label htmlFor="locker-name-input">{t("locker.profile.nameLabel")}</label>
        <span className={styles.counter}>
          {Array.from(value.trim()).length} / {DISPLAY_NAME_MAX}
        </span>
      </div>
      <div className={styles.inputRow}>
        <input
          id="locker-name-input"
          className={styles.input}
          value={value}
          maxLength={DISPLAY_NAME_MAX}
          aria-describedby="locker-name-hint"
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          data-testid="locker-name-input"
        />
        <button type="button" className={styles.btn} disabled={busy} onClick={() => void save()} data-testid="locker-name-save">
          {t("locker.save")}
        </button>
      </div>
      <p id="locker-name-hint" className={styles.rule}>
        {t("locker.profile.nameHint")} {t("locker.name.rule")}
      </p>
      {error === "short" ? (
        <p className={styles.error} role="alert" data-testid="locker-name-error">
          {t("locker.name.short")}
        </p>
      ) : error === "chars" ? (
        <p className={styles.error} role="alert" data-testid="locker-name-error">
          {t("locker.name.rule")}
        </p>
      ) : null}
    </div>
  );
}

function CategoryField({ uid, profile, lang }: { uid: string; profile: UserProfileDoc | null; lang: Lang }): JSX.Element {
  const { t } = useT();
  const [cats, setCats] = useState<CategoryDoc[]>([]);
  const savedIds = profile?.favoriteCategories ?? [];
  const [picked, setPicked] = useState<string[]>(savedIds);
  const [busy, setBusy] = useState(false);
  const savedKey = savedIds.join(",");

  useEffect(() => {
    let alive = true;
    void loadCategories()
      .then((all) => alive && setCats(selectCategories(all, ["live"])))
      .catch(() => alive && setCats([]));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    setPicked(savedKey ? savedKey.split(",") : []);
  }, [savedKey]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const dirty = picked.slice().sort().join(",") !== savedIds.slice().sort().join(",");

  return (
    <div data-testid="locker-categories">
      <p className={styles.label}>{t("locker.profile.categoriesLabel")}</p>
      <p className={styles.hint}>{t("locker.profile.categoriesHint")}</p>
      <div className={styles.chips}>
        {cats.map((c) => (
          <button
            key={c.id}
            type="button"
            className={styles.chip}
            aria-pressed={picked.includes(c.id)}
            onClick={() => toggle(c.id)}
            data-testid={`locker-cat-${c.id}`}
          >
            {c.name[lang] ?? c.name.en}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles.btn}
        disabled={busy || !dirty}
        data-testid="locker-categories-save"
        onClick={() => {
          setBusy(true);
          void saveFavoriteCategories(uid, profile, picked).finally(() => setBusy(false));
        }}
      >
        {t("locker.save")}
      </button>
    </div>
  );
}


function SettingsCard({ user, profile, onClose }: { user: User; profile: UserProfileDoc | null; onClose: () => void }): JSX.Element {
  const { t, lang } = useT();
  const consent = useCookieConsent();
  const signOut = useAuthStore((s) => s.signOut);
  const [dataOpen, setDataOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newsBusy, setNewsBusy] = useState(false);
  // 동의를 저장한 적이 없으면 필수 말고는 꺼짐(창의 처음 값을 지금 값처럼 보이지 않는다).
  const summary = cookieSummary(consent.preferences, consent.lastSavedAt);
  const newsOn = profile?.newsEmail === true;
  const L = lang as Lang;

  return (
    <section className={`${styles.card} ${styles.cardActive}`} data-testid="locker-settings">
      <div className={styles.cardHead}>
        <h2 className={styles.h2}>{t("locker.settings.title")}</h2>
        <button type="button" className={styles.iconBtn} aria-label={t("locker.close")} onClick={onClose} data-testid="locker-settings-close">
          ×
        </button>
      </div>
      <p className={styles.small}>{t("locker.settings.email")}</p>
      <p className={styles.value} data-testid="locker-email">
        {user.email ?? "—"}
      </p>
      <hr className={styles.divider} />
      <p className={styles.small}>{t("locker.privacy.title")}</p>

      <div className={styles.row}>
        <p className={styles.label}>{t("locker.cookie.label")}</p>
        <button type="button" className={styles.btn} onClick={consent.openModal} data-testid="locker-cookie-change">
          {t("locker.cookie.change")}
        </button>
      </div>
      <dl className={styles.cookieList} data-testid="locker-cookie-list">
        <dt>{COOKIE_ROW_NAMES.essential[L]}</dt>
        <dd>{t("locker.cookie.alwaysOn")}</dd>
        {(["functional", "analytics", "marketing"] as const).map((k) => (
          <CookieLine key={k} name={COOKIE_ROW_NAMES[k][L]} on={summary[k] === "on"} />
        ))}
      </dl>
      <p className={styles.small} style={{ marginTop: 6 }} data-testid="locker-cookie-saved">
        {t("locker.cookie.lastSaved", { date: fmtDate(consent.lastSavedAt) })}
      </p>
      <hr className={styles.divider} />

      <div className={styles.row}>
        <div>
          <p className={styles.label}>{t("locker.newsEmail.label")}</p>
          <p className={styles.small}>{t("locker.newsEmail.desc")}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={newsOn}
          aria-label={t("locker.newsEmail.desc")}
          className={styles.switch}
          disabled={newsBusy}
          data-testid="locker-news-email"
          onClick={() => {
            setNewsBusy(true);
            void setNewsEmail(user.uid, !newsOn, L).finally(() => setNewsBusy(false));
          }}
        />
      </div>
      <hr className={styles.divider} />

      <div className={styles.row}>
        <p className={styles.label}>{t("locker.myData.label")}</p>
        <button type="button" className={styles.btn} onClick={() => setDataOpen(true)} data-testid="locker-mydata-open">
          {t("locker.myData.view")}
        </button>
      </div>
      <div className={styles.links}>
        <a href={policyLinkHref("/policies/privacy", L)}>{t("footer.privacy")}</a>
        <a href={policyLinkHref("/policies/cookies", L)}>{t("nav.sub.cookies")}</a>
      </div>
      <hr className={styles.divider} />
      <div className={styles.actions}>
        <button type="button" className={styles.btn} onClick={() => setLogoutOpen(true)} data-testid="locker-logout">
          {t("locker.logout")}
        </button>
        <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={() => setDeleteOpen(true)} data-testid="locker-delete">
          {t("locker.delete")}
        </button>
      </div>

      {dataOpen ? (
        <MyDataDialog
          onClose={() => setDataOpen(false)}
          rows={[
            [t("locker.settings.email"), user.email ?? "—"],
            [t("locker.profile.nameLabel"), profile?.displayName || user.displayName || "—"],
            [t("locker.profile.categoriesLabel"), <CategoryNames key="c" ids={profile?.favoriteCategories ?? []} lang={L} />],
            [t("locker.myData.joined"), fmtDate(user.metadata.creationTime ? new Date(user.metadata.creationTime) : null)],
            [t("locker.myData.consentSaved"), fmtDate(consent.lastSavedAt)],
          ]}
        />
      ) : null}
      {logoutOpen ? (
        <ConfirmDialog
          title={t("locker.logout.confirm")}
          confirm={t("locker.logout")}
          onCancel={() => setLogoutOpen(false)}
          onConfirm={() => {
            setLogoutOpen(false);
            void signOut();
          }}
        />
      ) : null}
      <DeleteAccountModal isOpen={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </section>
  );
}

function CookieLine({ name, on }: { name: string; on: boolean }): JSX.Element {
  const { t } = useT();
  return (
    <>
      <dt>{name}</dt>
      <dd>{on ? t("locker.cookie.on") : t("locker.cookie.off")}</dd>
    </>
  );
}

function CategoryNames({ ids, lang }: { ids: string[]; lang: Lang }): JSX.Element {
  const [cats, setCats] = useState<CategoryDoc[]>([]);
  useEffect(() => {
    void loadCategories().then(setCats).catch(() => setCats([]));
  }, []);
  if (ids.length === 0) return <>—</>;
  const names = ids.map((id) => cats.find((c) => c.id === id)?.name[lang] ?? id);
  return <>{names.join(" · ")}</>;
}

function useDialogFocus(): React.RefObject<HTMLButtonElement> {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
  }, []);
  return first;
}

function MyDataDialog({ rows, onClose }: { rows: [string, React.ReactNode][]; onClose: () => void }): JSX.Element {
  const { t } = useT();
  const close = useCallback(() => onClose(), [onClose]);
  useEscapeClose(close);
  const focus = useDialogFocus();
  return (
    <div className={styles.overlay} onClick={close}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="locker-mydata-title"
        onClick={(e) => e.stopPropagation()}
        data-testid="locker-mydata"
      >
        <h2 id="locker-mydata-title" className={styles.dialogTitle}>
          {t("locker.myData.title")}
        </h2>
        <p className={styles.small}>{t("locker.myData.desc")}</p>
        <dl className={styles.dl}>
          {rows.map(([k, v]) => (
            <div key={k} style={{ display: "contents" }}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className={styles.dialogActions}>
          <button ref={focus} type="button" className={styles.btn} onClick={close} data-testid="locker-mydata-close">
            {t("locker.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfirmDialog({
  title,
  confirm,
  onCancel,
  onConfirm,
}: {
  title: string;
  confirm: string;
  onCancel: () => void;
  onConfirm: () => void;
}): JSX.Element {
  const { t } = useT();
  const cancel = useCallback(() => onCancel(), [onCancel]);
  useEscapeClose(cancel);
  const focus = useDialogFocus();
  return (
    <div className={styles.overlay} onClick={cancel}>
      <div className={styles.dialog} role="alertdialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} data-testid="locker-logout-confirm">
        <h2 className={styles.dialogTitle}>{title}</h2>
        <div className={styles.dialogActions}>
          <button ref={focus} type="button" className={styles.btn} onClick={cancel} data-testid="locker-logout-cancel">
            {t("locker.cancel")}
          </button>
          <button type="button" className={styles.btn} onClick={onConfirm} data-testid="locker-logout-yes">
            {confirm}
          </button>
        </div>
      </div>
    </div>
  );
}

/** "기록이 보이지 않나요?" — 0번 완주 · 배지 없음일 때만(대표 2026-11-30 · 부록 B). */
function ZeroRecordHint(): JSX.Element {
  const { t } = useT();
  const signIn = useAuthStore((s) => s.signInWithGoogle);
  return (
    <div className={styles.zeroHint} data-testid="locker-zero-hint">
      <p>{t("locker.zero.hint")}</p>
      <button
        type="button"
        className={styles.linkBtn}
        data-testid="locker-other-account"
        onClick={() => void signIn("account", { selectAccount: true }).catch(() => {})}
      >
        {t("locker.zero.otherAccount")}
      </button>
      <p className={styles.small}>{t("locker.zero.lostAccount")}</p>
    </div>
  );
}

/**
 * 배지를 처음 받은 순간 한 번: "축하해요! {배지 이름}을 받았어요." — 보이자마자 본 것으로 적는다(badgeSeen).
 * 문서가 처음 읽힌 뒤에만 판단한다(로딩 중 깜빡임 · 두 번 보임 방지).
 */
function Congrats({ uid, profile, earned }: { uid: string; profile: UserProfileDoc | null; earned: ReturnType<typeof earnedBadges> }): JSX.Element | null {
  const { t } = useT();
  const [shown, setShown] = useState<string | null>(null);
  const unseen = profile ? unseenBadges(earned, profile.badgeSeen) : [];
  const key = unseen.join(",");
  useEffect(() => {
    if (!profile || unseen.length === 0) return;
    const top = highestBadge(unseen);
    if (top) setShown(top);
    void markBadgesSeen(uid, [...(profile.badgeSeen ?? []), ...unseen]).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, uid]);
  if (!shown) return null;
  return (
    <p className={styles.congrats} role="status" data-testid="locker-congrats">
      {t("locker.badge.congrats", { badge: t(`locker.badge.${shown}` as "locker.badge.turquoise") })}
    </p>
  );
}
