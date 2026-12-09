/**
 * DraftQueue — 초안 대기함 (ND-1 §3 #8 · PRESS-1 PR 2-2). Lists every article (draft/published/
 * archived) newest-first so the operator can pick one to review · edit · 발행/내리기.
 *
 * PR 2-2(추가지시1): 거름 단추 다섯(전체 · 외신 · 개막 · 결과 · 주간) · 카드 생성 날짜 "11.27 12:44"(KST) ·
 * 경고 줄("확인 필요: {걸린 말}") · 초안 카드 ✕ = 바로 [버리기](묻지 않음).
 */
"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/useT";
import type { MessageKey } from "@/lib/i18n/messages";
import { showToast } from "@/lib/toast";
import { discardDraft, type ArticleRecord } from "@/lib/news/newsClient";
import { firstFilledLang } from "@/lib/news/renderArticle";
import { QUEUE_FILTERS, errorToastText, filterQueue, formatQueueStamp, openWarnings, queueSectionLabelKey, type QueueFilter } from "@/lib/news/deskState";
import styles from "./newsdesk.module.css";

const STATUS_BADGE: Record<string, string> = {
  draft: styles.badgeDraft,
  published: styles.badgePublished,
  archived: styles.badgeArchived,
};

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
  const shown = filterQueue(articles, filter);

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
    <div className={styles.panel}>
      <div className={styles.panelLabel}>초안 대기함 · {shown.length}</div>
      <div className={styles.filters} role="group">
        {QUEUE_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={`${styles.btn} ${styles.small} ${f === filter ? styles.filterActive : ""}`}
            aria-pressed={f === filter}
            onClick={() => setFilter(f)}
            data-testid={`queue-filter-${f}`}
          >
            {t((f === "all" ? "newsdesk.filter.all" : `newsdesk.section.${f}`) as MessageKey)}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className={styles.empty}>아직 기사가 없어요.</div>
      ) : (
        shown.map((a) => {
          const lang = firstFilledLang(a.title) ?? "ko";
          const warnings = openWarnings(a);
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
                  <span className={`${styles.badge} ${STATUS_BADGE[a.status] ?? ""}`}>{a.status}</span>
                  <span data-testid="queue-section">{sectionLabel ? t(sectionLabel) : a.template}</span>
                  <span>{a.origin}</span>
                  <span data-testid="queue-stamp">{formatQueueStamp(a.createdAtMs)}</span>
                </div>
                {warnings.map((w, i) => (
                  <div key={`${w.rule}|${w.lang}|${w.field}|${w.match}|${i}`} className={styles.queueWarn}>
                    {t("newsdesk.warning", { term: w.match })}
                  </div>
                ))}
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
  );
}
