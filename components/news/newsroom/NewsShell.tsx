"use client";

/**
 * 뉴스룸 틀 (NEWS-4 PR 3 · D-136 · 캔버스 ② · ③) — 기사 페이지와 분류 목록이 같이 쓰는 겉 틀.
 *
 *   공통 머리(NewsHead) → [왼쪽] 그 화면의 본문 · [오른쪽 372 · 세로선] 공통 칸(NewsSide + 세로 배너 300×600)
 *   → 인기 토너먼트 4장
 *
 * 자료는 뉴스룸 홈과 같은 한 벌(`useNewsroomData` — 새 쿼리 없음)을 쓰는 화면이 읽어 넘긴다.
 * 화이트 테마(D-40) · 틀 폭은 홈과 같다.
 */
import { useCallback, type MouseEvent, type ReactNode } from "react";
import { useT } from "@/lib/i18n/useT";
import { articleArea, globalTrending, latestCharts, popularTournaments } from "@/lib/news/newsroom";
import type { NewsSection } from "@/lib/news/newsSection";
import { byCategory, type HomeArticle } from "@/lib/pitch/home";
import { categoryChip } from "@/lib/records/chartList";
import { NewsHead } from "./NewsHead";
import { NewsSide } from "./NewsSide";
import { TournamentCard } from "./parts";
import type { NewsroomData } from "./useNewsroomData";
import styles from "./newsroom.module.css";

export type AreaOf = (a: { tournamentId?: string | null; category?: string | null }) => string | null;

export function useAreaOf(data: NewsroomData): AreaOf {
  return useCallback((a) => articleArea(a, data.categoryOf, data.categories), [data.categoryOf, data.categories]);
}

export function NewsShell({
  testId,
  data,
  section,
  cat,
  areaHref,
  onArea,
  children,
}: {
  testId: string;
  data: NewsroomData;
  section: NewsSection | null;
  cat: string | null;
  areaHref: (cat: string | null, lang: string | null) => string;
  onArea?: (cat: string | null, e: MouseEvent) => void;
  children: ReactNode;
}): JSX.Element {
  const { t } = useT();
  const areaOf = useAreaOf(data);
  const inCat: HomeArticle[] = byCategory(data.articles, data.categoryOf, cat);
  const tours = popularTournaments(data.open, data.runsTotalById, cat);

  return (
    <main className={styles.page} data-theme="light" data-testid={testId}>
      <div className={styles.inner}>
        <NewsHead categories={data.categories} cat={cat} section={section} areaHref={areaHref} onArea={onArea} />
        <div className={styles.two}>
          <div className={styles.main}>{children}</div>
          <NewsSide charts={latestCharts(data.chartRows, cat)} world={globalTrending(inCat)} areaOf={areaOf} tall />
        </div>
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
