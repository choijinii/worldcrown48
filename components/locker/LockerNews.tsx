"use client";

/**
 * LockerNews — 라커룸 3칸 "관심 카테고리 뉴스" 기사 3개 (LOCKER-1 PR C · 지시서 §4-9 · 대표 12-03 '가').
 *
 * 고르기 = pickLockerNews(관심 카테고리 · 맞는 기사가 없으면 전체 최신 3개). 한 줄 = 카테고리 · 제목 · 날짜 ·
 * 오른쪽 그림(시안 2a) → `/news/{slug}`. 기사가 하나도 없으면 아레나 홈과 같은 "뉴스 없음".
 * 300×250(locker-side)은 부모(LockerAccount)가 이 목록 바로 다음에 둔다.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import type { Lang } from "@/lib/cookieConsent";
import { loadCategories } from "@/lib/taxonomy/loadCategories";
import { articleTitle, formatNewsDate } from "@/lib/arenaHome/arenaPicks";
import { articleCategory, pickLockerNews, type LockerArticle } from "@/lib/locker/lockerNews";
import { loadLockerNews } from "@/lib/locker/lockerNewsData";
import styles from "./lockerNews.module.css";

export function LockerNews({ favorites }: { favorites: readonly string[] }): JSX.Element | null {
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

  if (!data) return null;
  const picked = pickLockerNews(data.articles, data.categoryOf, favorites);

  if (picked.length === 0) {
    return (
      <div className={styles.empty} data-testid="locker-news-empty">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wc48-crown-circle-outline.svg" alt="" className={styles.emptyIcon} />
        <span className={styles.emptyTitle}>{t("arenaHome.news.empty.title")}</span>
        <span className={styles.emptyBody}>{t("arenaHome.news.empty.body")}</span>
      </div>
    );
  }

  return (
    <ul className={styles.list} data-testid="locker-news-list">
      {picked.map((a) => {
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
      })}
    </ul>
  );
}
