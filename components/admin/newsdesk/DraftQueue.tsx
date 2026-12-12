/**
 * DraftQueue — 초안 대기함 (NEWS-4 PR 4b · 원장 D-137 · 캔버스 ④).
 *
 *   초안 대기함 · n건
 *   [전체] [개막] [마감과 최종 차트] [주간 차트] [이슈] [사설] [기획] [외신]      ← 거름 8개(D-134)
 *   ┌ 카드: 제목 / 분류 · 분야 · 12.07 06:40 / 빨강 n · 노랑 n ┐ … (이 칸 안에서만 스크롤)
 *   버린 초안은 여기로 · [보관함 n]
 *
 * 보통 목록에는 버린 것(archived)이 없다 — [보관함 n]을 누르면 버린 것만 보인다(다시 누르면 돌아온다).
 * 초안 카드 ✕ = 바로 [버리기](묻지 않음 · PRESS-1 PR 2-2). 판단은 lib/news/deskDoc · deskState.
 */
"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/useT";
import type { MessageKey } from "@/lib/i18n/messages";
import { showToast } from "@/lib/toast";
import { discardDraft, type ArticleRecord } from "@/lib/news/newsClient";
import { firstFilledLang } from "@/lib/news/renderArticle";
import { QUEUE_FILTERS, errorToastText, filterQueue, formatQueueStamp, queueSectionLabelKey, type QueueFilter } from "@/lib/news/deskState";
import { archiveCount, queueCounts, splitQueue } from "@/lib/news/deskDoc";
import { useCrumbCategories } from "@/lib/news/useCrumbCategories";
import { sameCategory } from "@/lib/news/articleCrumb";
import styles from "./newsdesk.module.css";

export function DraftQueue({
  articles,
  selectedSlug,
  onSelect,
}: {
  articles: ArticleRecord[];
  selectedSlug: string | null;
  onSelect: (slug: string | null) => void;
}): JSX.Element {
  const { t } = useT();
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [archive, setArchive] = useState(false);
  const categories = useCrumbCategories();
  /** 분야 글자 = 홈 분야 탭 · 기사 머리 줄과 같은 글자(영어 이름 대문자 — 예 K-POP). */
  const areaOf = (id: string) => {
    const c = categories?.find((x) => sameCategory(id, x.id));
    return c ? (c.name.en || c.id).toUpperCase() : id.toUpperCase();
  };
  const shown = filterQueue(splitQueue(articles, archive), filter);

  async function discard(a: ArticleRecord): Promise<void> {
    try {
      await discardDraft(a);
      if (a.slug === selectedSlug) onSelect(null);
    } catch (e) {
      console.error("[DraftQueue] discard", e);
      showToast(errorToastText(e));
    }
  }

  return (
    <aside className={styles.queue} data-testid="draft-queue">
      <div className={styles.queueHead}>
        <span>초안 대기함</span>
        <span className={styles.queueCount} data-testid="queue-count">
          {shown.length}건
        </span>
      </div>
      <div className={styles.filters} role="group">
        {QUEUE_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={`${styles.filter} ${f === filter ? styles.filterActive : ""}`}
            aria-pressed={f === filter}
            onClick={() => setFilter(f)}
            data-testid={`queue-filter-${f}`}
          >
            {t((f === "all" ? "newsdesk.filter.all" : `newsdesk.section.${f}`) as MessageKey)}
          </button>
        ))}
      </div>
      <div className={styles.queueList} data-testid="queue-list">
        {shown.length === 0 ? (
          <div className={styles.empty}>아직 기사가 없어요.</div>
        ) : (
          shown.map((a) => {
            const lang = firstFilledLang(a.title) ?? "ko";
            const { red, yellow } = queueCounts(a);
            const sectionLabel = queueSectionLabelKey(a);
            return (
              <div key={a.slug} className={styles.queueRow} data-testid="draft-queue-row" data-slug={a.slug}>
                <button
                  type="button"
                  className={`${styles.queueItem} ${a.slug === selectedSlug ? styles.queueItemActive : ""}`}
                  onClick={() => onSelect(a.slug)}
                  data-testid="draft-queue-item"
                >
                  <div className={styles.queueTitle}>{a.title[lang] || "(제목 없음)"}</div>
                  <div className={styles.queueMeta}>
                    {a.status === "published" ? <span className={`${styles.badge} ${styles.badgePublished}`}>{a.status}</span> : null}
                    {a.status === "archived" ? <span className={`${styles.badge} ${styles.badgeArchived}`}>{a.status}</span> : null}
                    <span data-testid="queue-section">{sectionLabel ? t(sectionLabel) : a.template}</span>
                    {a.category ? <span data-testid="queue-area">· {areaOf(a.category)}</span> : null}
                    <span>·</span>
                    <span data-testid="queue-stamp">{formatQueueStamp(a.createdAtMs)}</span>
                  </div>
                  <div className={styles.queueCounts}>
                    <span className={red > 0 ? styles.red : undefined} data-testid="queue-red" data-n={red}>
                      {t("newsdesk.queue.red", { n: red })}
                    </span>
                    <span className={yellow > 0 ? styles.yellow : undefined} data-testid="queue-yellow" data-n={yellow}>
                      {t("newsdesk.queue.yellow", { n: yellow })}
                    </span>
                  </div>
                </button>
                {a.status === "draft" ? (
                  <button
                    type="button"
                    className={`${styles.iconBtn} ${styles.queueX}`}
                    aria-label={t("newsdesk.discard")}
                    title={t("newsdesk.discard")}
                    onClick={() => void discard(a)}
                    data-testid="queue-discard"
                  >
                    ✕
                  </button>
                ) : null}
              </div>
            );
          })
        )}
      </div>
      <div className={styles.queueFoot}>
        <span>{t("newsdesk.archive.note")}</span>
        <button
          type="button"
          className={`${styles.btn} ${styles.small} ${archive ? styles.btnRoyal : ""}`}
          aria-pressed={archive}
          onClick={() => setArchive((v) => !v)}
          data-testid="queue-archive"
        >
          {t("newsdesk.archive.open", { n: archiveCount(articles) })}
        </button>
      </div>
    </aside>
  );
}
