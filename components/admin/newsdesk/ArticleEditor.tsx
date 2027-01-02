/**
 * ArticleEditor — 뉴스데스크 문서 편집기 (NEWS-4 PR 4b · 원장 D-137 · 캔버스 ④).
 *
 *   도구줄: [KO][EN][ES] · [템플릿 다시 적용 n/3] · 템플릿: {이름} · [저장] [발행 / 발행 — 노랑 n 남음] [버리기]
 *   지면  : 머리 줄 → 헤드라인 → 부제 → 첫 그림(PressPhotoBox) → 리드 · 훅 / 데이터 / 킥 / 클로저 문단
 *           (그 자리에서 고침 · Enter = 새 문단 · ＋/−) → 둘째 그림(인포그래픽 — 코드가 그린다 · 글 칸 없음)
 *           → 셋째 그림 안내 → 배너 자리 표시 → 꼬리. 노랑은 걸린 자리 바로 아래 · 빨강은 지면 맨 위.
 *   NEWS-8 PR 2 — 도구줄 [기록 열기] → 저장 기록(최근 20번) → [이 저장으로 되돌리기](저장 전 고침으로 들어온다).
 *   아래  : 다시 쓰기 n/2(모든 초안 — 외신은 rewritePressDraft · 그 밖은 rewriteNewsDraft) → TIO 답 → 안내 한 줄 → 고칠 점 입력 칸 → [다시 쓰기] / TIO가 읽은 출처 → 근거 스냅샷
 *
 * [발행] 문(PR 196 규칙 · D-109 · D-126)은 그대로다 — 저장한 글 == 서버가 검사한 글 · 빨강 0 · 노랑 0 일 때만 켜진다.
 * [템플릿 다시 적용]이 도는 동안에는 지면을 잠근다(그 사이 손으로 고친 글이 덮이지 않게 · 4a 검토의 약속).
 * NEWS-12 — 인포그래픽 · 요약 띠 오른쪽 위 ✕ = − 와 같은 빼기(원장 D-172).
 * NEWS-8 PR 1 — −로 지운 조각은 "지웠습니다 · [되돌리기]"(⌘/Ctrl+Z — 글 칸 밖)로 저장 전까지 거꾸로 되돌린다 ·
 * 고르기 줄 · 입력 칸은 [닫기] · Esc · 바깥 누름으로 닫히고, 열린 동안 그 조각의 −는 꺼진다 · 고침이 남으면 창 닫기 경고.
 * 이 부품은 부르기만 한다 — 판단은 lib/news/deskState · deskDoc · blockEdit, 저장 · 검사는 서버.
 */
"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { showToast } from "@/lib/toast";
import { useT } from "@/lib/i18n/useT";
import {
  publishArticle,
  unpublishArticle,
  saveArticleFields,
  saveArticleRevision,
  discardDraft,
  rewritePressDraft,
  rewriteNewsDraft,
  reapplyNewsTemplate,
  clearNewsCheckWarnings,
  resolveNewsProof,
  type ArticleRecord,
} from "@/lib/news/newsClient";
import type { ArticleProofItem } from "@/lib/news/articleRecord";
import { LANGS, type ArticleBlock, type Lang, type LocalizedText, type LocalizedBlocks, type PhotoPlacement } from "@/lib/news/articleDoc";
import { firstFilledLang } from "@/lib/news/renderArticle";
import { isInfographicBlock } from "@/lib/news/infographic";
import { deskBodyProblem, insertBlockAcrossLangs, insertKinds, replaceBlockAcrossLangs, setBodyPhotoCredit, type FigureOrigins } from "@/lib/news/deskInsert";
import { PHOTO_CREDIT_MAX } from "@/lib/news/articlePhoto";
import { isEditTarget, pushUndo, removeLocked, removeWithUndo, restoreRemoved, type UndoEntry } from "@/lib/news/deskUndo";
import {
  blockEditableText,
  updateBlockText,
  cloneBlocksForTranslation,
  insertParagraphAfter,
  canRemoveBlock,
  dropEmptyParagraphs,
  applyAcrossLangs,
  splitAcrossLangs,
} from "@/lib/news/blockEdit";
import {
  acceptSaveResult,
  errorToastText,
  formatQueueStamp,
  openWarnings,
  publishGate,
  rewriteState,
  sameValue,
  translationStopped,
  type DeskText,
} from "@/lib/news/deskState";
import { blockLabels, figureSlots, proofAt, proofElsewhere, publishLabel, reapplyState, templateNameKey, type BlockLabel } from "@/lib/news/deskDoc";
import { DESK_TRANSLATE_COPY } from "@/lib/news/deskTranslateCopy";
import { articleCrumb } from "@/lib/news/articleCrumb";
import { useCrumbCategories } from "@/lib/news/useCrumbCategories";
import { Infographic } from "@/components/news/Infographic";
import { ArticleBodyPhoto } from "@/components/news/ArticleView";
import { AiReport } from "@/components/news/AiReport";
import newsTokens from "@/components/news/news.module.css";
import { SummaryBand } from "@/components/news/SummaryBand";
import { EvidencePanel } from "./EvidencePanel";
import { BandForm, FigureForm, InsertMenu, PhotoForm, type InsertKind } from "./InsertPanel";
import { PressPhotoBox } from "./PressPhotoBox";
import { HistoryPanel } from "./HistoryPanel";
import type { HistoryEntry } from "@/lib/news/textHistory";
import styles from "./newsdesk.module.css";

const textOf = (a: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }): DeskText => ({
  title: a.title,
  subhead: a.subhead,
  body: a.body,
});

const TAG_KEY: Record<BlockLabel, "newsdesk.tag.lead" | "newsdesk.tag.data" | "newsdesk.tag.kick" | "newsdesk.tag.closer"> = {
  lead: "newsdesk.tag.lead",
  data: "newsdesk.tag.data",
  kick: "newsdesk.tag.kick",
  closer: "newsdesk.tag.closer",
};
const TEXT_CLASS: Record<string, string> = { lead: styles.lead, paragraph: styles.para, closer: styles.closer };

/** 지면 글자 그대로 그 자리에서 고치는 칸 — 글 길이만큼 자란다. Enter 는 줄바꿈이 아니라 onEnter(글자 자리). */
function EditText({
  value,
  onChange,
  onEnter,
  className,
  testId,
  label,
  focus,
}: {
  value: string;
  onChange: (v: string) => void;
  onEnter?: (offset: number) => void;
  className: string;
  testId: string;
  label: string;
  /** 0 이 아닌 새 값이 오면 이 칸 맨 앞에 커서를 둔다(Enter 로 생긴 새 문단 · 누를 때마다 값이 바뀐다). */
  focus?: number;
}): JSX.Element {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  // NEWS-9 — 사진 옆에서 칸 폭이 바뀌면 높이를 다시 맞춘다(글이 칸 밖으로 숨지 않게).
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === w) return;
      w = el.clientWidth;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!focus) return;
    ref.current?.focus();
    ref.current?.setSelectionRange(0, 0);
  }, [focus]);
  return (
    <textarea
      ref={ref}
      rows={1}
      className={`${styles.edit} ${className}`}
      value={value}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        // 한글 조합 중의 Enter 는 글자를 끝내는 Enter 다 — 문단을 나누지 않는다.
        if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        onEnter?.(e.currentTarget.selectionStart);
      }}
      data-testid={testId}
    />
  );
}

export function ArticleEditor({
  article,
  textPending = false,
  limited,
  onSelect,
  onDirtyChange,
}: {
  article: ArticleRecord;
  /** NEWS-7 ③ — 발행된 기사에 아직 지면에 나가지 않은 글 고친 판이 있다(article 은 그 고친 판을 얹은 것). */
  textPending?: boolean;
  /** 이번 달 외신 한도에 닿았는가(getPressUsage). */
  limited: boolean;
  /** 다른 기사로 옮기기(다시 쓰기 새 초안) · null = 선택 풀기(버리기). */
  onSelect: (slug: string | null) => void;
  /** NEWS-8 ① 후속 — 저장하지 않은 고침이 있나를 뉴스데스크에 알린다(대기함에서 다른 초안을 고를 때 확인 창). */
  onDirtyChange?: (dirty: boolean) => void;
}): JSX.Element {
  const { t } = useT();
  const server = textOf(article);
  const [lang, setLang] = useState<Lang>(firstFilledLang(article.title) ?? "ko");
  /** NEWS-10 — [발행]을 눌러 서버가 번역 · 검사하는 동안(단추 "번역 중…"). */
  const [publishing, setPublishing] = useState(false);
  const [title, setTitle] = useState<LocalizedText>(article.title);
  const [subhead, setSubhead] = useState<LocalizedText>(article.subhead);
  const [body, setBody] = useState<LocalizedBlocks>(article.body);
  const [busy, setBusy] = useState(false);
  /** [템플릿 다시 적용]이 도는 중 — 지면을 잠근다. */
  const [reapplying, setReapplying] = useState(false);
  const [note, setNote] = useState("");
  /**
   * NEWS-5 — 열린 ＋ 고르기 창 · 입력 칸(한 번에 하나). at = 그 조각 자리.
   * menu = 고르기 창 · new-band / new-photo = 그 조각 바로 아래에 새로 넣는 칸 · edit = 그 자리의 그림 · 띠를 고치는 칸(NEWS-13 — 새 그림 칸은 없다).
   */
  const [open, setOpen] = useState<{ kind: "menu" | "new-band" | "new-photo" | "edit"; at: number } | null>(null);
  /** NEWS-8 — −로 지운 조각(최신이 끝). 저장 · 다른 기사 · 서버 글 다시 채움 때 비운다. */
  const [undo, setUndo] = useState<UndoEntry[]>([]);
  /** NEWS-8 PR 2 — 저장 기록 칸이 열려 있나. */
  const [historyOpen, setHistoryOpen] = useState(false);
  // NEWS-9 — 지금 적용된 사진 자리(사진 칸이 알려 준다) · 다른 기사를 열면 가운데부터.
  const [photoPlace, setPhotoPlace] = useState<PhotoPlacement>("center");
  useEffect(() => setPhotoPlace("center"), [article.slug]);
  const photoSide = photoPlace !== "center";
  /** 열린 고르기 줄 · 입력 칸이 든 조각 묶음 — 이 바깥을 누르면 닫는다. */
  const openZone = useRef<HTMLDivElement | null>(null);
  /** Enter 로 방금 생긴 문단의 번호(그 칸에 커서를 둔다). */
  const [focusAt, setFocusAt] = useState<{ i: number; n: number } | null>(null);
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
      // 조각 자리가 바뀔 수 있다 — 열린 고르기 창 · 입력 칸은 닫는다(엉뚱한 자리에 넣거나 덮지 않게 · 검토 지적 2026-12-14).
      setOpen(null);
      // 되돌릴 자리도 맞지 않게 된다(NEWS-8).
      setUndo([]);
    };
    if (slugRef.current !== article.slug) {
      slugRef.current = article.slug;
      seed(server);
      setLang(firstFilledLang(article.title) ?? "ko");
      setNote("");
      setFocusAt(null);
      setOpen(null);
      setHistoryOpen(false);
      return;
    }
    // 고침이 없으면(마지막으로 채운 글 그대로) 서버 글을 받는다. 서버가 내 저장과 같아졌으면 기준만 옮긴다.
    if (sameValue(local, seeded.current) || sameValue(local, server)) seed(server);
  }, [article.slug, serverKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = !sameValue(local, server);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  // NEWS-8 ④ — 저장하지 않은 고침이 있으면 창 닫기 · 새로 고침 때 브라우저 기본 경고(새 문구 없음).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // NEWS-8 ② — 열린 고르기 줄 · 입력 칸은 Esc · 그 줄 바깥 누름으로 닫힌다(글은 그대로).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    const onDown = (e: PointerEvent) => {
      const zone = openZone.current;
      if (zone && e.target instanceof Node && !zone.contains(e.target)) setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  // NEWS-8 ① — ⌘/Ctrl+Z 는 글 칸 밖에 초점이 있을 때만 지운 조각을 되돌린다(글 칸 안은 브라우저 글자 되돌리기).
  const undoLastRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z") return;
      if (isEditTarget(document.activeElement as HTMLElement | null)) return;
      e.preventDefault();
      undoLastRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const gate = publishGate({
    status: article.status,
    text: server,
    checkedText: article.checkedText,
    checkBlocked: article.checkBlocked,
    proofBlocked: article.proofBlocked,
    dirty,
  });
  // 첫 사진 출처 빨강(field "photo")은 사진 칸이 지금 사진에서 직접 보인다(대표 2026-12-21) — 여기서는 겹쳐 보이지 않는다. [발행] 잠금(gate)은 그대로 센다.
  const warnings = openWarnings(article).filter((w) => !(w.rule === "photo" && w.field === "photo"));
  const isDraft = article.status === "draft";
  const isPressDraft = article.origin === "cron_press" && isDraft;
  // 한 달 외신 한도는 외신 초안만 잠근다(그 밖의 초안 다시 쓰기는 뉴스 초안 모델 · 웹 검색 없음).
  const rw = rewriteState({ rewriteCount: article.rewriteCount, limited: isPressDraft && limited });
  const ra = reapplyState(article, dirty);
  const pub = publishLabel(article);
  const tplKey = templateNameKey(article);
  const categories = useCrumbCategories();

  const blocks = body[lang] ?? [];
  const labels = blockLabels(blocks);
  const figs = figureSlots(blocks);
  const closerAt = blocks.findIndex((b) => b.type === "closer");
  const otherProof = proofElsewhere(article.proofItems, lang, blocks.length);
  const langEmpty = (title[lang] ?? "").trim() === "" && blocks.length === 0;
  // NEWS-10 — 발행 전(초안 · 내린 기사)의 EN · ES 탭은 안내 한 줄만(번역은 발행 때 한국어 최종본으로 한 번).
  const preTranslate = article.status !== "published" && lang !== "ko";
  const stopped = article.status !== "published" && translationStopped(article);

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
      // NEWS-5 — 그림 2개 · 띠 1개 · 조각 모양(넣기 칸이 막지만 한 번 더 — 어긋난 본문은 저장하지 않는다).
      if (deskBodyProblem(dropEmptyParagraphs(body))) throw new Error("desk body problem");
      // NEWS-7 ③ — 발행된 기사는 지면이 아니라 고친 판에 저장한다([다시 발행]으로 나간다 · D-133).
      const saved =
        article.status === "published"
          ? await saveArticleRevision(sentSlug, { title, subhead, body })
          : await saveArticleFields(sentSlug, { title, subhead, body });
      // 버린 빈 단락까지 맞추고 기준도 저장한 글로 옮긴다 — 그 뒤 다른 곳의 고침을 받아들일 수 있게.
      // 저장을 기다리는 사이 다른 기사를 골랐거나 본문을 더 고쳤으면 넣지 않는다.
      if (acceptSaveResult({ sentSlug, currentSlug: slugRef.current, sentBody, currentBody: bodyRef.current })) {
        setBody(saved);
        seeded.current = { title, subhead, body: saved };
        setOpen(null);
      }
      // 저장이 끝나면 되돌릴 목록은 비운다(저장 뒤는 저장 기록 — NEWS-8 PR 2).
      setUndo([]);
      showToast("저장되었습니다.");
    }, () => "저장에 실패했어요.");

  // NEWS-10(원장 D-168) — [발행] = 서버 한 번: 한국어가 바뀌었으면 번역 → 세 판 빨강 → 발행. 노랑은 막지 않는다.
  const handlePublish = () =>
    run(async () => {
      setPublishing(true);
      try {
        const outcome = await publishArticle(article);
        if (outcome === "published") showToast("발행되었습니다.");
        else if (outcome === "blocked") showToast(DESK_TRANSLATE_COPY.stopped);
        else showToast("발행에 실패했어요.");
      } finally {
        setPublishing(false);
      }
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
      const r = isPressDraft ? await rewritePressDraft(article.slug, note.trim()) : await rewriteNewsDraft(article.slug, note.trim());
      if (r.outcome === "created" && r.slug) onSelect(r.slug);
      else if (r.outcome === "limit") showToast(t("newsdesk.limitReached"));
      else showToast(t("newsdesk.error.generateFailed"));
    }, () => t("newsdesk.error.generateFailed"));

  // 서버가 같은 초안의 글을 새로 쓴다 — 끝나면 구독으로 새 글이 온다(고침이 없으니 그대로 받는다).
  const handleReapply = () =>
    run(async () => {
      setReapplying(true);
      try {
        await reapplyNewsTemplate(article.slug);
      } finally {
        setReapplying(false);
      }
    }, errorToastText);

  function addAfter(i: number): void {
    setBody((b) => applyAcrossLangs(b, lang, (bs) => insertParagraphAfter(bs, i)).body);
    setOpen(null);
  }
  function removeAt(i: number): void {
    // 고르기 줄 · 입력 칸이 열린 조각은 지우지 않는다(단추도 꺼져 있다 — 대표가 겪은 길 2026-12-15).
    if (removeLocked(open, i) || reapplying) return;
    const r = removeWithUndo(bodyRef.current, lang, i);
    if (r.body === bodyRef.current) return;
    setBody(r.body);
    setUndo((s) => pushUndo(s, r.entry));
    setOpen(null);
  }
  /** 마지막으로 지운 조각을 세 언어 판 그 자리에 · 그 내용 그대로. */
  function undoLast(): void {
    const top = undo[undo.length - 1];
    if (!top || reapplying) return;
    setBody((b) => restoreRemoved(b, top));
    setUndo((s) => s.slice(0, -1));
    setOpen(null);
  }
  undoLastRef.current = undoLast;
  /** 기록의 글을 편집기에 — 아직 저장 전(대표가 [저장]을 눌러야 서버에 들어간다). 지운 조각 자리는 맞지 않게 되니 비운다. */
  function restoreHistory(e: HistoryEntry<ArticleBlock>): void {
    setTitle(e.title);
    setSubhead(e.subhead);
    setBody(e.body);
    setUndo([]);
    setOpen(null);
    setFocusAt(null);
    setHistoryOpen(false);
  }
  /** ＋ — 고르기 창을 열고 닫는다(새로 넣는 칸이 열려 있으면 그것도 닫힌다). */
  function toggleMenu(i: number): void {
    setOpen((o) => (o && o.at === i && o.kind !== "edit" ? null : { kind: "menu", at: i }));
  }
  function pick(i: number, k: InsertKind): void {
    if (k === "paragraph") {
      addAfter(i);
      setOpen(null);
    } else setOpen({ kind: k === "photo" ? "new-photo" : "new-band", at: i });
  }
  function insertAt(i: number, block: ArticleBlock): void {
    setBody((b) => insertBlockAcrossLangs(b, lang, i, block));
    setOpen(null);
  }
  function replaceAt(i: number, block: ArticleBlock, origins?: FigureOrigins): void {
    setBody((b) => replaceBlockAcrossLangs(b, lang, i, block, origins));
    setOpen(null);
  }
  const toggleEdit = (i: number) => setOpen((o) => (o?.kind === "edit" && o.at === i ? null : { kind: "edit", at: i }));
  const kinds = insertKinds(blocks);
  function splitAt(i: number, offset: number): void {
    const next = splitAcrossLangs(body, lang, i, offset);
    if (next === body) return;
    setBody(next);
    setOpen(null);
    setFocusAt((f) => ({ i: i + 1, n: (f?.n ?? 0) + 1 }));
  }

  /** NEWS-15 — 한글 이름을 확인하지 못한 이름: 고칠 제안이 없다([그대로 두기]만). */
  const noKoreanName = (it: ArticleProofItem) => it.name !== undefined && it.name.ko === "";

  const proofRows = (items: ArticleProofItem[], other = false) =>
    items.length > 0 ? (
      <div className={`${styles.proofBox} ${other ? styles.proofOther : ""}`} data-testid={other ? "editor-proof-other" : "editor-proof"}>
        {items.map((it) => (
          <div key={it.id} className={styles.proofRow} data-testid="proof-item" data-proof-id={it.id} data-proof-field={it.field}>
            <div className={styles.proofLine}>
              <span className={styles.proofLang} data-testid="proof-lang">
                {it.lang.toUpperCase()}
              </span>
              <span className={styles.proofText} data-testid="proof-original">
                {it.original}
              </span>
              {noKoreanName(it) ? null : (
                <>
                  <span aria-hidden="true">→</span>
                  <span className={styles.proofText} data-testid="proof-suggestion">
                    {it.suggestion}
                  </span>
                </>
              )}
            </div>
            {it.name || it.reason ? (
              <div className={styles.proofReason} data-testid="proof-reason">
                {it.name ? t(it.name.ko ? "newsdesk.proof.englishName" : "newsdesk.proof.noKoreanName", it.name) : it.reason}
              </div>
            ) : null}
            <div className={styles.proofActions}>
              {noKoreanName(it) ? null : (
                <button
                  type="button"
                  className={`${styles.btn} ${styles.small} ${styles.btnPrimary}`}
                  onClick={() => handleProof(it.id, "fix")}
                  disabled={busy || dirty}
                  data-testid="proof-fix"
                >
                  {t("newsdesk.proof.fix")}
                </button>
              )}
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
    ) : null;

  const thirdNote = figs.thirdNotice ? (
    <div className={styles.thirdNote} data-testid="figure-third-none">
      {t("newsdesk.figure.thirdNone")}
    </div>
  ) : null;

  function renderBlock(block: ArticleBlock, i: number): JSX.Element {
    const label = labels[i];
    const slot = figs.slots[i];
    const fields = blockEditableText(block);
    const editing = open?.kind === "edit" && open.at === i;
    const locked = removeLocked(open, i);
    // NEWS-12(원장 D-172) — 그림 · 요약 띠 오른쪽 위 ✕ = − 와 같은 일(그 조각 빼기 · 세 언어 판 같은 자리 · 묻지 않음 · [되돌리기]로 살림).
    const figClose = (
      <button
        type="button"
        className={`${styles.iconBtn} ${styles.figClose}`}
        aria-label={t("newsdesk.close")}
        title={t("newsdesk.close")}
        onClick={() => removeAt(i)}
        disabled={locked || reapplying}
        data-testid="figure-close"
      >
        ✕
      </button>
    );
    return (
      <div key={i} ref={open?.at === i ? openZone : undefined}>
        {i === closerAt ? thirdNote : null}
        <div className={styles.row} data-testid="edit-block" data-block-type={block.type}>
          {label ? (
            <div className={`${styles.tag} ${label === "lead" || label === "kick" ? styles.tagStrong : ""}`} data-testid="block-tag" data-tag={label}>
              {t(TAG_KEY[label])}
            </div>
          ) : null}
          {slot === "second" ? (
            <div className={styles.tag} data-testid="block-tag" data-tag="second">
              {t("newsdesk.figure.second")}
              <br /> {t("newsdesk.figure.infographic")}
            </div>
          ) : null}
          {isInfographicBlock(block) ? (
            <div className={`${newsTokens.tokens} ${styles.figWrap}`}>
              {/* NEWS-5 — 누르면 같은 입력 칸으로 고친다(AI 가 만든 그림도). */}
              <div
                className={styles.pickable}
                role="button"
                tabIndex={0}
                aria-label={t("newsdesk.figure.infographic")}
                aria-expanded={editing}
                onClick={() => toggleEdit(i)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), toggleEdit(i))}
                data-testid="edit-figure"
              >
                <Infographic block={block} lang={lang} />
              </div>
              {figClose}
              <div className={styles.figNote}>{t("newsdesk.figure.note")}</div>
            </div>
          ) : block.type === "hero" ? (
            <div className={`${newsTokens.tokens} ${styles.figWrap}`}>
              <div
                className={styles.pickable}
                role="button"
                tabIndex={0}
                aria-label={t("newsdesk.insert.band")}
                aria-expanded={editing}
                onClick={() => toggleEdit(i)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), toggleEdit(i))}
                data-testid="edit-band"
              >
                <SummaryBand block={block} />
              </div>
              {figClose}
            </div>
          ) : block.type === "photo" ? (
            // NEWS-11 — 본문 사진은 지면 그대로(가운데 · 본문 폭 · 아래 "사진: {출처}" 줄). 사진을 바꾸려면 −로 빼고 다시 넣는다.
            // 대표 2026-12-21 — 아래 "사진 출처" 칸에서 출처 글을 고친다(세 판 같은 사진에 함께 · 편집기 [저장]으로 · 빈칸은 빨강).
            <div className={`${newsTokens.tokens} ${styles.figWrap}`} data-testid="edit-photo">
              <ArticleBodyPhoto photo={block.photo} />
              <label className={styles.photoCreditRow}>
                <span className={styles.hint}>{t("newsdesk.photo.creditLabel")}</span>
                <input
                  className={styles.input}
                  value={block.photo.credit ?? ""}
                  maxLength={PHOTO_CREDIT_MAX}
                  onChange={(e) => setBody((b) => setBodyPhotoCredit(b, lang, i, e.target.value))}
                  data-testid="edit-photo-credit-input"
                />
              </label>
            </div>
          ) : block.type === "lead" || block.type === "paragraph" || block.type === "closer" ? (
            <EditText
              className={TEXT_CLASS[block.type]}
              value={block.text}
              label={label ? t(TAG_KEY[label]) : block.type}
              onChange={(v) => setBody((b) => ({ ...b, [lang]: updateBlockText(b[lang] ?? [], i, "text", v) }))}
              onEnter={(offset) => splitAt(i, offset)}
              focus={focusAt?.i === i ? focusAt.n : 0}
              testId="edit-block-text"
            />
          ) : (
            // 옛 기사의 숫자 칸 · 대진 칸(D-124 뒤로는 새로 생기지 않는다) — 글 칸만 그대로 고친다.
            <div className={styles.oldBlock}>
              {fields.map((f) => (
                <input
                  key={f.path}
                  className={styles.input}
                  value={f.value}
                  onChange={(e) => setBody((b) => ({ ...b, [lang]: updateBlockText(b[lang] ?? [], i, f.path, e.target.value) }))}
                />
              ))}
            </div>
          )}
          <span className={styles.tools}>
            <button
              type="button"
              className={styles.iconBtn}
              aria-label={t("newsdesk.para.add")}
              title={t("newsdesk.para.add")}
              aria-expanded={open?.at === i && open.kind !== "edit"}
              onClick={() => toggleMenu(i)}
              data-testid="para-add"
            >
              ＋
            </button>
            {canRemoveBlock(block) ? (
              <button type="button" className={styles.iconBtn} aria-label={t("newsdesk.para.remove")} title={t("newsdesk.para.remove")} onClick={() => removeAt(i)} disabled={locked || reapplying} data-testid="para-remove">
                −
              </button>
            ) : null}
          </span>
        </div>
        {editing && isInfographicBlock(block) ? <FigureForm key={`${lang}-${i}`} keep={block} lang={lang} onInsert={(b, origins) => replaceAt(i, b, origins)} onClose={() => setOpen(null)} /> : null}
        {editing && block.type === "hero" ? <BandForm key={`${lang}-${i}`} keep={block} onInsert={(b) => replaceAt(i, b)} onClose={() => setOpen(null)} /> : null}
        {proofRows(proofAt(article.proofItems, lang, `body.${i}`))}
        {open?.at === i && open.kind === "menu" ? <InsertMenu kinds={kinds} onPick={(k) => pick(i, k)} onClose={() => setOpen(null)} /> : null}
        {open?.at === i && open.kind === "new-band" ? <BandForm onInsert={(b) => insertAt(i, b)} onClose={() => setOpen(null)} /> : null}
        {open?.at === i && open.kind === "new-photo" ? <PhotoForm slug={article.slug} onInsert={(b) => insertAt(i, b)} onClose={() => setOpen(null)} /> : null}
      </div>
    );
  }

  // 지면 머리 줄 = 기사 페이지와 같은 계산(외신 "K-POP · WORLD PRESS" · 그 밖은 분류 글자) + 시각.
  const kicker = [articleCrumb(article, categories, lang), formatQueueStamp(article.publishedAtMs ?? article.createdAtMs)].filter(Boolean).join(" · ");

  // NEWS-9 — 부제 칸(사진이 옆 자리면 사진 뒤에서 사진 옆에 선다).
  const subheadRow = (
    <div className={photoSide ? styles.flowSide : undefined}>
      <EditText className={styles.subhead} value={subhead[lang] ?? ""} label="부제" onChange={(v) => setSubhead((x) => ({ ...x, [lang]: v }))} testId="edit-subhead" />
      {proofRows(proofAt(article.proofItems, lang, "subhead"))}
    </div>
  );

  return (
    <>
      <div className={styles.toolbar} data-testid="editor-toolbar">
        <div className={styles.tabs} role="group">
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              className={`${styles.tab} ${l === lang ? styles.tabActive : ""} ${(title[l] ?? "").trim() === "" ? styles.tabEmpty : ""}`}
              aria-pressed={l === lang}
              onClick={() => {
                setLang(l);
                setFocusAt(null);
                setOpen(null);
              }}
              data-testid={`lang-tab-${l}`}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        {isDraft ? (
          <button
            type="button"
            className={`${styles.btn} ${styles.btnRoyal}`}
            onClick={handleReapply}
            disabled={busy || ra.disabled}
            data-testid="reapply-template"
            data-count={ra.n}
          >
            {t("newsdesk.reapply", { n: ra.n })}
          </button>
        ) : null}
        {tplKey ? (
          <span className={styles.hint} data-testid="template-name">
            {t("newsdesk.template.name", { name: t(tplKey) })}
          </span>
        ) : null}
        <div className={styles.toolRight}>
          {gate === "checking" ? (
            <span className={styles.checking} role="status" data-testid="publish-checking">
              {t("newsdesk.checking")}
            </span>
          ) : null}
          {stopped && !publishing ? (
            <span className={styles.warnLine} role="alert" data-testid="translation-stopped">
              {DESK_TRANSLATE_COPY.stopped}
            </span>
          ) : null}
          <button
            type="button"
            className={styles.btn}
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((v) => !v)}
            disabled={reapplying}
            data-testid="history-open"
          >
            {t("newsdesk.history.open")}
          </button>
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
              {publishing ? DESK_TRANSLATE_COPY.translating : pub.n > 0 ? t("newsdesk.publish.yellowLeft", { n: pub.n }) : "발행"}
            </button>
          ) : (
            <a className={styles.btn} href={`/news/${article.slug}`} target="_blank" rel="noreferrer">
              발행 페이지 열기 ↗
            </a>
          )}
          {isDraft ? (
            <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={handleDiscard} disabled={busy} data-testid="discard-draft">
              {t("newsdesk.discard")}
            </button>
          ) : null}
        </div>
      </div>

      {historyOpen ? <HistoryPanel slug={article.slug} lang={lang} refreshKey={serverKey} onRestore={restoreHistory} /> : null}

      <fieldset className={styles.lock} disabled={reapplying} data-testid="editor-lock" data-locked={reapplying ? "1" : "0"}>
        <article className={`${styles.paper} ${photoSide ? styles.paperSide : ""}`} data-testid="editor-paper">
          <div className={styles.paperTop}>
            <span className={styles.mono} data-testid="editor-slug">
              편집기 · {article.slug} · {article.status}
            </span>
            <span data-testid="edit-hint">{t("newsdesk.editHint")}</span>
          </div>

          {warnings.length > 0 ? (
            <div className={styles.warnBox} data-testid="editor-warnings">
              {warnings.map((w, i) => (
                <div key={`${w.rule}|${w.lang}|${w.field}|${w.match}|${i}`} className={styles.warnLine}>
                  {w.rule === "crown_card" ? t("newsdesk.warning.crownCard") : t("newsdesk.warning", { term: w.match })}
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
          {proofRows(otherProof, true)}

          {preTranslate ? (
            <div className={styles.field} role="note" data-testid="translate-on-publish-note">
              {DESK_TRANSLATE_COPY.draftLangNote}
            </div>
          ) : (
          <>
          {kicker ? <div className={styles.kicker} data-testid="article-kicker">{kicker}</div> : null}
          {langEmpty ? (
            <div className={styles.field}>
              <button type="button" className={`${styles.btn} ${styles.small}`} onClick={copyFromSource}>
                원문 복사 (이 언어가 비어 있음)
              </button>
            </div>
          ) : null}

          <EditText className={styles.h1} value={title[lang] ?? ""} label="제목" onChange={(v) => setTitle((x) => ({ ...x, [lang]: v }))} testId="edit-title" />
          {proofRows(proofAt(article.proofItems, lang, "title"))}
          {photoSide ? null : subheadRow}

          {/* 첫 그림 — 모든 기사(대표 2026-12-10). 판단 · 저장은 서버 · 발행된 기사는 고친 판 → [다시 발행].
              NEWS-9 — 사진이 옆 자리면 부제가 사진 뒤로 와서 사진 옆에 선다(사진 칸은 늘 이 자리 — 다시 그려지지 않게). */}
          <PressPhotoBox
            slug={article.slug}
            status={article.status}
            record={article}
            textPending={textPending}
            textChecking={textPending && !sameValue(server, article.checkedText)}
            onPlacement={setPhotoPlace}
          />

          {photoSide ? subheadRow : null}

          {blocks.map(renderBlock)}
          {closerAt < 0 ? thirdNote : null}
          </>
          )}

          <div className={styles.bannerMark} aria-hidden="true" data-testid="banner-mark">
            728×90
          </div>

          <footer className={styles.tail}>
            {article.sources.length > 0 ? (
              <div data-testid="paper-sources">
                {t("news.article.sources")}: {article.sources.map((s) => s.outlet).filter((o, i, all) => o && all.indexOf(o) === i).join(" · ")}
              </div>
            ) : null}
            <div>{t("news.article.byline")}</div>
            <div className={newsTokens.tokens}>
              <AiReport asOf={article.evidence.asOf} />
            </div>
          </footer>

          {/* 내리기는 편집기 맨 아래(대표 2026-11-02 — 옮기지 않는다). */}
          {article.status === "published" ? (
            <div className={`${styles.actions} ${styles.paperActions}`}>
              <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={handleUnpublish} disabled={busy} data-testid="unpublish-article">
                내리기
              </button>
            </div>
          ) : null}
        </article>
        {undo.length > 0 ? (
          // NEWS-8 ① — 지운 직후 안내와 단추(대표 승인 2026-12-15 §5 1번). 되돌릴 것이 남아 있는 동안 보인다 · 지면 아래에 붙어 있다.
          <div className={styles.undoBar} role="status" data-testid="undo-bar">
            <span data-testid="undo-note">{t("newsdesk.undo.deleted")}</span>
            <button type="button" className={`${styles.btn} ${styles.small}`} onClick={undoLast} disabled={reapplying} data-testid="undo-do">
              {t("newsdesk.undo.do")}
            </button>
          </div>
        ) : null}
      </fieldset>

      {isDraft ? (
        <section className={styles.panel} data-testid="rewrite-panel">
          <div className={styles.panelTitle} data-testid="rewrite-count">
            {t("newsdesk.rewrite.count", { n: rw.n })}
          </div>
          {article.rewriteReply ? (
            <div className={styles.reply} data-testid="rewrite-reply">
              <div className={styles.replyHead}>{t("newsdesk.rewrite.reply", { time: formatQueueStamp(article.createdAtMs) })}</div>
              <div className={styles.replyText} data-testid="rewrite-reply-text">
                {article.rewriteReply}
              </div>
            </div>
          ) : null}
          <div className={styles.hint} data-testid="rewrite-text-only">
            {t("newsdesk.rewrite.textOnly")}
          </div>
          <label className={styles.fieldLabel} htmlFor="rewrite-note" style={{ marginTop: 10 }}>
            {t("newsdesk.rewrite.hint")}
          </label>
          <textarea id="rewrite-note" className={styles.textarea} value={note} onChange={(e) => setNote(e.target.value)} data-testid="rewrite-note" />
          <div className={styles.actions}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnRoyal}`}
              onClick={handleRewrite}
              disabled={busy || rw.disabled || !note.trim()}
              data-testid="rewrite-draft"
            >
              {t("newsdesk.rewrite")}
            </button>
          </div>
        </section>
      ) : null}

      <section className={styles.panel} data-testid="evidence-section">
        {article.sources.length > 0 ? (
          <div data-testid="sources-panel">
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
      </section>
    </>
  );
}
