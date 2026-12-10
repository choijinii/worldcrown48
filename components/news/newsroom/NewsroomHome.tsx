"use client";

/**
 * 뉴스룸 홈 `/news` (NEWS-4 PR 2 · 원장 D-136 · 캔버스 ① `outputs/design/NEWS-4_canvas_2026-12-09/Newsroom.dc.html`).
 *
 *   NEWS ROOM 제목 → 분야 탭(ALL · 공개 분야) + 기사 검색창
 *   → [왼쪽] 히어로(분류마다 최신 기사 · 5초) → 배너 `newsroom-hero-below`(728×90) → Latest News · Most Popular(칸마다 5)
 *     [오른쪽 372 · 세로선] 최신 차트 → 배너 `news-side`(300×250) → Global Trending   (NewsSide — 세 화면 공통)
 *   → 배너 `newsroom-list`(970×90) → 인기 토너먼트 4장
 *
 * 화이트 테마(D-40). 틀은 아레나 홈과 같은 폭(최대 1320 · 본문 + 오른쪽 372 · 사이 24). 1199 이하 = 오른쪽 칸이 아래로.
 * 분야 탭과 검색어는 주소(`?cat=` · `?q=`)에 남는다. 검색은 발행 기사 제목 · 부제 단순 거름(3언어 · 검색 서버 없음).
 * 기사가 하나도 없으면 히어로 · 두 칸 자리에 안내 하나만(빈 카드 금지).
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent, type MouseEvent } from "react";
import { BannerSlot } from "@/components/layout/BannerSlot";
import { usePageBannerVariant } from "@/components/layout/useBannerVariant";
import { VSThumb } from "@/components/thumbnail/VSThumb";
import { useCoverPair } from "@/components/thumbnail/useCoverPair";
import { arenaHomeHref } from "@/lib/arenaHome/arenaHome";
import { formatNewsDate } from "@/lib/arenaHome/arenaPicks";
import { useT } from "@/lib/i18n/useT";
import {
  articleArea,
  globalTrending,
  heroArticles,
  latestCharts,
  latestNews,
  mostPopular,
  newsroomHref,
  popularTournaments,
  readNewsroomParams,
  searchArticles,
} from "@/lib/news/newsroom";
import { byCategory, type HomeArticle } from "@/lib/pitch/home";
import { categoryChip } from "@/lib/records/chartList";
import { todayKST } from "@/lib/run/kstReset";
import { localizedTitle } from "@/lib/tournamentTitle";
import { NewsHero } from "./NewsHero";
import { NewsSide } from "./NewsSide";
import { ArticleRow, LeadCard } from "./parts";
import { useNewsroomData, type NewsroomTournament } from "./useNewsroomData";
import styles from "./newsroom.module.css";

function plainClick(e: MouseEvent): boolean {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

function Column({ head, items, areaOf, testId }: { head: string; items: HomeArticle[]; areaOf: (a: HomeArticle) => string | null; testId: string }) {
  const [first, ...rest] = items;
  return (
    <section className={styles.col} data-testid={`newsroom-col-${testId}`}>
      <h2 className={styles.colHead}>{head}</h2>
      <LeadCard article={first} area={areaOf(first)} testId={testId} />
      {rest.length > 0 && (
        <div className={styles.rows}>
          {rest.map((a) => (
            <ArticleRow key={a.slug} article={a} testId={testId} />
          ))}
        </div>
      )}
    </section>
  );
}

function TournamentCard({ tournament, chip }: { tournament: NewsroomTournament; chip: string | null }): JSX.Element {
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

export function NewsroomHome(): JSX.Element {
  const { t } = useT();
  const data = useNewsroomData();
  const bannerVariant = usePageBannerVariant();
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  const [urlLang, setUrlLang] = useState<string | null>(null);

  const categoryIds = useMemo(() => data.categories.map((c) => c.id), [data.categories]);
  // 주소의 ?cat= · ?q= — 분야 목록이 온 뒤에 읽는다(모르는 분야는 전체).
  useEffect(() => {
    const p = readNewsroomParams(window.location.search, categoryIds);
    setCat(p.cat);
    setQ(p.q);
    setTyped(p.q);
    setUrlLang(new URLSearchParams(window.location.search).get("lang"));
  }, [categoryIds]);

  const go = (next: { cat: string | null; q: string }) => {
    setCat(next.cat);
    setQ(next.q);
    window.history.replaceState(window.history.state, "", newsroomHref({ ...next, lang: urlLang }));
  };
  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    go({ cat, q: typed.trim() });
  };

  const areaOf = useCallback(
    (a: HomeArticle) => articleArea(a, data.categoryOf, data.categories),
    [data.categoryOf, data.categories],
  );
  const inCat = useMemo(() => byCategory(data.articles, data.categoryOf, cat), [data.articles, data.categoryOf, cat]);
  const found = searchArticles(inCat, q);
  const slides = useMemo(() => heroArticles(inCat), [inCat]);
  const latest = latestNews(inCat);
  const popular = mostPopular(inCat, data.viewsBySlug, todayKST(new Date(data.now)));
  const world = globalTrending(inCat);
  const charts = latestCharts(data.chartRows, cat);
  const tours = popularTournaments(data.open, data.runsTotalById, cat);

  const tabs: { id: string | null; label: string }[] = [
    { id: null, label: "ALL" },
    ...data.categories.map((c) => ({ id: c.id, label: (c.name.en || c.id).toUpperCase() })),
  ];
  const banner = (slot: "newsroom-hero-below" | "newsroom-list") =>
    bannerVariant && (
      <div className={styles.banner}>
        <BannerSlot slot={slot} variant={bannerVariant} />
      </div>
    );
  const empty = (
    <div className={styles.empty} data-testid="news-list-empty">
      {t("news.list.empty")}
    </div>
  );

  return (
    <main className={styles.page} data-theme="light" data-testid="newsroom-home">
      <div className={styles.inner}>
        <h1 className={styles.h1}>NEWS ROOM</h1>
        <div className={styles.bar}>
          <nav className={styles.tabs} aria-label={t("arenaHome.tabs.label")} data-testid="newsroom-tabs">
            {tabs.map((tab) => (
              <a
                key={tab.id ?? "all"}
                href={newsroomHref({ cat: tab.id, q, lang: urlLang })}
                className={styles.tab}
                aria-current={tab.id === cat ? "page" : undefined}
                data-testid={`newsroom-tab-${tab.id ? tab.id.toLowerCase() : "all"}`}
                onClick={(e) => {
                  if (!plainClick(e)) return;
                  e.preventDefault();
                  go({ cat: tab.id, q });
                }}
              >
                {tab.label}
              </a>
            ))}
          </nav>
          <form className={styles.search} role="search" onSubmit={onSearch} data-testid="newsroom-search">
            <input
              type="search"
              className={styles.searchInput}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={t("news.home.search")}
              aria-label={t("news.home.search")}
              data-testid="newsroom-search-input"
            />
            <button type="submit" className={styles.searchBtn} aria-label={t("news.home.search")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
            </button>
          </form>
        </div>

        <div className={styles.two}>
          <div className={styles.main}>
            {!data.loaded ? null : found ? (
              found.length > 0 ? (
                <div className={styles.rows} data-testid="newsroom-search-results">
                  {found.map((a) => (
                    <ArticleRow key={a.slug} article={a} testId="search" />
                  ))}
                </div>
              ) : (
                empty
              )
            ) : slides.length === 0 && latest.length === 0 ? (
              empty
            ) : (
              <>
                <NewsHero slides={slides} areaOf={areaOf} />
                {banner("newsroom-hero-below")}
                {latest.length > 0 && (
                  <div className={styles.cols}>
                    <Column head="Latest News" items={latest} areaOf={areaOf} testId="latest" />
                    <Column head="Most Popular" items={popular} areaOf={areaOf} testId="popular" />
                  </div>
                )}
              </>
            )}
          </div>
          <NewsSide charts={charts} world={world} areaOf={areaOf} />
        </div>

        {banner("newsroom-list")}

        {tours.length > 0 && (
          <section className={styles.tours} data-testid="newsroom-tours">
            <h2 className={styles.toursHead}>{t("news.home.popularTournaments")}</h2>
            <ul className={styles.tourGrid}>
              {tours.map((x) => (
                <TournamentCard key={x.id} tournament={x} chip={categoryChip(x.category, data.categories)} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
