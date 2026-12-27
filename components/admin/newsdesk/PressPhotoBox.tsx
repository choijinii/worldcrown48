/**
 * PressPhotoBox — 기사의 작은 사진 칸 (PRESS-1 PR 3 · 설계 5-4 · 대표 2026-12-07 · 12-09).
 * 처음엔 외신 기사에만 있었고, 지금은 모든 기사에 있다(대표 2026-12-10) — 외신이 아닌 기사는 서버가 미리 고르지 않는다.
 *
 *   첫 그림        [사진 — 지면 크기]
 *   AI가 고름      (안내 글 ·) 사진: {작가} · {라이선스}
 *                 [사진 고르기] [사진 직접 넣기] ([다시 발행] — 발행된 기사 · NEWS-11 [사진 바꾸기] 없앰)
 *                 사진 출처 (작가 · 사이트) [________] [저장]   (대표 2026-12-21 — 지금 사진의 출처 글이 채워져 보이고 고쳐 저장)
 *                 확인 필요: 사진 출처 (작가 · 사이트)        (출처 빈칸이면 — 늘 지금 사진에서 계산 · 발행 · [다시 발행]은 서버가 막는다)
 *                 사진 자리  [왼쪽] [오른쪽] [가운데]   (NEWS-9 — 사진이 있을 때만 · 지금 적용된 값이 켜짐)
 *   (NEWS-4 PR 4b — 문서 편집기 지면 안의 첫 그림 자리 · 캔버스 ④)
 *
 * 이 부품은 **부르기만** 한다 — 고르고 · 직접 넣고 · 채우는 판단과 저장은 모두 서버 콜러블
 * (setPressPhoto · listPressPhotos · getArticleRevision · republishArticle)에 있다. 뉴스데스크 개편(NEWS-4)의
 * 새 편집기는 이 부품을 그대로 옮기거나 같은 콜러블을 부른다.
 *
 * 발행된 기사에서 사진을 바꾸면 "고친 판"에만 적히고 지면은 옛 사진 그대로다 — [다시 발행]을 눌러야 나간다.
 * 사진 칸은 글의 저장 · 검사 · [발행] 흐름과 따로 논다(서버만 쓰는 칸).
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import { showToast } from "@/lib/toast";
import { PHOTO_CREDIT_MAX, photoCaption, photoCredited, photoFolderKey, photoPlacement, validateCredit, type PhotoSize } from "@/lib/news/articlePhoto";
import { errorToastText, republishState, translationStopped } from "@/lib/news/deskState";
import { DESK_TRANSLATE_COPY } from "@/lib/news/deskTranslateCopy";
import {
  getArticleRevision,
  listPressPhotos,
  republishArticle,
  setPressPhoto,
  uploadPressPhotoTemp,
  type PhotoView,
  type ArticleRecord,
  type PhotoPickerData,
} from "@/lib/news/newsClient";
import type { ArticleStatus, PhotoPlacement } from "@/lib/news/articleDoc";
import { PressPhotoPicker } from "./PressPhotoPicker";
import styles from "./newsdesk.module.css";

function creditText(view: PhotoView | null, label: string): string {
  if (!view?.photo) return "";
  const c = photoCaption(view.photo).credit;
  if (!c) return "";
  return `${label} ${c.kind === "upload" ? c.text : [c.author, c.licenseName].filter(Boolean).join(" · ")}`;
}

export function PressPhotoBox({
  slug,
  status,
  record,
  textPending = false,
  textChecking = false,
  onPlacement,
}: {
  slug: string;
  /** NEWS-9 — 지금 적용된 사진 자리를 편집기에 알린다(편집기 지면이 같은 자리로 그린다). */
  onPlacement?: (p: PhotoPlacement) => void;
  status: ArticleStatus;
  /** 기사의 빨강 · 노랑 — 남아 있으면 [다시 발행]을 끄고 이유 줄을 보인다(서버도 같은 조건으로 막는다). 글 고친 판이 있으면 그 글의 것. */
  record: Pick<ArticleRecord, "checkWarnings" | "clearedWarnings" | "proofItems">;
  /** NEWS-7 ③ — 지면에 나가지 않은 글 고친 판이 있다. */
  textPending?: boolean;
  /** 고친 글을 서버가 아직 검사하는 중(저장 직후) — [다시 발행]을 잠시 끈다. */
  textChecking?: boolean;
}): JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<PhotoView | null>(null);
  const [busy, setBusy] = useState(false);
  const [credit, setCredit] = useState("");
  const [creditError, setCreditError] = useState(false);
  const [picker, setPicker] = useState<PhotoPickerData | null>(null);
  /** [사진 고르기] 폴더 선택 칸에서 지금 고른 폴더 — 열 때마다 서버가 준 처음 폴더(기사 키워드 폴더)로. */
  const [folderKey, setFolderKey] = useState<string | null>(null);
  /** 방금 누른 [다시 발행]을 서버가 blocked 로 거절했는가 — 이유 줄을 보인다. */
  const [serverBlocked, setServerBlocked] = useState(false);
  /** NEWS-10 — [다시 발행]을 눌러 서버가 번역 · 검사하는 동안(단추 "번역 중…"). */
  const [republishing, setRepublishing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  /** NEWS-9 — 폭 · 높이가 저장 안 된 옛 사진은 읽은 뒤 잰다. */
  const [measured, setMeasured] = useState<PhotoSize | null>(null);
  const published = status === "published";
  const rep = republishState({ record, pending: !!view?.pending || textPending, serverBlocked });
  // 대표 2026-12-21 — 서버가 준 사진이 바뀔 때마다 출처 칸에 그 사진의 출처 글(CC 사진은 빈칸 — 작가 · 라이선스 표기가 남는다).
  useEffect(() => {
    setCredit(view?.photo?.credit ?? "");
  }, [view]);

  // 초안을 열면 서버가 미리 고른다(ensure). 그 밖에는 지금 보일 사진(고친 판 우선)만 읽는다.
  useEffect(() => {
    let alive = true;
    setView(null);
    setPicker(null);
    setCredit("");
    setCreditError(false);
    setServerBlocked(false);
    setMeasured(null);
    (status === "draft" ? setPressPhoto(slug, "ensure") : getArticleRevision(slug))
      .then((v) => alive && setView(v))
      // 뒤에서 읽는 것이라 오류로 찍지 않는다 — 읽는 도중 화면을 떠나면(다른 페이지로 이동) 끊긴 요청이 여기로 온다.
      .catch((e) => console.warn("[PressPhotoBox] read", e));
    return () => {
      alive = false;
    };
  }, [slug, status]);

  async function run(fn: () => Promise<void>): Promise<void> {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      console.error("[PressPhotoBox]", e);
      const code = (e as { details?: { code?: unknown } } | null)?.details?.code;
      if (code === "photo-credit-required") setCreditError(true);
      else showToast(errorToastText(e));
    } finally {
      setBusy(false);
    }
  }

  const openPicker = () =>
    run(async () => {
      const data = await listPressPhotos(slug);
      setFolderKey(data.initialFolder ? photoFolderKey(data.initialFolder) : null);
      setPicker(data);
    });
  const pick = (photoId: string) =>
    run(async () => {
      setView(await setPressPhoto(slug, "pick", { photoId }));
      setPicker(null);
    });

  function startUpload(): void {
    // 출처 한 줄이 있어야만 파일을 고를 수 있다(서버도 같은 검사를 한다).
    if (!validateCredit(credit)) {
      setCreditError(true);
      return;
    }
    fileRef.current?.click();
  }
  const onFile = (file: File | undefined) => {
    if (!file) return;
    void run(async () => {
      const uploadPath = await uploadPressPhotoTemp(file);
      setView(await setPressPhoto(slug, "upload", { uploadPath, credit }));
    });
  };
  // 출처 칸 [저장] — 그 기사 사진 칸에만(초안 = 바로 · 발행된 기사 = 고친 판 → [다시 발행]) · 빈칸도 적는다(빨강).
  const saveCredit = () => run(async () => setView(await setPressPhoto(slug, "credit", { credit })));

  // NEWS-10(원장 D-168) — [다시 발행]도 [발행]과 같은 길: 한국어가 바뀌었으면 번역 → 세 판 빨강 → 옮김. 노랑은 막지 않는다.
  const republish = () =>
    run(async () => {
      setRepublishing(true);
      try {
        const r = await republishArticle(slug);
        // 빨강이 남아(또는 검사가 아직이라) 서버가 막음 — 단추 아래 이유 줄로 보인다(PROOF-FIX-1).
        setServerBlocked(r.outcome === "blocked");
        if (r.outcome === "translate-failed" || r.outcome === "changed") showToast("발행에 실패했어요.");
        setView(await getArticleRevision(slug));
      } finally {
        setRepublishing(false);
      }
    });

  const photo = view?.photo ?? null;
  const caption = photo ? photoCaption(photo) : null;
  /** 첫 사진 출처 빈칸 — 빨강 줄 · [다시 발행] 끔(서버도 같은 판단 photoCredited 으로 막는다). */
  const photoRed = !!photo && !photoCredited(photo);
  const creditChanged = !!photo && credit.trim() !== (photo.credit ?? "").trim();
  const placement = photoPlacement(photo, measured);
  const needsMeasure = !!photo && !photo.placement && !(photo.width && photo.height);
  useEffect(() => {
    if (view) onPlacement?.(placement);
  }, [view, placement, onPlacement]);
  const place = (p: PhotoPlacement) => run(async () => setView(await setPressPhoto(slug, "place", { placement: p })));
  const sideClass = photo && placement === "left" ? styles.photoBoxLeft : photo && placement === "right" ? styles.photoBoxRight : "";
  return (
    <div
      className={`${styles.row} ${styles.photoBox} ${sideClass}`}
      data-testid="press-photo-box"
      data-pending={view?.pending ? "1" : "0"}
      data-placement={photo ? placement : ""}
    >
      {/* 지면의 첫 그림 자리(캔버스 ④) — 폴더 사진은 서버가 골랐다는 꼬리표, 직접 넣은 사진에는 없다. */}
      <div className={styles.tag}>
        {t("newsdesk.figure.first")}
        {photo && photo.kind !== "upload" ? (
          <>
            <br />{" "}
            <span data-testid="press-photo-by-ai">{t("newsdesk.photo.byAi")}</span>
          </>
        ) : null}
      </div>
      <figure className={styles.photoFig}>
        {photo ? (
          <img
            className={styles.photoBig}
            src={photo.url}
            alt=""
            data-testid="press-photo-thumb"
            data-photo-id={photo.photoId ?? photo.kind ?? ""}
            onLoad={(e) => {
              const im = e.currentTarget;
              if (needsMeasure && im.naturalWidth > 0 && im.naturalHeight > 0) setMeasured({ width: im.naturalWidth, height: im.naturalHeight });
            }}
          />
        ) : (
          <div className={styles.photoNone} aria-hidden="true" />
        )}
        {photo ? (
          <figcaption className={styles.photoCap}>
            {caption?.note ? `${t("news.article.photoNote")} · ` : ""}
            <span data-testid="press-photo-credit">{creditText(view, t("news.article.photoLabel"))}</span>
          </figcaption>
        ) : null}
      </figure>
      <div className={styles.photoBtns}>
        <button type="button" className={styles.btn} onClick={openPicker} disabled={busy || !view} data-testid="press-photo-choose">
          {t("newsdesk.photo.choose")}
        </button>
        <button type="button" className={styles.btn} onClick={startUpload} disabled={busy || !view} data-testid="press-photo-upload">
          {t("newsdesk.photo.upload")}
        </button>
        {published ? (
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={republish}
            disabled={busy || rep.disabled || textChecking || photoRed}
            data-testid="republish-article"
          >
            {republishing ? DESK_TRANSLATE_COPY.translating : t("newsdesk.republish")}
          </button>
        ) : null}
      </div>
      {photo ? (
        <div className={styles.photoPlace} role="group" aria-label={t("newsdesk.photo.position")} data-testid="photo-place">
          <span className={styles.hint}>{t("newsdesk.photo.position")}</span>
          {(["left", "right", "center"] as const).map((p) => (
            <button
              key={p}
              type="button"
              className={`${styles.btn} ${styles.small} ${placement === p ? styles.btnRoyal : ""}`}
              aria-pressed={placement === p}
              onClick={() => (placement === p ? undefined : place(p))}
              disabled={busy}
              data-testid={`photo-place-${p}`}
            >
              {t(`newsdesk.photo.position.${p}`)}
            </button>
          ))}
        </div>
      ) : null}
      {published && rep.showReason ? (
        <div className={styles.warnLine} role="alert" data-testid="republish-blocked">
          {/* NEWS-10 — 번역본에서 빨강이 나와 멈췄으면 그 한 줄(대표 승인 문구) · 그 밖은 기존 문구. */}
          {translationStopped(record) ? DESK_TRANSLATE_COPY.stopped : t("newsdesk.republish.blocked")}
        </div>
      ) : null}
      <label className={styles.photoCreditRow}>
        <span className={styles.hint}>{t("newsdesk.photo.creditLabel")}</span>
        <input
          className={styles.input}
          value={credit}
          maxLength={PHOTO_CREDIT_MAX}
          onChange={(e) => {
            setCredit(e.target.value);
            setCreditError(false);
          }}
          data-testid="press-photo-credit-input"
        />
        {photo ? (
          <button
            type="button"
            className={`${styles.btn} ${styles.small}`}
            onClick={(e) => {
              e.preventDefault();
              void saveCredit();
            }}
            disabled={busy || !creditChanged}
            data-testid="press-photo-credit-save"
          >
            {t("newsdesk.save")}
          </button>
        ) : null}
      </label>
      {photoRed ? (
        <div className={styles.warnLine} role="alert" data-testid="press-photo-credit-red">
          {t("newsdesk.warning", { term: t("newsdesk.photo.creditLabel") })}
        </div>
      ) : null}
      {creditError ? (
        <div className={styles.warnLine} role="alert" data-testid="press-photo-credit-error">
          {t("newsdesk.photo.creditRequired")}
        </div>
      ) : null}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        data-testid="press-photo-file"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {picker ? (
        <PressPhotoPicker
          data={picker}
          folderKey={folderKey}
          currentPhotoId={photo?.photoId ?? picker.currentPhotoId}
          busy={busy}
          onFolder={setFolderKey}
          onPick={pick}
          onClose={() => setPicker(null)}
        />
      ) : null}
    </div>
  );
}
