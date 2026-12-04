"use client";

/**
 * LockerNews — 라커룸 3칸 "관심 카테고리 뉴스" (LOCKER-1 PR C · 고침 2026-12-04 대표 눈검사).
 *
 * 배치(대표 승인 2026-11-27) = 기사 3개 → 300×250(locker-side · 부모가 banner 로 넘김) → 그 아래 기사 3개.
 * 고르기 = pickLockerNews(관심 카테고리 먼저 · 모자라면 전체 최신). 한 줄 = 카테고리 · 제목 · 날짜 · 오른쪽 그림
 * → `/news/{slug}`. 기사가 하나도 없으면 아레나 홈과 같은 "뉴스 없음" 다음에 배너.
 */
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/useT";
import type { Lang } from "@/lib/cookieConsent";
import { loadCategories } from "@/lib/taxonomy/loadCategories";
import { articleTitle, formatNewsDate } from "@/lib/arenaHome/arenaPicks";
import { articleCategory, pickLockerNews, splitLockerNews, type LockerArticle } from "@/lib/locker/lockerNews";
import { loadLockerNews } from "@/lib/locker/lockerNewsData";
import styles from "./lockerNews.module.css";

export function LockerNews({ favorites, banner }: { favorites: readonly string[]; banner: ReactNode }): JSX.Element {
  const { t, lang } = useT();
  const [data, setData] = useState<{ articles: LockerArticle[]; categoryOf: Record<string, string> } | null>(null);
  const [names, setNames] = useState<Record<string, Record<Lang, string>>>({});

  useEffect(() => {
    let alive = true;
    void loadLockerNews()
      .then((d) => alive && setData(d))
      .catch(() => alive && setData({ articles: [], categoryOf: {} }));
    void loadCategories()
      .then((all) => {
        if (!alive) return;
        const m: Record<string, Record<Lang, string>> = {};
        for (const c of all) m[c.id] = c.name;
        setNames(m);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  if (!data) return <>{banner}</>;
  const { top, below } = splitLockerNews(pickLockerNews(data.articles, data.categoryOf, favorites));

  if (top.length === 0) {
    return (
      <>
        <div className={styles.empty} data-testid="locker-news-empty">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/wc48-crown-circle-outline.svg" alt="" className={styles.emptyIcon} />
          <span className={styles.emptyTitle}>{t("arenaHome.news.empty.title")}</span>
          <span className={styles.emptyBody}>{t("arenaHome.news.empty.body")}</span>
        </div>
        {banner}
      </>
    );
  }

  const row = (a: LockerArticle) => {
    const cat = articleCategory(a, data.categoryOf);
    return (
      <li key={a.slug}>
        <Link href={`/news/${encodeURIComponent(a.slug)}`} className={styles.item} data-testid="locker-news-item" data-slug={a.slug}>
          <span className={styles.text}>
            {cat ? <span className={styles.cat}>{names[cat]?.[lang as Lang] || cat}</span> : null}
            <span className={styles.title}>{articleTitle(a.title, lang as Lang)}</span>
            <span className={styles.when}>{formatNewsDate(a.publishedAtMs)}</span>
          </span>
          {a.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={a.thumb} alt="" className={styles.thumb} />
          ) : (
            <span className={styles.thumb} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/wc48-crown-circle-outline.svg" alt="" className={styles.thumbIcon} />
            </span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <>
      <ul className={styles.list} data-testid="locker-news-list">
        {top.map(row)}
      </ul>
      {banner}
      {below.length > 0 ? (
        <ul className={`${styles.list} ${styles.belowList}`} data-testid="locker-news-list-below">
          {below.map(row)}
        </ul>
      ) : null}
    </>
  );
}
