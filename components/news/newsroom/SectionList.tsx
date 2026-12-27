"use client";

/**
 * 분류 목록 `/news/section/[key]` (NEWS-4 PR 3 · 원장 D-136 · 캔버스 ③ `outputs/design/NEWS-4_canvas_2026-12-09/Category.dc.html`).
 *
 *   공통 머리 → h1 = 분류 이름 → 전광판(그 분류 최신 5장) → 배너 `news-section-hero-below`(728×90 · NEWS-14) → 두 칸 Latest News · Most Popular(칸마다 10줄 · 넘으면 쪽 번호 — 칸마다 따로)
 *   → 배너 `news-section-below`(728×90) · 오른쪽 공통 칸 + 세로 배너 · 인기 토너먼트   (틀 = NewsShell)
 *
 * 분야 탭 · 쪽 번호는 주소(`?cat=` · `?p=` · `?pp=`)에 남는다. 그 분류에 기사가 없으면 안내 한 줄만(전광판 · 그 아래 배너도 없음 · 빈 카드 금지).
 * 고르기 규칙은 전부 lib/news/sectionList(순수 · 유닛 시험).
 */
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { BannerSlot } from "@/components/layout/BannerSlot";
import { usePageBannerVariant } from "@/components/layout/useBannerVariant";
import { useT } from "@/lib/i18n/useT";
import type { NewsSection } from "@/lib/news/newsSection";
import { pageOf, readSectionParams, sectionHero, sectionLatest, sectionListHref, sectionPopular, type SectionParams } from "@/lib/news/sectionList";
import type { HomeArticle } from "@/lib/pitch/home";
import { todayKST } from "@/lib/run/kstReset";
import { NewsHero } from "./NewsHero";
import { NewsShell, useAreaOf, type AreaOf } from "./NewsShell";
import { Pager, SectionRow, plainClick } from "./parts";
import { useNewsroomData, type NewsroomData } from "./useNewsroomData";
import styles from "./newsroom.module.css";

const FIRST: SectionParams = { cat: null, latestPage: 1, popularPage: 1 };

function Body({
  section,
  data,
  areaOf,
  params,
  hrefOf,
  go,
}: {
  section: NewsSection;
  data: NewsroomData;
  areaOf: AreaOf;
  params: SectionParams;
  hrefOf: (next: SectionParams) => string;
  go: (next: SectionParams) => void;
}): JSX.Element {
  const { t } = useT();
  const bannerVariant = usePageBannerVariant();
  const latestAll = useMemo(
    () => sectionLatest(data.articles, section, data.categoryOf, params.cat),
    [data.articles, data.categoryOf, section, params.cat],
  );
  const popularAll = sectionPopular(latestAll, data.viewsBySlug, todayKST(new Date(data.now)));
  const slides = useMemo(() => sectionHero(latestAll), [latestAll]);
  const latest = pageOf(latestAll, params.latestPage);
  const popular = pageOf(popularAll, params.popularPage);

  const column = (head: string, testId: string, pg: { items: HomeArticle[]; page: number; pageCount: number }, key: "latestPage" | "popularPage") => (
    <section className={styles.col} data-testid={`section-col-${testId}`}>
      <h2 className={styles.secColHead}>{head}</h2>
      {pg.items.map((a) => (
        <SectionRow key={a.slug} article={a} area={areaOf(a)} testId={testId} />
      ))}
      <Pager
        page={pg.page}
        pageCount={pg.pageCount}
        hrefOf={(n) => hrefOf({ ...params, [key]: n })}
        onGo={(n) => go({ ...params, [key]: n })}
        testId={`section-pager-${testId}`}
      />
    </section>
  );

  const banner = (slot: "news-section-hero-below" | "news-section-below") =>
    bannerVariant && (
      <div className={styles.banner}>
        <BannerSlot slot={slot} variant={bannerVariant} />
      </div>
    );

  return (
    <>
      <h1 className={styles.secH1} data-testid="section-title">
        {t(`news.section.${section}`)}
      </h1>
      {!data.loaded ? null : latestAll.length === 0 ? (
        <p className={styles.secEmpty} data-testid="section-empty">
          {t("news.section.empty")}
        </p>
      ) : (
        <>
          {/* 분야를 바꾸면 첫 장부터 다시 */}
          <NewsHero key={params.cat ?? "all"} slides={slides} areaOf={areaOf} />
          {banner("news-section-hero-below")}
          <div className={styles.secCols}>
            {column("Latest News", "latest", latest, "latestPage")}
            {column("Most Popular", "popular", popular, "popularPage")}
          </div>
        </>
      )}
      {banner("news-section-below")}
    </>
  );
}

export function SectionList({ section }: { section: NewsSection }): JSX.Element {
  const data = useNewsroomData();
  const areaOf = useAreaOf(data);
  const [params, setParams] = useState<SectionParams>(FIRST);
  const [urlLang, setUrlLang] = useState<string | null>(null);
  const idsKey = data.categories.map((c) => c.id).join(",");

  // 주소의 ?cat= · ?p= · ?pp= — 분야 목록이 온 뒤에 읽는다(모르는 분야는 전체).
  useEffect(() => {
    setParams(readSectionParams(window.location.search, idsKey ? idsKey.split(",") : []));
    setUrlLang(new URLSearchParams(window.location.search).get("lang"));
  }, [idsKey]);

  const hrefOf = (next: SectionParams) => sectionListHref(section, { ...next, lang: urlLang });
  const go = (next: SectionParams) => {
    setParams(next);
    window.history.replaceState(window.history.state, "", hrefOf(next));
  };
  const onArea = (cat: string | null, e: MouseEvent) => {
    if (!plainClick(e)) return;
    e.preventDefault();
    go({ cat, latestPage: 1, popularPage: 1 });
  };

  return (
    <NewsShell
      testId="news-section"
      data={data}
      section={section}
      cat={params.cat}
      areaHref={(cat, lang) => sectionListHref(section, { cat, latestPage: 1, popularPage: 1, lang })}
      onArea={onArea}
    >
      <Body section={section} data={data} areaOf={areaOf} params={params} hrefOf={hrefOf} go={go} />
    </NewsShell>
  );
}
