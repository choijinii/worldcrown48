"use client";

/**
 * 라커룸 2칸 — 완주 기록 · 내 젬(런칭 때 (가)) · 내 배지 (LOCKER-1 PR B · 시안 Pre-launch 2a · 2c · 2e · 2t).
 *
 * 완주 수 = users/{uid}.completedRuns(서버만 쓴다 — onRunCompleted · 채우기 스크립트). 배지 계산 = lib/locker/badges.
 * 젬은 자리만: 젬 4개 흐리게 + "곧 열려요" — 숫자 · 버튼 · 토너먼트 상자 없음(계산 · 교환 · 만들기는 MVP 1.5).
 * 배지 그림 = 대표 승인 정본(public/brand/badge-* · gem-*) — 다시 그리지 않는다.
 */
import { useT } from "@/lib/i18n/useT";
import { BADGE_ORDER, earnedBadges, nextBadge, type BadgeId, type BadgeState } from "@/lib/locker/badges";
import styles from "./progress.module.css";

export const badgeSrc = (id: BadgeId, size: 48 | 96 | 192 = 96) => `/brand/badge-${id}-${size}.png`;

/** "{n}번 완주" — 승인 문구를 숫자 앞뒤로 갈라 숫자만 크게(시안). */
function splitCount(template: string): [string, string] {
  const i = template.indexOf("{n}");
  return i < 0 ? ["", template] : [template.slice(0, i), template.slice(i + 3)];
}

export function CompletedCard({ completedRuns }: { completedRuns: number }): JSX.Element {
  const { t } = useT();
  const [before, after] = splitCount(t("locker.completed.count", { n: "{n}" }));
  return (
    <section className={styles.card} data-testid="locker-completed" data-order="completed">
      <h2 className={styles.h2}>{t("locker.completed.title")}</h2>
      <p className={styles.count}>
        {before ? <span className={styles.unit}>{before}</span> : null}
        <span className={styles.big} data-testid="locker-completed-n">
          {completedRuns.toLocaleString("en-US")}
        </span>
        <span className={styles.unit}>{after}</span>
      </p>
    </section>
  );
}

export function GemsCard(): JSX.Element {
  const { t } = useT();
  return (
    <section className={styles.card} data-testid="locker-gems" data-order="gems">
      <h2 className={styles.h2}>{t("locker.gems.title")}</h2>
      <div className={styles.gemBox}>
        <div className={styles.gems} aria-hidden="true">
          {(["turquoise", "crimson", "amber", "navy"] as const).map((g) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={g} src={`/brand/gem-${g}.svg`} alt="" width={28} height={28} />
          ))}
        </div>
        <p className={styles.gemSoon}>{t("locker.gems.soon")}</p>
        <p className={styles.gemDesc}>{t("locker.gems.soonDesc")}</p>
      </div>
    </section>
  );
}

export function BadgesCard({ state }: { state: BadgeState }): JSX.Element {
  const { t } = useT();
  const earned = earnedBadges(state);
  const next = nextBadge(state);
  const name = (id: BadgeId) => t(`locker.badge.${id}` as "locker.badge.turquoise");
  const progress = next ? Math.min(1, state.completedRuns / next.target) : 1;

  return (
    <section className={styles.card} data-testid="locker-badges" data-order="badges">
      <div className={styles.head}>
        <h2 className={styles.h2}>{t("locker.badges.title")}</h2>
        <span className={styles.mono} data-testid="locker-badges-count">
          {earned.length} / {BADGE_ORDER.length}
        </span>
      </div>
      <div className={styles.badgeRow}>
        <div className={styles.owned}>
          {earned.length === 0 ? (
            <p className={styles.none}>{t("locker.badges.none")}</p>
          ) : (
            <ul className={styles.badgeList}>
              {BADGE_ORDER.map((id) => (
                <li key={id} className={styles.badge} data-earned={earned.includes(id) ? "" : undefined} data-testid={`locker-badge-${id}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={badgeSrc(id, 96)} alt="" width={56} height={56} />
                  <span>{name(id)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {next ? (
          <div className={styles.next} data-testid="locker-next-badge">
            <p className={styles.nextLine}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={badgeSrc(next.badge, 48)} alt="" width={20} height={20} />
              <span>{t("locker.badge.next", { badge: name(next.badge), n: next.remaining.toLocaleString("en-US") })}</span>
            </p>
            {next.amberExtra ? <p className={styles.extra}>{t("locker.badge.amberExtra")}</p> : null}
            <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={next.target} aria-valuenow={Math.min(state.completedRuns, next.target)}>
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className={styles.mono} style={{ textAlign: "right" }}>
              {Math.min(state.completedRuns, next.target).toLocaleString("en-US")} / {next.target.toLocaleString("en-US")}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
