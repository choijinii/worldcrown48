/**
 * ProfilePill — 사진 원 + 이름 알약 (LOCKER-1 · 시안 2p).
 * 바탕 --color-profile-pill · 이름 --color-profile-name · 사진 없으면 원 --color-profile-dot + 첫 글자.
 * 크기: nav(메뉴바 36 · 휴대폰 30 은 navbar.css) · locker(라커룸 56 · 휴대폰 48).
 */
import styles from "./profilePill.module.css";

export function ProfilePill({
  name,
  photo,
  initial,
  size,
  testId,
  badge,
}: {
  name: string;
  photo: string | null;
  initial: string;
  size: "nav" | "locker";
  testId?: string;
  /** LOCKER-1 PR B — 라커룸 프로필에서만: 가진 것 중 가장 높은 배지 하나(작게 · 살짝 반짝임). */
  badge?: { src: string; label: string } | null;
}): JSX.Element {
  return (
    <span className={styles.pill} data-size={size} data-testid={testId}>
      <span className={styles.dot} aria-hidden="true" data-has-photo={photo ? "" : undefined}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className={styles.photo} />
        ) : (
          initial
        )}
      </span>
      <span className={styles.name}>{name}</span>
      {badge ? (
        <span className={styles.badge} data-testid={testId ? `${testId}-badge` : undefined} title={badge.label}>
          <span className={styles.halo} aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={badge.src} alt={badge.label} />
        </span>
      ) : null}
    </span>
  );
}
