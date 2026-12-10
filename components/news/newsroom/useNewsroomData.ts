"use client";

/**
 * 뉴스룸 화면(홈 · 기사 페이지 · 분류 목록)이 함께 쓰는 자료 한 벌 (NEWS-4 PR 2 · D-136).
 *
 * 읽는 길은 피치 홈과 같다 — 대회 목록은 실시간 구독(pitchStore · 공개 규칙 `isPublicTournament`),
 * 분야 · 발행 기사(최신 60) · 조회 칸은 한 번(`loadPitchHome`), 차트 캐시는 대회마다 한 문서(`loadHomeCaches`).
 * 새 쿼리 · 새 색인 · 새 규칙 없음.
 */
import { useEffect, useMemo, useState } from "react";
import { currentDeployEnv } from "@/lib/deployEnv";
import { toMs } from "@/lib/news/articleRecord";
import { chartRows, openTournaments, type ChartPickRow, type HomeArticle } from "@/lib/pitch/home";
import { loadHomeCaches, loadPitchHome, type HomeCache, type PitchHomeData } from "@/lib/pitch/homeData";
import { usePitchStore } from "@/lib/pitch/pitchStore";
import type { ArticleViews } from "@/lib/news/articleViews";
import type { CategoryDoc } from "@/lib/taxonomy/category";
import type { Tournament } from "@/lib/types/tournament";

export type NewsroomTournament = Tournament & { deadlineMs: number | null; createdAtMs: number | null };

export interface NewsroomData {
  /** 기사 읽기가 끝났는가 — 끝나기 전에는 "기사 없음"을 말하지 않는다. */
  loaded: boolean;
  categories: CategoryDoc[];
  articles: HomeArticle[];
  viewsBySlug: Record<string, ArticleViews>;
  /** 공개 대회 id → 분야. */
  categoryOf: Record<string, string>;
  /** 마감 시각 전의 공개 대회. */
  open: NewsroomTournament[];
  runsTotalById: Record<string, number>;
  chartRows: ChartPickRow[];
  now: number;
}

const EMPTY: PitchHomeData = { categories: [], promo: { videoUrl: null, posterUrl: null }, articles: [], viewsBySlug: {} };

export function useNewsroomData(): NewsroomData {
  const raw = usePitchStore((s) => s.tournaments);
  const subscribe = usePitchStore((s) => s.subscribeToTrending);
  const [home, setHome] = useState<PitchHomeData>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [caches, setCaches] = useState<Record<string, HomeCache>>({});
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => setNow(Date.now()), []);
  useEffect(() => subscribe(), [subscribe]);
  useEffect(() => {
    let alive = true;
    loadPitchHome()
      .then((d) => alive && setHome(d))
      .catch(() => undefined)
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  const tours: NewsroomTournament[] = useMemo(
    () => raw.map((t) => ({ ...t, deadlineMs: toMs(t.tournamentDeadline), createdAtMs: toMs(t.createdAt) })),
    [raw],
  );
  const idsKey = tours.map((t) => t.id).sort().join(",");
  useEffect(() => {
    if (!idsKey) return;
    let alive = true;
    loadHomeCaches(idsKey.split(","))
      .then((c) => alive && setCaches(c))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [idsKey]);

  const env = currentDeployEnv();
  const open = useMemo(() => openTournaments(tours, now, env), [tours, now, env]);
  const rows = useMemo(() => chartRows(tours, caches, now, env), [tours, caches, now, env]);
  const runsTotalById = useMemo(
    () => Object.fromEntries(Object.entries(caches).map(([id, c]) => [id, c.runsTotal])),
    [caches],
  );
  const categoryOf = useMemo(() => {
    const m: Record<string, string> = {};
    for (const t of tours) if (t.category) m[t.id] = t.category;
    return m;
  }, [tours]);

  return {
    loaded,
    categories: home.categories,
    articles: home.articles,
    viewsBySlug: home.viewsBySlug,
    categoryOf,
    open,
    runsTotalById,
    chartRows: rows,
    now,
  };
}
