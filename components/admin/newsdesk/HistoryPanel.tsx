/**
 * HistoryPanel — 저장 기록 (NEWS-8 PR 2 ③ · 원장 D-162). 편집기 도구줄 [기록 열기]로 연다.
 *
 *   제목 "기록 열기" → 저장 시각 목록(최신이 위 · "2026-12-15 10:31 KST") → 한 줄을 누르면 그 글을 지면 모양으로 미리 보기
 *   → [이 저장으로 되돌리기] — 그 글이 편집기에 들어온다(아직 저장 전 · 대표가 [저장]을 눌러야 서버에 들어간다).
 * 기록은 서버(onNewsTextHistory)만 쓰고 관리자만 읽는다. 문구 = 대표 승인 2026-12-15 §5 3 · 4번. 관리자 화면 · 배너 없음.
 */
"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import { listTextHistory } from "@/lib/news/newsClient";
import { formatHistoryStamp, type HistoryEntry } from "@/lib/news/textHistory";
import type { ArticleBlock, Lang } from "@/lib/news/articleDoc";
import { isInfographicBlock } from "@/lib/news/infographic";
import { Infographic } from "@/components/news/Infographic";
import { SummaryBand } from "@/components/news/SummaryBand";
import newsTokens from "@/components/news/news.module.css";
import { ArticleBodyPhoto } from "@/components/news/ArticleView";
import styles from "./newsdesk.module.css";

const TEXT_CLASS: Record<string, string> = { lead: styles.lead, paragraph: styles.para, closer: styles.closer };

function PreviewBlock({ block }: { block: ArticleBlock }): JSX.Element | null {
  if (isInfographicBlock(block)) return <Infographic block={block} />;
  if (block.type === "hero") return <SummaryBand block={block} />;
  if (block.type === "photo") return <ArticleBodyPhoto photo={block.photo} />; // NEWS-11
  if (block.type === "lead" || block.type === "paragraph" || block.type === "closer") {
    return <p className={`${styles.previewText} ${TEXT_CLASS[block.type]}`}>{block.text}</p>;
  }
  return null;
}

export function HistoryPanel({
  slug,
  lang,
  refreshKey,
  onRestore,
}: {
  slug: string;
  lang: Lang;
  /** 서버 글이 바뀌면(저장 뒤) 목록을 다시 읽는다. */
  refreshKey: string;
  onRestore: (e: HistoryEntry<ArticleBlock>) => void;
}): JSX.Element {
  const { t } = useT();
  const [rows, setRows] = useState<HistoryEntry<ArticleBlock>[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    listTextHistory(slug)
      .then((r) => live && setRows(r))
      .catch((e) => {
        console.error("[HistoryPanel]", e);
        if (live) setRows([]);
      });
    return () => {
      live = false;
    };
  }, [slug, refreshKey]);

  const sel = rows?.find((r) => r.id === picked) ?? null;
  return (
    <section className={styles.historyPanel} data-testid="history-panel">
      <div className={styles.panelTitle}>{t("newsdesk.history.open")}</div>
      <div className={styles.historyGrid}>
        <ul className={styles.historyList} data-testid="history-list">
          {(rows ?? []).map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className={`${styles.historyRow} ${r.id === picked ? styles.historyRowOn : ""}`}
                aria-pressed={r.id === picked}
                onClick={() => setPicked(r.id)}
                data-testid="history-row"
              >
                {formatHistoryStamp(r.savedAtMs)}
              </button>
            </li>
          ))}
        </ul>
        {sel ? (
          <div className={styles.historyPreview} data-testid="history-preview">
            <div className={`${newsTokens.tokens} ${styles.paper}`}>
              <div className={styles.h1} data-testid="history-preview-title">
                {sel.title[lang]}
              </div>
              {sel.subhead[lang] ? <div className={styles.subhead}>{sel.subhead[lang]}</div> : null}
              {sel.body[lang].map((b, i) => (
                <PreviewBlock key={i} block={b} />
              ))}
            </div>
            <div className={styles.actions}>
              <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => onRestore(sel)} data-testid="history-restore">
                {t("newsdesk.history.restore")}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
