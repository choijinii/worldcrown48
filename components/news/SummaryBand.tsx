"use client";

/**
 * 요약 띠 — 기사 본문의 hero 조각(머리 글자 · 제목 · 설명 한 줄). 옛 기사 지면이 그리던 어두운 띠 그대로를 한 부품으로 뗐다(NEWS-5).
 * 기사 지면(ArticleView)과 뉴스데스크 편집기가 같은 부품을 쓴다 — 색 · 크기는 news.module.css 의 옛 값 그대로.
 * 옛 기사의 사진 · 영상 칸(imageUrl · embed)이 있으면 지금처럼 그것을 그린다. 대표가 편집기에서 넣는 띠에는 그 칸이 없다.
 */
import type { HeroBlock } from "@/lib/news/articleDoc";
import { MediaSlot } from "@/components/media/MediaSlot";
import styles from "./news.module.css";

export function SummaryBand({ block }: { block: HeroBlock }): JSX.Element {
  return (
    <figure className={styles.hero} data-testid="article-summary-band">
      {block.embed?.videoId ? (
        <MediaSlot media={{ type: "embed", embed: block.embed }} imageUrl={block.imageUrl ?? ""} alt={block.title} />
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
}
