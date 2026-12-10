/**
 * PressPhotoBox — 외신 기사의 작은 사진 칸 (PRESS-1 PR 3 · 설계 5-4 · 대표 2026-12-07 · 12-09).
 *
 *   [썸네일]  사진: {작가} · {라이선스}
 *             [사진 고르기] [사진 바꾸기] [사진 직접 넣기] ([다시 발행] — 발행된 기사)
 *             사진 출처 (작가 · 사이트) [________]
 *
 * 이 부품은 **부르기만** 한다 — 고르고 · 바꾸고 · 직접 넣고 · 채우는 판단과 저장은 모두 서버 콜러블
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
import { photoCaption, validateCredit } from "@/lib/news/articlePhoto";
import { errorToastText, republishState } from "@/lib/news/deskState";
import {
  getArticleRevision,
  listPressPhotos,
  republishArticle,
  setPressPhoto,
  uploadPressPhotoTemp,
  type PhotoView,
  type ArticleRecord,
  type PickerPhoto,
} from "@/lib/news/newsClient";
import type { ArticleStatus } from "@/lib/news/articleDoc";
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
}: {
  slug: string;
  status: ArticleStatus;
  /** 기사의 빨강 · 노랑 — 남아 있으면 [다시 발행]을 끄고 이유 줄을 보인다(서버도 같은 조건으로 막는다). */
  record: Pick<ArticleRecord, "checkWarnings" | "clearedWarnings" | "proofItems">;
}): JSX.Element {
  const { t } = useT();
  const [view, setView] = useState<PhotoView | null>(null);
  const [busy, setBusy] = useState(false);
  const [credit, setCredit] = useState("");
  const [creditError, setCreditError] = useState(false);
  const [picker, setPicker] = useState<{ photos: PickerPhoto[]; currentPhotoId: string | null } | null>(null);
  /** 방금 누른 [다시 발행]을 서버가 blocked 로 거절했는가 — 이유 줄을 보인다. */
  const [serverBlocked, setServerBlocked] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const published = status === "published";
  const rep = republishState({ record, pending: !!view?.pending, serverBlocked });

  // 초안을 열면 서버가 미리 고른다(ensure). 그 밖에는 지금 보일 사진(고친 판 우선)만 읽는다.
  useEffect(() => {
    let alive = true;
    setView(null);
    setPicker(null);
    setCredit("");
    setCreditError(false);
    setServerBlocked(false);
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

  const change = () => run(async () => setView(await setPressPhoto(slug, "next")));
  const openPicker = () => run(async () => setPicker(await listPressPhotos(slug)));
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
      setCredit("");
    });
  };

  const republish = () =>
    run(async () => {
      const r = await republishArticle(slug);
      // 빨강 · 노랑이 남아(또는 검사가 아직이라) 서버가 막음 — 단추 아래 이유 줄로 보인다(PROOF-FIX-1).
      setServerBlocked(r.outcome === "blocked");
      setView(await getArticleRevision(slug));
    });

  const photo = view?.photo ?? null;
  return (
    <div className={styles.panel} data-testid="press-photo-box" data-pending={view?.pending ? "1" : "0"}>
      <div className={styles.photoRow}>
        {photo ? (
          <img className={styles.photoThumb} src={photo.thumbUrl ?? photo.url} alt="" data-testid="press-photo-thumb" data-photo-id={photo.photoId ?? photo.kind ?? ""} />
        ) : (
          <div className={styles.photoThumb} aria-hidden="true" />
        )}
        <div className={styles.photoSide}>
          {photo ? (
            <div className={styles.hint} data-testid="press-photo-credit">
              {creditText(view, t("news.article.photoLabel"))}
            </div>
          ) : null}
          <div className={styles.actions}>
            <button type="button" className={`${styles.btn} ${styles.small}`} onClick={openPicker} disabled={busy || !view} data-testid="press-photo-choose">
              {t("newsdesk.photo.choose")}
            </button>
            <button type="button" className={`${styles.btn} ${styles.small}`} onClick={change} disabled={busy || !view?.canChange} data-testid="press-photo-change">
              {t("newsdesk.photo.change")}
            </button>
            <button type="button" className={`${styles.btn} ${styles.small}`} onClick={startUpload} disabled={busy || !view} data-testid="press-photo-upload">
              {t("newsdesk.photo.upload")}
            </button>
            {published ? (
              <button
                type="button"
                className={`${styles.btn} ${styles.small} ${styles.btnPrimary}`}
                onClick={republish}
                disabled={busy || rep.disabled}
                data-testid="republish-article"
              >
                {t("newsdesk.republish")}
              </button>
            ) : null}
          </div>
          {published && rep.showReason ? (
            <div className={styles.warnLine} role="alert" data-testid="republish-blocked">
              {t("newsdesk.republish.blocked")}
            </div>
          ) : null}
          <label className={styles.photoCreditRow}>
            <span className={styles.hint}>{t("newsdesk.photo.creditLabel")}</span>
            <input
              className={styles.input}
              value={credit}
              maxLength={200}
              onChange={(e) => {
                setCredit(e.target.value);
                setCreditError(false);
              }}
              data-testid="press-photo-credit-input"
            />
          </label>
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
        </div>
      </div>

      {picker ? (
        <div className={styles.photoPicker} role="dialog" aria-label={t("newsdesk.photo.choose")} data-testid="press-photo-picker">
          <div className={styles.photoPickerHead}>
            <span className={styles.panelLabel}>{t("newsdesk.photo.choose")}</span>
            <button type="button" className={`${styles.btn} ${styles.small}`} onClick={() => setPicker(null)} data-testid="press-photo-picker-close">
              {t("lab.names.close")}
            </button>
          </div>
          <div className={styles.photoGrid}>
            {picker.photos.map((p) => (
              <button
                key={p.photoId}
                type="button"
                className={`${styles.photoCell} ${p.photoId === (photo?.photoId ?? picker.currentPhotoId) ? styles.photoCellOn : ""}`}
                onClick={() => pick(p.photoId)}
                disabled={busy}
                title={[p.author, p.licenseName].filter(Boolean).join(" · ")}
                data-testid={`press-photo-pick-${p.photoId}`}
              >
                <img src={p.thumbUrl} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
