/**
 * ArticleEditor — 3언어 탭 편집기 + 저장 · 발행 · 내리기 (ND-1 §3 #8 · PRESS-1 PR 2-2).
 *
 * Edits title/subhead/body per language (ko/en/es). Only TEXT is editable
 * (blockEditableText) — stats numbers and matchup proper nouns are shown read-only.
 *
 * PR 2-2(NEWS-2 발행 막기 규칙 · 결정 J):
 * - 저장과 발행을 나눴다. [발행]은 publishGate 가 "ready"일 때만 켜진다 — 저장한 글을 서버가 다시 검사(onNewsCheck)해
 *   checkedText 가 같아지고 경고가 없을 때. 그 사이에는 "검사 중 …"(12-02 승인)이 보이고, 켜지면 사라진다.
 * - 발행은 글을 바꾸지 않는다(상태만). 빈 단락은 저장 때 버린다(saveArticleFields).
 * - 경고는 위쪽에 "확인 필요: {걸린 말}" 줄마다 + [경고 풀기](clearNewsCheckWarnings).
 * - 노랑(D-126 · PROOF-FIX-1)은 그 아래 노랑 칸에 줄마다 — 언어 · 원문 → 제안 · 이유 · [제안대로 고치기] · [그대로 두기]
 *   (resolveNewsProof). 초안이든 발행된 기사든 남은 노랑이 있으면 보인다. 고치기는 서버가 글을 바꾸므로 저장 안 한 고침이 있으면 끈다.
 * - 단락 ＋/− — 세 언어 단락 순서가 같으면 세 언어 같은 자리에 함께, 다르면 보는 언어만(대표 2026-12-06).
 * - 외신 초안: 출처 목록 · [다시 쓰기](2번까지 · 이번 달 한도면 끔) · [버리기](초안만 · 묻지 않음).
 * - 서버에서 기사가 바뀌면(재검사 · 다른 탭 저장) 저장 안 한 고침이 없을 때만 다시 채운다.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { showToast } from "@/lib/toast";
import { useT } from "@/lib/i18n/useT";
import {
  publishArticle,
  unpublishArticle,
  saveArticleFields,
  discardDraft,
  rewritePressDraft,
  clearNewsCheckWarnings,
  resolveNewsProof,
  type ArticleRecord,
} from "@/lib/news/newsClient";
import { newsErrorMessageKey } from "@/lib/news/newsErrorCodes";
import { LANGS, type Lang, type LocalizedText, type LocalizedBlocks } from "@/lib/news/articleDoc";
import { firstFilledLang } from "@/lib/news/renderArticle";
import {
  blockEditableText,
  updateBlockText,
  cloneBlocksForTranslation,
  insertParagraphAfter,
  removeParagraph,
  canRemoveBlock,
  applyAcrossLangs,
} from "@/lib/news/blockEdit";
import {
  acceptSaveResult,
  errorToastText,
  openProofItems,
  openWarnings,
  publishGate,
  rewriteState,
  sameValue,
  type DeskText,
} from "@/lib/news/deskState";
import { EvidencePanel } from "./EvidencePanel";
import { PressPhotoBox } from "./PressPhotoBox";
import styles from "./newsdesk.module.css";

const textOf = (a: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }): DeskText => ({
  title: a.title,
  subhead: a.subhead,
  body: a.body,
});

export function ArticleEditor({
  article,
  limited,
  onSelect,
}: {
  article: ArticleRecord;
  /** 이번 달 외신 한도에 닿았는가(getPressUsage). */
  limited: boolean;
  /** 다른 기사로 옮기기(다시 쓰기 새 초안) · null = 선택 풀기(버리기). */
  onSelect: (slug: string | null) => void;
}): JSX.Element {
  const { t } = useT();
  const server = textOf(article);
  const [lang, setLang] = useState<Lang>(firstFilledLang(article.title) ?? "ko");
  const [title, setTitle] = useState<LocalizedText>(article.title);
  const [subhead, setSubhead] = useState<LocalizedText>(article.subhead);
  const [body, setBody] = useState<LocalizedBlocks>(article.body);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  /** 마지막으로 서버에서 채운 글 — 이것과 같으면 "고침 없음"이라 서버 변경을 받아들인다. */
  const seeded = useRef<DeskText>(server);
  const slugRef = useRef(article.slug);
  const bodyRef = useRef(body);
  bodyRef.current = body;

  const local: DeskText = { title, subhead, body };
  const serverKey = JSON.stringify(server);

  useEffect(() => {
    const seed = (x: DeskText) => {
      setTitle(x.title);
      setSubhead(x.subhead);
      setBody(x.body);
      seeded.current = x;
    };
    if (slugRef.current !== article.slug) {
      slugRef.current = article.slug;
      seed(server);
      setLang(firstFilledLang(article.title) ?? "ko");
      setNote("");
      return;
    }
    // 고침이 없으면(마지막으로 채운 글 그대로) 서버 글을 받는다. 서버가 내 저장과 같아졌으면 기준만 옮긴다.
    if (sameValue(local, seeded.current) || sameValue(local, server)) seed(server);
  }, [article.slug, serverKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = !sameValue(local, server);
  const gate = publishGate({
    status: article.status,
    text: server,
    checkedText: article.checkedText,
    checkBlocked: article.checkBlocked,
    proofBlocked: article.proofBlocked,
    dirty,
  });
  const warnings = openWarnings(article);
  const proofOpen = openProofItems(article);
  const isPress = article.origin === "cron_press" && !!article.category;
  const isPressDraft = article.origin === "cron_press" && article.status === "draft";
  const rw = rewriteState({ rewriteCount: article.rewriteCount, limited });

  const blocks = body[lang] ?? [];
  const langEmpty = (title[lang] ?? "").trim() === "" && blocks.length === 0;

  function copyFromSource(): void {
    const src = firstFilledLang(article.title) ?? "ko";
    if (src === lang) return;
    setTitle((x) => ({ ...x, [lang]: x[src] }));
    setSubhead((s) => ({ ...s, [lang]: s[src] }));
    setBody((b) => ({ ...b, [lang]: cloneBlocksForTranslation(b[src] ?? []) }));
  }

  async function run(fn: () => Promise<void>, fail: (e: unknown) => string): Promise<void> {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      console.error("[ArticleEditor]", e);
      showToast(fail(e));
    } finally {
      setBusy(false);
    }
  }

  const handleSave = () =>
    run(async () => {
      const sentSlug = article.slug;
      const sentBody = body;
      const saved = await saveArticleFields(sentSlug, { title, subhead, body });
      // 버린 빈 단락까지 맞추고 기준도 저장한 글로 옮긴다 — 그 뒤 다른 곳의 고침을 받아들일 수 있게.
      // 저장을 기다리는 사이 다른 기사를 골랐거나 본문을 더 고쳤으면 넣지 않는다.
      if (acceptSaveResult({ sentSlug, currentSlug: slugRef.current, sentBody, currentBody: bodyRef.current })) {
        setBody(saved);
        seeded.current = { title, subhead, body: saved };
      }
      showToast("저장되었습니다.");
    }, () => "저장에 실패했어요.");

  // 발행은 글을 바꾸지 않는다 — 상태만(규칙이 checkedText 와 같은지 본다).
  const handlePublish = () =>
    run(async () => {
      await publishArticle(article);
      showToast("발행되었습니다.");
    }, () => "발행에 실패했어요.");

  const handleUnpublish = () =>
    run(async () => {
      await unpublishArticle(article);
      showToast("기사를 내렸습니다.");
    }, () => "내리기에 실패했어요.");

  const handleClear = () => run(() => clearNewsCheckWarnings(article.slug), errorToastText);

  const handleProof = (itemId: string, action: "fix" | "keep") =>
    run(() => resolveNewsProof(article.slug, itemId, action), errorToastText);

  const handleDiscard = () =>
    run(async () => {
      await discardDraft(article);
      onSelect(null);
    }, errorToastText);

  const handleRewrite = () =>
    run(async () => {
      const r = await rewritePressDraft(article.slug, note.trim());
      if (r.outcome === "created" && r.slug) onSelect(r.slug);
      else if (r.outcome === "limit") showToast(t("newsdesk.limitReached"));
      else showToast(t("newsdesk.error.generateFailed"));
    }, (e) => t(newsErrorMessageKey(e)));

  function addAfter(i: number): void {
    setBody((b) => applyAcrossLangs(b, lang, (bs) => insertParagraphAfter(bs, i)).body);
  }
  function removeAt(i: number): void {
    setBody((b) => applyAcrossLangs(b, lang, (bs) => removeParagraph(bs, i)).body);
  }

  return (
    <div>
      <div className={styles.panel}>
        <div className={styles.panelLabel}>
          편집기 · {article.slug} · {article.status}
        </div>

        {warnings.length > 0 ? (
          <div className={styles.warnBox} data-testid="editor-warnings">
            {warnings.map((w, i) => (
              <div key={`${w.rule}|${w.lang}|${w.field}|${w.match}|${i}`} className={styles.warnLine}>
                {t("newsdesk.warning", { term: w.match })}
              </div>
            ))}
            <button
              type="button"
              className={`${styles.btn} ${styles.small}`}
              onClick={handleClear}
              disabled={busy || dirty || gate === "checking"}
              data-testid="clear-warnings"
            >
              {t("newsdesk.clearWarning")}
            </button>
          </div>
        ) : null}

        {proofOpen.length > 0 ? (
          <div className={styles.proofBox} data-testid="editor-proof">
            {proofOpen.map((it) => (
              <div key={it.id} className={styles.proofRow} data-testid="proof-item" data-proof-id={it.id}>
                <div className={styles.proofLine}>
                  <span className={styles.proofLang} data-testid="proof-lang">
                    {it.lang.toUpperCase()}
                  </span>
                  <span className={styles.proofText} data-testid="proof-original">
                    {it.original}
                  </span>
                  <span aria-hidden="true">→</span>
                  <span className={styles.proofText} data-testid="proof-suggestion">
                    {it.suggestion}
                  </span>
                </div>
                {it.reason ? (
                  <div className={styles.proofReason} data-testid="proof-reason">
                    {it.reason}
                  </div>
                ) : null}
                <div className={styles.proofActions}>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.small}`}
                    onClick={() => handleProof(it.id, "fix")}
                    disabled={busy || dirty}
                    data-testid="proof-fix"
                  >
                    {t("newsdesk.proof.fix")}
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.small}`}
                    onClick={() => handleProof(it.id, "keep")}
                    disabled={busy || dirty}
                    data-testid="proof-keep"
                  >
                    {t("newsdesk.proof.keep")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div className={styles.tabs}>
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              className={`${styles.tab} ${l === lang ? styles.tabActive : ""} ${
                (title[l] ?? "").trim() === "" ? styles.tabEmpty : ""
              }`}
              onClick={() => setLang(l)}
              data-testid={`lang-tab-${l}`}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>

        {langEmpty ? (
          <div className={styles.field}>
            <button type="button" className={`${styles.btn} ${styles.small}`} onClick={copyFromSource}>
              원문 복사 (이 언어가 비어 있음)
            </button>
          </div>
        ) : null}

        <div className={styles.field}>
          <label className={styles.fieldLabel}>제목</label>
          <input
            className={styles.input}
            value={title[lang] ?? ""}
            onChange={(e) => setTitle((x) => ({ ...x, [lang]: e.target.value }))}
            data-testid="edit-title"
          />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>부제</label>
          <textarea
            className={styles.textarea}
            value={subhead[lang] ?? ""}
            onChange={(e) => setSubhead((s) => ({ ...s, [lang]: e.target.value }))}
            data-testid="edit-subhead"
          />
        </div>

        {blocks.map((block, i) => (
          <div key={i} className={styles.block} data-testid="edit-block">
            <div className={styles.blockType}>
              <span>{block.type}</span>
              <span className={styles.blockTools}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  aria-label={t("newsdesk.para.add")}
                  title={t("newsdesk.para.add")}
                  onClick={() => addAfter(i)}
                  data-testid="para-add"
                >
                  ＋
                </button>
                {canRemoveBlock(block) ? (
                  <button
                    type="button"
                    className={styles.iconBtn}
                    aria-label={t("newsdesk.para.remove")}
                    title={t("newsdesk.para.remove")}
                    onClick={() => removeAt(i)}
                    data-testid="para-remove"
                  >
                    −
                  </button>
                ) : null}
              </span>
            </div>
            {blockEditableText(block).map((f) =>
              f.multiline ? (
                <textarea
                  key={f.path}
                  className={styles.textarea}
                  value={f.value}
                  onChange={(e) =>
                    setBody((b) => ({ ...b, [lang]: updateBlockText(b[lang] ?? [], i, f.path, e.target.value) }))
                  }
                  data-testid="edit-block-text"
                />
              ) : (
                <input
                  key={f.path}
                  className={styles.input}
                  value={f.value}
                  onChange={(e) =>
                    setBody((b) => ({ ...b, [lang]: updateBlockText(b[lang] ?? [], i, f.path, e.target.value) }))
                  }
                />
              ),
            )}
          </div>
        ))}

        <div className={styles.actions}>
          <button type="button" className={styles.btn} onClick={handleSave} disabled={busy} data-testid="save-article">
            저장
          </button>
          {article.status !== "published" ? (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={handlePublish}
              disabled={busy || gate !== "ready"}
              data-testid="publish-article"
            >
              발행
            </button>
          ) : (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnDanger}`}
              onClick={handleUnpublish}
              disabled={busy}
              data-testid="unpublish-article"
            >
              내리기
            </button>
          )}
          {gate === "checking" ? (
            <span className={styles.checking} role="status" data-testid="publish-checking">
              {t("newsdesk.checking")}
            </span>
          ) : null}
          {article.status === "draft" ? (
            <button
              type="button"
              className={`${styles.btn} ${styles.small}`}
              onClick={handleDiscard}
              disabled={busy}
              data-testid="discard-draft"
            >
              {t("newsdesk.discard")}
            </button>
          ) : null}
          {article.status === "published" ? (
            <a className={`${styles.btn} ${styles.small}`} href={`/news/${article.slug}`} target="_blank" rel="noreferrer">
              발행 페이지 열기 ↗
            </a>
          ) : null}
        </div>
      </div>

      {/* PRESS-1 PR 3 — 외신 기사의 작은 사진 칸(판단 · 저장은 서버 · 발행된 기사는 고친 판 → [다시 발행]). */}
      {isPress ? <PressPhotoBox slug={article.slug} status={article.status} record={article} /> : null}

      {isPressDraft ? (
        <div className={styles.panel} data-testid="rewrite-panel">
          <textarea
            className={styles.textarea}
            value={note}
            placeholder={t("newsdesk.rewrite.hint")}
            aria-label={t("newsdesk.rewrite.hint")}
            onChange={(e) => setNote(e.target.value)}
            data-testid="rewrite-note"
          />
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.btn}
              onClick={handleRewrite}
              disabled={busy || rw.disabled || !note.trim()}
              data-testid="rewrite-draft"
            >
              {t("newsdesk.rewrite")}
            </button>
            <span className={styles.hint} data-testid="rewrite-count">
              {t("newsdesk.rewrite.count", { n: rw.n })}
            </span>
          </div>
        </div>
      ) : null}

      {article.sources.length > 0 ? (
        <div className={styles.panel} data-testid="sources-panel">
          <div className={styles.panelLabel}>{t("newsdesk.sources.title")}</div>
          <ul className={styles.sources}>
            {article.sources.map((s, i) => (
              <li key={`${s.url}|${i}`}>
                <a href={s.url} target="_blank" rel="noreferrer noopener">
                  {s.outlet} · {s.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <EvidencePanel evidence={article.evidence} />
    </div>
  );
}
