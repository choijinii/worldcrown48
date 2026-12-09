/**
 * ArticleView — /news/[slug] 지면 렌더러 (ND-1 §3 #9). 기준본 v3와 시각 정합:
 * masthead · rail · headline · byline · hero · 드롭캡 lead · stats 타일 · matchups
 * VS · closer · ✦ AI-Report v2.5. Language is read from the i18n Context and the
 * displayed fields are chosen by resolveArticleView (미번역 언어 → 원문 fallback).
 */
"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { resolveArticleView } from "@/lib/news/renderArticle";
import { recordArticleViewOnce } from "@/lib/news/recordArticleView";
import type { ArticleRecord } from "@/lib/news/articleRecord";
import type { ArticleBlock, ArticlePhoto } from "@/lib/news/articleDoc";
import { photoCaption } from "@/lib/news/articlePhoto";
import { formatRevisedAt } from "@/lib/news/articleRevision";
import { MediaSlot } from "@/components/media/MediaSlot";
import { AiReport } from "./AiReport";
import { articleCrumb } from "@/lib/news/articleCrumb";
import { useCrumbCategories } from "@/lib/news/useCrumbCategories";
import styles from "./news.module.css";

const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
});

function fmtDate(ms: number | null): string {
  if (!ms) return "";
  return `${dateFmt.format(new Date(ms)).toUpperCase()} · KST`;
}

function Block({ block, sectionLabel }: { block: ArticleBlock; sectionLabel: string }): JSX.Element | null {
  switch (block.type) {
    case "hero":
      return (
        <figure className={styles.hero}>
          {block.embed?.videoId ? (
            <MediaSlot
              media={{ type: "embed", embed: block.embed }}
              imageUrl={block.imageUrl ?? ""}
              alt={block.title}
            />
          ) : block.imageUrl ? (
            <img className={styles.heroImg} src={block.imageUrl} alt={block.title} />
          ) : (
            <div className={styles.heroBox}>
              {block.kicker ? <div className={styles.heroKicker}>{block.kicker}</div> : null}
              <div className={styles.heroTitle}>{block.title}</div>
              {block.subtitle ? <div className={styles.heroSub}>{block.subtitle}</div> : null}
            </div>
          )}
        </figure>
      );
    case "lead":
      return <p className={`${styles.para} ${styles.drop}`}>{block.text}</p>;
    case "paragraph":
      return <p className={styles.para}>{block.text}</p>;
    case "stats":
      return (
        <div className={styles.stats}>
          {block.items.map((it, i) => (
            <div className={styles.stat} key={i}>
              <div className={styles.statN}>{it.n}</div>
              <div className={styles.statL}>{it.l}</div>
            </div>
          ))}
        </div>
      );
    case "matchups":
      return (
        <>
          <div className={styles.sectionLabel}>{sectionLabel}</div>
          <div className={styles.matchups}>
            {block.pairs.map((p, i) => (
              <div className={styles.mu} key={i}>
                <div className={`${styles.muSide} ${styles.muLeft}`}>
                  <div className={styles.muG}>{p.left.group}</div>
                  <div className={styles.muT}>{p.left.title}</div>
                </div>
                <div className={styles.muVs}>VS</div>
                <div className={`${styles.muSide} ${styles.muRight}`}>
                  <div className={styles.muG}>{p.right.group}</div>
                  <div className={styles.muT}>{p.right.title}</div>
                </div>
              </div>
            ))}
          </div>
          {block.note ? <p className={styles.muNote}>{block.note}</p> : null}
        </>
      );
    case "closer":
      return <p className={styles.closer}>{block.text}</p>;
    default:
      return null;
  }
}

const OUT = { target: "_blank", rel: "noopener nofollow" } as const;

/**
 * 기사 사진 + 그 아래 표기(PRESS-1 PR 3 · 설계 5-4). 폴더 사진(기본 그림) = 안내 글 + "사진: {작가} · {라이선스}"
 * (작가 → 원본 페이지 · 라이선스 → 라이선스 주소). 직접 넣은 사진 = "사진: {출처}" 만. 사진은 자르지 않는다.
 */
function ArticlePhotoFigure({ photo, alt }: { photo: ArticlePhoto; alt: string }): JSX.Element {
  const { t } = useT();
  const cap = photoCaption(photo);
  const c = cap.credit;
  return (
    <figure className={styles.photo} data-testid="article-photo">
      <img className={styles.photoImg} src={photo.url} alt={alt} />
      <figcaption className={styles.photoCap}>
        {cap.note ? <span data-testid="photo-note">{t("news.article.photoNote")}</span> : null}
        {c ? (
          <span data-testid="photo-credit">
            {t("news.article.photoLabel")}{" "}
            {c.kind === "upload" ? (
              c.text
            ) : (
              <>
                {c.author ? (
                  <>
                    {c.authorUrl ? (
                      <a href={c.authorUrl} {...OUT}>
                        {c.author}
                      </a>
                    ) : (
                      c.author
                    )}
                    {" · "}
                  </>
                ) : null}
                {c.licenseUrl ? (
                  <a href={c.licenseUrl} {...OUT}>
                    {c.licenseName}
                  </a>
                ) : (
                  c.licenseName
                )}
              </>
            )}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

export function ArticleView({ article }: { article: ArticleRecord }): JSX.Element {
  const { lang } = useI18n();
  const { t } = useT();
  const view = resolveArticleView(article, lang);
  // PITCH-2 PR B — 지면을 열면 조회 기록 한 번(급등 재료). 같은 기사 1시간 1번 · 조용히 실패한다.
  useEffect(() => {
    void recordArticleViewOnce(article.slug);
  }, [article.slug]);
  const categories = useCrumbCategories();
  const crumb = articleCrumb(article, categories, lang);

  return (
    <div className={styles.page}>
      {/* 언어 토글은 전역 Navbar가 제공(중복 방지) — §14 한/영 토글. */}
      <div className={styles.sheet}>
        <header className={styles.masthead}>
          <div className={styles.brand}>
            <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true">
              <path
                d="M2 16 L4 5 L9 10 L13 2 L17 10 L22 5 L24 16 Z"
                fill="var(--color-gold)"
                stroke="var(--color-ink)"
                strokeWidth="1.2"
              />
              <rect x="3" y="16" width="20" height="2.5" fill="var(--color-ink)" />
            </svg>
            <Link href="/news" className={styles.brandName}>
              World<em>Crown</em>48
            </Link>
          </div>
          <div className={styles.date}>{fmtDate(article.publishedAtMs ?? article.createdAtMs)}</div>
        </header>

        <div className={styles.rail}>
          <span className={styles.tag}>NEWS</span>
          <span className={styles.crumb}>{crumb}</span>
        </div>

        <article className={styles.article}>
          <h1 className={styles.headline}>{view.title}</h1>
          {view.subhead ? <p className={styles.subhead}>{view.subhead}</p> : null}

          <div className={styles.byline}>
            <span className={styles.who}>{t("news.article.byline")}</span>
            {article.evidence.asOf ? (
              <span className={styles.when}>
                {t("news.article.dataAsOf", { asOf: article.evidence.asOf })}
              </span>
            ) : null}
            {article.revisedAtMs ? (
              <span className={styles.when} data-testid="revised-at">
                {t("news.article.revisedAt", { time: formatRevisedAt(article.revisedAtMs) })}
              </span>
            ) : null}
            {view.isFallback ? (
              <span className={styles.fallbackNote}>· original-language fallback</span>
            ) : null}
          </div>

          {article.photo ? <ArticlePhotoFigure photo={article.photo} alt={view.title} /> : null}

          {view.body.map((block, i) => (
            <Block key={i} block={block} sectionLabel={crumb} />
          ))}

          {article.sources.length > 0 ? (
            <section className={styles.sourcesBox} data-testid="article-sources">
              <div className={styles.sourcesHead}>{t("news.article.sources")}</div>
              <ul className={styles.sourcesList}>
                {article.sources.map((x, i) => (
                  <li key={i}>
                    {x.outlet}
                    {" · "}
                    <a href={x.url} {...OUT}>
                      {x.title}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </article>

        <AiReport asOf={article.evidence.asOf} />
      </div>
    </div>
  );
}
