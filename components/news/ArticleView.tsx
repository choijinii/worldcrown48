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

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { resolveArticleView } from "@/lib/news/renderArticle";
import { recordArticleViewOnce } from "@/lib/news/recordArticleView";
import type { ArticleRecord } from "@/lib/news/articleRecord";
import type { ArticleBlock, ArticlePhoto, PhotoPlacement } from "@/lib/news/articleDoc";
import { photoCaption, photoPlacement, type PhotoSize } from "@/lib/news/articlePhoto";
import { formatRevisedAt } from "@/lib/news/articleRevision";
import { BannerSlot } from "@/components/layout/BannerSlot";
import { usePageBannerVariant } from "@/components/layout/useBannerVariant";
import { AiReport } from "./AiReport";
import { Infographic } from "./Infographic";
import { SummaryBand } from "./SummaryBand";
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
      return <SummaryBand block={block} />;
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
    case "photo":
      // NEWS-11 — 본문 사진(원장 D-167): 가운데 · 본문 폭 · 아래 "사진: {출처}" 줄. 옆 사진이 있으면 그 아래에서(FLOWING 밖).
      return <ArticleBodyPhoto photo={block.photo} />;
    default:
      return null;
  }
}

const OUT = { target: "_blank", rel: "noopener nofollow" } as const;

/**
 * 기사 사진 + 그 아래 표기(PRESS-1 PR 3 · 설계 5-4). 폴더 사진(기본 그림) = 안내 글 + "사진: {작가} · {라이선스}"
 * (작가 → 원본 페이지 · 라이선스 → 라이선스 주소). 직접 넣은 사진 = "사진: {출처}" 만. 사진은 자르지 않는다.
 */
/** NEWS-11 — 본문 사진 한 장(지면 · 뉴스데스크 편집기 지면이 같이 쓴다). 첫 사진과 같은 부품 · 늘 가운데. */
export function ArticleBodyPhoto({ photo }: { photo: ArticlePhoto }): JSX.Element {
  return <ArticlePhotoFigure photo={photo} alt="" placement="center" testId="article-body-photo" />;
}

function ArticlePhotoFigure({
  photo,
  alt,
  placement,
  onSize,
  testId = "article-photo",
}: {
  photo: ArticlePhoto;
  alt: string;
  placement: PhotoPlacement;
  testId?: string;
  /** NEWS-9 — 폭 · 높이가 저장 안 된 옛 사진은 읽은 뒤 잰다(그때 한 번 자리가 정해진다). */
  onSize?: (s: PhotoSize) => void;
}): JSX.Element {
  const { t } = useT();
  const cap = photoCaption(photo);
  const c = cap.credit;
  const imgRef = useRef<HTMLImageElement>(null);
  const report = (img: HTMLImageElement | null) => {
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) onSize?.({ width: img.naturalWidth, height: img.naturalHeight });
  };
  // 이미 읽힌(캐시) 사진은 onLoad 가 붙기 전에 끝났을 수 있다.
  useEffect(() => {
    if (imgRef.current?.complete) report(imgRef.current);
  }, [photo.url]); // eslint-disable-line react-hooks/exhaustive-deps
  const side = placement === "left" ? styles.photoLeft : placement === "right" ? styles.photoRight : "";
  return (
    <figure className={`${styles.photo} ${side}`} data-testid={testId} data-placement={placement}>
      <img ref={imgRef} className={styles.photoImg} src={photo.url} alt={alt} onLoad={(e) => report(e.currentTarget)} />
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

/** NEWS-9 — 사진 옆으로 흐르는 조각(글 문단). 그 밖(그림 · 요약 띠 · 옛 숫자 칸 · VS 칸 · hero)은 사진 아래에서. */
const FLOWING = new Set<string>(["lead", "paragraph", "closer"]);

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
  // NEWS-9 — 사진 자리(고른 값 → 저장된 폭 · 높이 → 잰 값 → 가운데). 옆 자리면 사진을 제목 바로 아래에 띄우고
  // 부제 · 문단이 옆으로 흐른다 · 그림 · 띠 · 단추 · 배너 · 꼬리는 사진 아래에서 시작한다.
  // 잰 크기는 그 사진 주소에 묶는다(사진이 바뀌면 옛 크기를 쓰지 않는다 · 따로 비우는 effect 는 자식이 잰 값을 덮어쓴다).
  const [measuredFor, setMeasuredFor] = useState<{ url: string; size: PhotoSize } | null>(null);
  const measured = measuredFor && measuredFor.url === article.photo?.url ? measuredFor.size : null;
  const photoUrl = article.photo?.url ?? "";
  const setMeasured = (size: PhotoSize) => setMeasuredFor({ url: photoUrl, size });
  const placement = photoPlacement(article.photo, measured);
  const side = !!article.photo && placement !== "center";
  const needsMeasure = !!article.photo && !article.photo.placement && !(article.photo.width && article.photo.height);
  const figure = article.photo ? (
    <ArticlePhotoFigure photo={article.photo} alt={view.title} placement={placement} onSize={needsMeasure ? setMeasured : undefined} />
  ) : null;

  return (
    <article className={`${styles.tokens} ${page.card} ${side ? page.cardSide : ""}`} data-testid="article-card">
      {kicker ? (
        <div className={page.kicker} data-testid="article-kicker">
          {kicker}
        </div>
      ) : null}
      <h1 className={page.h1}>{view.title}</h1>
      {side ? figure : null}
      {view.subhead ? <p className={page.sub}>{view.subhead}</p> : null}

      {side ? null : figure}

      {view.body.map((block, i) =>
        side && !FLOWING.has(block.type) ? (
          // 지면 폭을 쓰는 조각은 사진 옆으로 끼어들지 않는다(NEWS-9).
          <div key={i} className={page.clearSide}>
            <Block block={block} sectionLabel={crumb} />
          </div>
        ) : (
          <Block key={i} block={block} sectionLabel={crumb} />
        ),
      )}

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
