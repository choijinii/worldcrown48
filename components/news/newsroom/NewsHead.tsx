"use client";

/**
 * 뉴스룸 공통 머리 (NEWS-4 PR 3 · D-136 · 캔버스 ② · ③) — 기사 페이지와 분류 목록이 같이 쓴다.
 *
 *   첫 줄   NEWS(뉴스룸 홈으로) + 분야 탭(ALL · 공개 분야)
 *   둘째 줄 분류 7개 탭(지금 분류 = 금색 밑줄) + 오른쪽 끝 기사 검색창(260)
 *
 * 언어 단추는 여기 없다(전역 메뉴바가 가진다). 검색은 뉴스룸 홈의 검색(`/news?q=`)으로 보낸다 —
 * 검색 규칙은 홈 하나뿐. 화면 언어(`?lang=`)는 주소에 남긴다.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type MouseEvent } from "react";
import { useT } from "@/lib/i18n/useT";
import { NEWS_SECTIONS, sectionHref, type NewsSection } from "@/lib/news/newsSection";
import { newsroomHref } from "@/lib/news/newsroom";
import type { CategoryDoc } from "@/lib/taxonomy/category";
import styles from "./newsroom.module.css";

export function NewsHead({
  categories,
  cat,
  section,
  areaHref,
  onArea,
}: {
  categories: CategoryDoc[];
  /** 지금 분야 탭(null = ALL). */
  cat: string | null;
  /** 지금 분류(금색 밑줄). 분류가 없는 옛 기사는 null. */
  section: NewsSection | null;
  /** 분야 탭이 가는 주소. */
  areaHref: (cat: string | null, lang: string | null) => string;
  /** 있으면 분야 탭을 눌렀을 때 화면 안에서 바꾼다(분류 목록). 없으면 그 주소로 간다(기사 페이지). */
  onArea?: (cat: string | null, e: MouseEvent) => void;
}): JSX.Element {
  const { t } = useT();
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [urlLang, setUrlLang] = useState<string | null>(null);
  useEffect(() => setUrlLang(new URLSearchParams(window.location.search).get("lang")), []);

  const withLang = (href: string) => (urlLang ? `${href}?lang=${encodeURIComponent(urlLang)}` : href);
  const tabs: { id: string | null; label: string }[] = [
    { id: null, label: "ALL" },
    ...categories.map((c) => ({ id: c.id, label: (c.name.en || c.id).toUpperCase() })),
  ];
  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    router.push(newsroomHref({ cat: null, q: typed, lang: urlLang }));
  };

  return (
    <header data-testid="news-head">
      <div className={styles.headTop}>
        <Link href={withLang("/news")} className={styles.headBrand} data-testid="news-head-brand">
          NEWS
        </Link>
        <nav className={styles.tabs} aria-label={t("arenaHome.tabs.label")} data-testid="news-head-areas">
          {tabs.map((tab) => (
            <a
              key={tab.id ?? "all"}
              href={areaHref(tab.id, urlLang)}
              className={styles.tab}
              aria-current={tab.id === cat ? "page" : undefined}
              data-testid={`news-head-area-${tab.id ? tab.id.toLowerCase() : "all"}`}
              onClick={onArea ? (e) => onArea(tab.id, e) : undefined}
            >
              {tab.label}
            </a>
          ))}
        </nav>
      </div>
      <div className={styles.headSections}>
        <nav className={styles.sectionTabs} aria-label={t("news.list.title")} data-testid="news-head-sections">
          {NEWS_SECTIONS.map((s) => (
            <Link
              key={s}
              href={withLang(sectionHref(s))}
              className={styles.sectionTab}
              aria-current={s === section ? "page" : undefined}
              data-testid={`news-head-section-${s}`}
            >
              {t(`news.section.${s}`)}
            </Link>
          ))}
        </nav>
        <form className={styles.search} role="search" onSubmit={onSearch} data-testid="news-head-search">
          <input
            type="search"
            className={styles.searchInput}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={t("news.home.search")}
            aria-label={t("news.home.search")}
            data-testid="news-head-search-input"
          />
          <button type="submit" className={styles.searchBtn} aria-label={t("news.home.search")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
          </button>
        </form>
      </div>
    </header>
  );
}
