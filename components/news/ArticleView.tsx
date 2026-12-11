/**
 * ArticleView — /news/[slug] 기사 카드 (ND-1 §3 #9 → NEWS-4 PR 3 · 원장 D-136 · 캔버스 ②
 * `outputs/design/NEWS-4_canvas_2026-12-09/Article.dc.html`). 겉 틀(공통 머리 · 오른쪽 칸)은 ArticlePage 가 그린다.
 *
 *   머리 한 줄 "분야 · 분류 · 발표 날짜" → 제목 → 부제 → 기사 사진 + 표기 → 본문(리드 · 문단 · 막대 · 원 그림 · 끝 한 줄)
 *   → [이 대회 차트 보기](대회가 이어진 기사만) → 배너 `newsroom-article` → 꼬리(출처 · 데이터 기준 · 서명 ·
 *   고친 시각(고친 기사만 · 서명 바로 아래 — 대표 2026-12-10) · ✦ AI-Report)
 *
 * 옛 발행 기사의 숫자 칸 · VS 칸 · 본문 hero 는 지금처럼 그대로 그린다. 기사 사진 부분(ArticlePhotoFigure)은
 * PRESS-1 PR 3 그대로다. Language is read from the i18n Context and the displayed fields are chosen by
 * resolveArticleView (미번역 언어 → 원문 fallback).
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
import { BannerSlot } from "@/components/layout/BannerSlot";
import { usePageBannerVariant } from "@/components/layout/useBannerVariant";
import { AiReport } from "./AiReport";
import { Infographic } from "./Infographic";
import { articleCrumb } from "@/lib/news/articleCrumb";
import { articleChartHref, articleKicker, formatAnnouncedDate } from "@/lib/news/articlePage";
import { isInfographicBlock } from "@/lib/news/infographic";
import { sectionOf } from "@/lib/news/newsSection";
import { useCrumbCategories } from "@/lib/news/useCrumbCategories";
import styles from "./news.module.css";
import page from "./articlePage.module.css";

function Block({ block, sectionLabel }: { block: ArticleBlock; sectionLabel: string }): JSX.Element | null {
  // 막대 · 원 그림 — 아직 ArticleBlock 묶음 밖의 블록이라(PR 4에서 넣는다) 모양으로 알아본다.
  if (isInfographicBlock(block)) return <Infographic block={block} />;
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
      return <p className={page.lead}>{block.text}</p>;
    case "paragraph":
      return <p className={page.para}>{block.text}</p>;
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
      return <p className={page.closer}>{block.text}</p>;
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

export function ArticleView({ article, area }: { article: ArticleRecord; area: string | null }): JSX.Element {
  const { lang } = useI18n();
  const { t } = useT();
  const view = resolveArticleView(article, lang);
  // PITCH-2 PR B — 지면을 열면 조회 기록 한 번(급등 재료). 같은 기사 1시간 1번 · 조용히 실패한다.
  useEffect(() => {
    void recordArticleViewOnce(article.slug);
  }, [article.slug]);
  const categories = useCrumbCategories();
  const crumb = articleCrumb(article, categories, lang);
  const bannerVariant = usePageBannerVariant();

  const section = sectionOf(article);
  const date = formatAnnouncedDate(article.publishedAtMs ?? article.createdAtMs);
  const kicker = articleKicker(area, section ? t(`news.section.${section}`) : "", date ? t("news.home.announced", { date }) : "");
  const chartHref = articleChartHref(article);

  return (
    <article className={`${styles.tokens} ${page.card}`} data-testid="article-card">
      {kicker ? (
        <div className={page.kicker} data-testid="article-kicker">
          {kicker}
        </div>
      ) : null}
      <h1 className={page.h1}>{view.title}</h1>
      {view.subhead ? <p className={page.sub}>{view.subhead}</p> : null}

      {article.photo ? <ArticlePhotoFigure photo={article.photo} alt={view.title} /> : null}

      {view.body.map((block, i) => (
        <Block key={i} block={block} sectionLabel={crumb} />
      ))}

      {chartHref ? (
        <div className={page.cta}>
          <Link href={chartHref} className={page.ctaBtn} data-testid="article-see-chart">
            {t("news.article.seeChart")}
          </Link>
        </div>
      ) : null}

      {bannerVariant ? (
        <div className={page.banner}>
          <BannerSlot slot="newsroom-article" variant={bannerVariant} />
        </div>
      ) : null}

      <footer className={page.tail} data-testid="article-tail">
        {article.sources.length > 0 ? (
          <section className={page.tailSources} data-testid="article-sources">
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
        {article.evidence.asOf ? <div>{t("news.article.dataAsOf", { asOf: article.evidence.asOf })}</div> : null}
        <div data-testid="article-byline">{t("news.article.byline")}</div>
        {article.revisedAtMs ? (
          <div data-testid="revised-at">{t("news.article.revisedAt", { time: formatRevisedAt(article.revisedAtMs) })}</div>
        ) : null}
        {view.isFallback ? <div className={styles.fallbackNote}>original-language fallback</div> : null}
        <AiReport asOf={article.evidence.asOf} />
      </footer>
    </article>
  );
}
