"use client";

/**
 * 뉴스룸 작은 부품 (NEWS-4 PR 2 · 캔버스 ①) — 기사 그림 · 차트 그림 · 큰 기사 카드 · 기사 줄.
 * 그림이 없거나 깨지면 왕관 마크 칸 · 이름 첫 글자 칸을 그린다(빈 회색 상자 금지 — 지시서 §3 PR 2).
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { articleTitle, formatNewsDate } from "@/lib/arenaHome/arenaPicks";
import { localizedName, type NamedLike } from "@/lib/contestantName";
import { useT } from "@/lib/i18n/useT";
import { articleThumb } from "@/lib/news/newsroom";
import type { HomeArticle } from "@/lib/pitch/home";
import { avatarGlyph } from "@/lib/ranking/rateFormatter";
import styles from "./newsroom.module.css";

const CROWN = "/brand/wc48-crown-circle-outline.svg";

export function Thumb({ src, className }: { src: string | null; className: string }): JSX.Element {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const ok = Boolean(src) && !broken;
  return (
    <span className={`${styles.thumb} ${className}`} data-thumb={ok ? "photo" : "mark"}>
      {ok ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src as string} alt="" onError={() => setBroken(true)} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={CROWN} alt="" className={styles.thumbMark} />
      )}
    </span>
  );
}

/** 차트 1위 그림 — 차트 화면 아바타와 같은 주소. 없거나 깨지면 이름 첫 글자. */
export function ChartThumb({ entry, className }: { entry: NamedLike & { avatar: string }; className: string }): JSX.Element {
  const { lang } = useT();
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [entry.avatar]);
  return (
    <span className={`${styles.thumb} ${className}`}>
      {entry.avatar && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={entry.avatar} alt="" onError={() => setBroken(true)} />
      ) : (
        <span className={styles.thumbGlyph}>{avatarGlyph(localizedName(entry, lang))}</span>
      )}
    </span>
  );
}

export const articleHref = (a: HomeArticle): string => `/news/${encodeURIComponent(a.slug)}`;

/** 분류 이름(지면 짧은 이름 · D-135). 분류가 없는 옛 기사는 빈 글자. */
export function useSectionName(): (a: HomeArticle) => string {
  const { t } = useT();
  return (a) => (a.section ? t(`news.section.${a.section}`) : "");
}

const join = (...parts: (string | null | undefined)[]): string => parts.filter(Boolean).join(" · ");

/** 칸의 첫 기사 — 정사각 172 사진 + 분류 · 제목(3줄) · 부제(2줄) · "분야 · 날짜"(사진 바닥선). */
export function LeadCard({ article, area, testId }: { article: HomeArticle; area: string | null; testId: string }): JSX.Element {
  const { lang } = useT();
  const section = useSectionName()(article);
  return (
    <Link href={articleHref(article)} className={styles.lead} data-testid="news-list-item" data-card={testId} data-slug={article.slug}>
      <Thumb src={articleThumb(article)} className={styles.leadImg} />
      <span className={styles.leadText}>
        {section && <span className={styles.leadTag}>{section}</span>}
        <span className={styles.leadTitle}>{articleTitle(article.title, lang)}</span>
        <span className={styles.leadSub}>{articleTitle(article.subhead, lang)}</span>
        <span className={styles.meta} data-meta="">{join(area, formatNewsDate(article.publishedAtMs))}</span>
      </span>
    </Link>
  );
}

/** 그 아래 줄 — 96 사진 + 제목(2줄) · 부제(1줄) · "분류 · 날짜"(사진 바닥선). */
export function ArticleRow({ article, testId }: { article: HomeArticle; testId: string }): JSX.Element {
  const { lang } = useT();
  const section = useSectionName()(article);
  return (
    <Link href={articleHref(article)} className={styles.row} data-testid="news-list-item" data-card={testId} data-slug={article.slug}>
      <Thumb src={articleThumb(article)} className={styles.rowImg} />
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{articleTitle(article.title, lang)}</span>
        <span className={styles.rowSub}>{articleTitle(article.subhead, lang)}</span>
        <span className={styles.metaSmall} data-meta="">{join(section, formatNewsDate(article.publishedAtMs))}</span>
      </span>
    </Link>
  );
}
