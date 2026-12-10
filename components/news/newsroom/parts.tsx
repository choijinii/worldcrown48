"use client";

/**
 * 뉴스룸 작은 부품 (NEWS-4 PR 2 · 캔버스 ①) — 기사 그림 · 차트 그림 · 큰 기사 카드 · 기사 줄.
 * 그림이 없거나 깨지면 왕관 마크 칸 · 이름 첫 글자 칸을 그린다(빈 회색 상자 금지 — 지시서 §3 PR 2).
 */
import Link from "next/link";
import { useEffect, useState, type MouseEvent } from "react";
import { VSThumb } from "@/components/thumbnail/VSThumb";
import { useCoverPair } from "@/components/thumbnail/useCoverPair";
import { arenaHomeHref } from "@/lib/arenaHome/arenaHome";
import { articleTitle, formatNewsDate } from "@/lib/arenaHome/arenaPicks";
import { localizedName, type NamedLike } from "@/lib/contestantName";
import { useT } from "@/lib/i18n/useT";
import { articleThumb } from "@/lib/news/newsroom";
import type { HomeArticle } from "@/lib/pitch/home";
import { avatarGlyph } from "@/lib/ranking/rateFormatter";
import { pageNumbers } from "@/lib/news/sectionList";
import { localizedTitle } from "@/lib/tournamentTitle";
import type { NewsroomTournament } from "./useNewsroomData";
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

/** 새 창 · 새 탭으로 여는 누름(⌘ · Ctrl · 가운데 단추)은 브라우저에 맡긴다. */
export function plainClick(e: MouseEvent): boolean {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

/** 분류 목록의 한 줄(캔버스 ③) — 150×112 사진 + 제목(2줄) · 부제(2줄) · "분야 · 날짜 발표"(사진 바닥선). */
export function SectionRow({ article, area, testId }: { article: HomeArticle; area: string | null; testId: string }): JSX.Element {
  const { t, lang } = useT();
  const date = formatNewsDate(article.publishedAtMs);
  return (
    <Link href={articleHref(article)} className={styles.secRow} data-testid="news-list-item" data-card={testId} data-slug={article.slug}>
      <Thumb src={articleThumb(article)} className={styles.secRowImg} />
      <span className={styles.secRowText}>
        <span className={styles.secRowTitle}>{articleTitle(article.title, lang)}</span>
        <span className={styles.secRowSub}>{articleTitle(article.subhead, lang)}</span>
        <span className={styles.metaSmall} data-meta="">{join(area, date ? t("news.home.announced", { date }) : "")}</span>
      </span>
    </Link>
  );
}

/**
 * 쪽 번호 줄(캔버스 ③) — 한 쪽뿐이면 그리지 않는다. 지금 쪽 = 남색 바탕 · 앞뒤에 [‹ 이전] · [다음 ›].
 * 누르면 `onGo`(주소만 바꾸고 화면은 그대로) · 새 탭으로 열 때는 `hrefOf` 주소.
 */
export function Pager({
  page,
  pageCount,
  hrefOf,
  onGo,
  testId,
}: {
  page: number;
  pageCount: number;
  hrefOf: (page: number) => string;
  onGo: (page: number) => void;
  testId: string;
}): JSX.Element | null {
  const { t } = useT();
  const numbers = pageNumbers(page, pageCount);
  if (numbers.length === 0) return null;
  const link = (n: number, label: string, className: string, aria: string | undefined, id: string) => (
    <a
      href={hrefOf(n)}
      className={className}
      aria-label={aria}
      data-testid={`${testId}-${id}`}
      onClick={(e) => {
        if (!plainClick(e)) return;
        e.preventDefault();
        onGo(n);
      }}
    >
      {label}
    </a>
  );
  return (
    <nav className={styles.pager} aria-label={t("news.pager.page", { n: page })} data-testid={testId} data-page={page}>
      {page > 1 && link(page - 1, t("news.pager.prev"), styles.pagerStep, undefined, "prev")}
      {numbers.map((n, i) =>
        n === null ? (
          <span key={`gap-${i}`} className={styles.pagerGap} aria-hidden="true">
            …
          </span>
        ) : n === page ? (
          <span key={n} className={styles.pagerNow} aria-current="page" aria-label={t("news.pager.page", { n })}>
            {n}
          </span>
        ) : (
          <span key={n}>{link(n, String(n), styles.pagerNum, t("news.pager.page", { n }), `page-${n}`)}</span>
        ),
      )}
      {page < pageCount && link(page + 1, t("news.pager.next"), styles.pagerStep, undefined, "next")}
    </nav>
  );
}

/** 인기 토너먼트 카드 — 대표 매치 그림 + 대회 이름 · "분야 · 마감" · [참가하기]. 뉴스룸 세 화면 공통. */
export function TournamentCard({ tournament, chip }: { tournament: NewsroomTournament; chip: string | null }): JSX.Element {
  const { t, lang } = useT();
  const cover = useCoverPair(tournament.id, tournament.thumbnailPair, tournament.mediaTakedownAt);
  const deadline = formatNewsDate(tournament.deadlineMs);
  return (
    <li className={styles.tourCard} data-testid="newsroom-tour-card" data-tid={tournament.id}>
      <VSThumb a={cover.a} b={cover.b} onBroken={cover.onBroken} testId={`newsroom-tour-cover-${tournament.id}`} />
      <div className={styles.tourBody}>
        <span className={styles.tourName}>{localizedTitle(tournament, lang)}</span>
        <span className={styles.meta}>
          {[chip, deadline ? t("arenaHome.deadline", { date: deadline }) : ""].filter(Boolean).join(" · ")}
        </span>
        <Link href={arenaHomeHref({ t: tournament.id })} className={styles.tourPick} data-testid="newsroom-tour-pick">
          {t("pitch.card.cta")}
        </Link>
      </div>
    </li>
  );
}
