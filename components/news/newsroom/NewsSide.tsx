"use client";

/**
 * 뉴스룸 오른쪽 칸 (NEWS-4 PR 2 · D-136) — 뉴스룸 홈 · 기사 페이지 · 분류 목록이 **같이 쓰는 부품 하나**.
 *
 *   ① 최신 차트 5 — 첫 칸 사진 176×110(다른 칸의 두 배) + 대회 이름(2줄) · 1위 · 발표 시각 / 나머지 88×55 · 발표 시각은 사진 바닥선
 *   ② 배너 300×250 — 자리 `news-side`
 *   ③ Global Trending 5 — 외신 최신 5 · 88×88 사진 왼쪽 위 번호(남색 바탕 · 금색 숫자) · 제목(2줄) · 부제(1줄) · "분야 · TIOZ · 날짜"
 *   ④ 배너 300×600 — 자리 `news-side-tall` · 기사 페이지와 분류 목록에만(`tall`) · 휴대폰(599 이하)에서는 그리지 않는다(PR 3)
 *
 * 차트도 외신도 없으면 그 구역 제목째 그리지 않는다(빈 카드 금지). 발표 시각 글은 차트 화면의 기존 문구 그대로.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { BannerSlot } from "@/components/layout/BannerSlot";
import { articleTitle, formatNewsDate } from "@/lib/arenaHome/arenaPicks";
import { localizedName } from "@/lib/contestantName";
import { useT } from "@/lib/i18n/useT";
import { articleThumb } from "@/lib/news/newsroom";
import type { ChartPickRow, HomeArticle } from "@/lib/pitch/home";
import { WORLD_PRESS_MEDIA_NAME } from "@/lib/pitch/worldPress";
import { lastRankingUpdate } from "@/lib/ranking/lastRankingUpdate";
import { localizedTitle } from "@/lib/tournamentTitle";
import { ChartThumb, Thumb, articleHref } from "./parts";
import styles from "./newsroom.module.css";

const chartHref = (id: string): string => `/arena/${encodeURIComponent(id)}/ranking`;

function Updated({ generatedAtMs }: { generatedAtMs: number }): JSX.Element | null {
  const { t } = useT();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  if (!generatedAtMs || now === null) return null;
  const u = lastRankingUpdate(generatedAtMs, now);
  return <span className={styles.chartTime}>{t(`ranking.updated.${u.day}`, { time: u.time, date: u.date })}</span>;
}

/** 휴대폰 폭이 아닌가 — 첫 그리기는 "아님"(세로 배너를 휴대폰에서 읽지도 그리지도 않게). */
function useWiderThanPhone(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 600px)");
    const apply = () => setWide(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return wide;
}

export function NewsSide({
  charts,
  world,
  areaOf,
  tall = false,
}: {
  charts: ChartPickRow[];
  world: HomeArticle[];
  areaOf: (a: HomeArticle) => string | null;
  /** 맨 아래 세로 배너 300×600 을 그리는가(기사 페이지 · 분류 목록). */
  tall?: boolean;
}): JSX.Element {
  const { t, lang } = useT();
  const wide = useWiderThanPhone();
  const [first, ...rest] = charts;
  return (
    <aside className={styles.side} data-testid="news-side">
      {first && (
        <section data-testid="news-side-charts">
          <h2 className={styles.sideHead}>{t("news.home.latestCharts")}</h2>
          <Link href={chartHref(first.id)} className={styles.chartFirst} data-testid="news-side-chart" data-tid={first.id}>
            <ChartThumb entry={first.top[0]} className={styles.chartFirstImg} />
            <span className={styles.chartFirstText}>
              <span className={styles.chartFirstName}>{localizedTitle(first, lang)}</span>
              <span className={styles.chartTop}>
                {t("news.home.top1")} · {localizedName(first.top[0], lang)}
              </span>
              <Updated generatedAtMs={first.generatedAtMs} />
            </span>
          </Link>
          {rest.map((c) => (
            <Link key={c.id} href={chartHref(c.id)} className={styles.chartRow} data-testid="news-side-chart" data-tid={c.id}>
              <ChartThumb entry={c.top[0]} className={styles.chartRowImg} />
              <span className={styles.chartRowText}>
                <span className={styles.chartRowName}>{localizedTitle(c, lang)}</span>
                <Updated generatedAtMs={c.generatedAtMs} />
              </span>
            </Link>
          ))}
        </section>
      )}
      <BannerSlot slot="news-side" variant="rect" className={styles.sideBanner} />
      {world.length > 0 && (
        <section data-testid="news-side-world">
          <h2 className={styles.sideHead}>Global Trending</h2>
          {world.map((w, i) => (
            <Link key={w.slug} href={articleHref(w)} className={styles.worldRow} data-testid="news-list-item" data-card="world" data-slug={w.slug}>
              <span className={styles.worldImgBox}>
                <Thumb src={articleThumb(w)} className={styles.worldImg} />
                <span className={styles.worldNo}>{i + 1}</span>
              </span>
              <span className={styles.worldText}>
                <span className={styles.worldTitle}>{articleTitle(w.title, lang)}</span>
                <span className={styles.worldSub}>{articleTitle(w.subhead, lang)}</span>
                <span className={styles.metaSmall} data-meta="">
                  {[areaOf(w), WORLD_PRESS_MEDIA_NAME, formatNewsDate(w.publishedAtMs)].filter(Boolean).join(" · ")}
                </span>
              </span>
            </Link>
          ))}
        </section>
      )}
      {tall && wide && <BannerSlot slot="news-side-tall" variant="tall" className={styles.sideTall} />}
    </aside>
  );
}
