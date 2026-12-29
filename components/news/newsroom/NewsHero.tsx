"use client";

/**
 * 뉴스룸 히어로(전광판) (NEWS-4 PR 2 · D-136 · 캔버스 ①) — 받은 기사 묶음을 5초마다 돌린다.
 * 뉴스룸 홈 = 7개 분류 각각의 가장 새 기사(`heroArticles`) · 분류 목록 = 그 분류 최신 5장(`sectionHero` · NEWS-14). 1장이면 점 없이 그대로.
 *
 * 16:9 한 장 · 아래 어두운 띠 위에 "분류 · 분야" → 제목 → 부제(2줄) → 발표 날짜 · 오른쪽 위에 점(지금 장 = 금색 긴 점).
 * 점은 눌러 그 장으로 간다(스크린 리더 글 = §6 ②). 휴대폰은 옆으로 밀면 넘기고 가만히 누르면 기사로(피치 히어로와 같은
 * `heroSwipe`). 줄어든 움직임 설정이면 자동으로 넘기지 않는다.
 */
import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { articleTitle, formatNewsDate } from "@/lib/arenaHome/arenaPicks";
import { useT } from "@/lib/i18n/useT";
import { HERO_INTERVAL_MS, articleThumb, nextHeroIndex } from "@/lib/news/newsroom";
import { heroSwipe, type HomeArticle } from "@/lib/pitch/home";
import { Thumb, articleHref, useSectionName } from "./parts";
import styles from "./newsroom.module.css";

export function NewsHero({ slides, areaOf }: { slides: HomeArticle[]; areaOf: (a: HomeArticle) => string | null }): JSX.Element | null {
  const { t, lang } = useT();
  const sectionName = useSectionName();
  const [index, setIndex] = useState(0);
  const count = slides.length;
  const cur = count ? index % count : 0;
  const press = useRef<{ x: number; y: number } | null>(null);
  const cancelTap = useRef(false);

  useEffect(() => {
    if (count < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setIndex((i) => nextHeroIndex(i % count, count)), HERO_INTERVAL_MS);
    return () => clearInterval(timer);
    // index 가 바뀌면 다시 5초를 센다 — 점을 누른 직후 곧바로 넘어가지 않게.
  }, [count, index]);

  if (count === 0) return null;
  const a = slides[cur];

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    cancelTap.current = false;
    press.current = e.button !== 0 || (e.target as Element).closest("[data-hero-dots]") ? null : { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: PointerEvent<HTMLElement>) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    const r = heroSwipe(e.clientX - p.x, e.clientY - p.y);
    cancelTap.current = r.cancelTap;
    if (r.step && count > 1) setIndex((cur + r.step + count) % count);
  };
  const onClickCapture = (e: MouseEvent<HTMLElement>) => {
    if (!cancelTap.current) return;
    cancelTap.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  const tag = [sectionName(a), areaOf(a)].filter(Boolean).join(" · ");
  const date = formatNewsDate(a.publishedAtMs);
  return (
    <section
      className={styles.hero}
      data-testid="newsroom-hero"
      data-slug={a.slug}
      data-section={a.section ?? ""}
      data-index={cur}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        press.current = null;
      }}
      onClickCapture={onClickCapture}
    >
      <Link href={articleHref(a)} className={styles.heroLink} draggable={false} data-testid="newsroom-hero-link">
        <Thumb src={articleThumb(a)} className={styles.heroImg} />
        <span className={styles.heroShade}>
          {tag && <span className={styles.heroTag}>{tag}</span>}
          <span className={styles.heroTitle}>{articleTitle(a.title, lang)}</span>
          <span className={styles.heroSub}>{articleTitle(a.subhead, lang)}</span>
          {date && <span className={styles.heroDate}>{t("news.home.announced", { date })}</span>}
        </span>
      </Link>
      {count > 1 && (
        <div className={styles.heroDots} data-hero-dots="" data-testid="newsroom-hero-dots">
          {slides.map((s, i) => (
            <button
              key={s.slug}
              type="button"
              className={styles.heroDot}
              aria-label={t("news.home.heroDot", { n: i + 1, section: sectionName(s) })}
              aria-current={i === cur ? "true" : undefined}
              onClick={() => setIndex(i)}
              data-testid="newsroom-hero-dot"
            />
          ))}
        </div>
      )}
    </section>
  );
}
