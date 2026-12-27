"use client";

/**
 * 뉴스룸 분류 줄 (NEWS-4 PR 3 · D-136 → NEWS-14 에서 한 부품으로) — 뉴스룸 홈 · 기사 페이지 · 분류 목록이 같이 쓴다.
 *
 *   분류 7개 탭(지금 분류 = 금색 밑줄 · 홈에서는 켜진 탭 없음) + 오른쪽 끝 기사 검색창(260)
 *
 * 검색어를 어디로 보낼지는 쓰는 화면이 정한다(홈 = 안에서 거름 · 다른 두 화면 = 홈으로).
 * 1199 이하에서는 탭이 한 줄로 남고 옆으로 민다 — 지금 분류의 탭은 보이는 자리로 옮겨 둔다.
 */
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useT } from "@/lib/i18n/useT";
import { NEWS_SECTIONS, sectionHref, type NewsSection } from "@/lib/news/newsSection";
import styles from "./newsroom.module.css";

export function SectionBar({
  section,
  lang,
  q = "",
  onSearch,
  searchTestId,
}: {
  /** 지금 분류(금색 밑줄). 홈 · 분류가 없는 옛 기사는 null. */
  section: NewsSection | null;
  /** 주소의 화면 언어(`?lang=`) — 링크에 남긴다. */
  lang: string | null;
  /** 지금 걸린 검색어(홈). */
  q?: string;
  onSearch: (q: string) => void;
  searchTestId: string;
}): JSX.Element {
  const { t, lang: shown } = useT();
  const [typed, setTyped] = useState(q);
  useEffect(() => setTyped(q), [q]);

  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = nav.current;
    const on = el?.querySelector('[aria-current="page"]');
    if (!el || !on) return;
    // 글꼴이 늦게 와 탭 폭이 늘거나 화면 폭이 바뀌어도 다시 맞춘다(처음 한 번도 여기서 불린다).
    const ro = new ResizeObserver(() => {
      const box = el.getBoundingClientRect();
      const tab = on.getBoundingClientRect();
      if (tab.left < box.left || tab.right > box.right) el.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
    });
    ro.observe(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, [section, shown]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(typed.trim());
  };

  return (
    <div className={styles.headSections}>
      <nav ref={nav} className={styles.sectionTabs} aria-label={t("news.list.title")} data-testid="news-head-sections">
        {NEWS_SECTIONS.map((s) => (
          <Link
            key={s}
            href={lang ? `${sectionHref(s)}?lang=${encodeURIComponent(lang)}` : sectionHref(s)}
            className={styles.sectionTab}
            aria-current={s === section ? "page" : undefined}
            data-testid={`news-head-section-${s}`}
          >
            {t(`news.section.${s}`)}
          </Link>
        ))}
      </nav>
      <form className={styles.search} role="search" onSubmit={submit} data-testid={searchTestId}>
        <input
          type="search"
          className={styles.searchInput}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={t("news.home.search")}
          aria-label={t("news.home.search")}
          data-testid={`${searchTestId}-input`}
        />
        <button type="submit" className={styles.searchBtn} aria-label={t("news.home.search")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
        </button>
      </form>
    </div>
  );
}
