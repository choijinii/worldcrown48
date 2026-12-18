"use client";

/**
 * PressPhotoPicker — [사진 고르기] 창(PRESS-1 PR 3) + 폴더 선택 칸(대표 2026-12-10).
 *
 * 사진 목록 위에 "사진 폴더" 선택 칸을 둔다. 선택 칸에는 사진이 있는 모든 폴더(기사 분야 먼저 · 다른 분야도)가 있고,
 * 고른 폴더의 사진만 그린다. 처음 여는 폴더(기사 키워드 폴더)와 폴더 순서는 서버가 정한다 — 여기는 그리기만 한다.
 * 옛 서버 답(폴더 목록 없음)이면 선택 칸 없이 받은 사진을 모두 그린다.
 * NEWS-11 — 겹친 폴더는 "라이징스타2027 / 유사랑_이즈나" 처럼 보인다(photoFolderLabel). 본문 사진 넣기(PhotoForm)도 이 창을 쓴다.
 */
import { useT } from "@/lib/i18n/useT";
import { photoFolderKey, photoFolderLabel } from "@/lib/news/articlePhoto";
import type { PhotoPickerData } from "@/lib/news/newsClient";
import styles from "./newsdesk.module.css";

export function PressPhotoPicker({
  data,
  folderKey,
  currentPhotoId,
  busy,
  onFolder,
  onPick,
  onClose,
}: {
  data: PhotoPickerData;
  /** 지금 고른 폴더("kpop/chart") — 폴더 목록이 없으면 null. */
  folderKey: string | null;
  currentPhotoId: string | null;
  busy: boolean;
  onFolder: (key: string) => void;
  onPick: (photoId: string) => void;
  onClose: () => void;
}): JSX.Element {
  const { t } = useT();
  const folders = data.folders ?? [];
  const hasFolders = folders.length > 0 && folderKey !== null;
  const photos = hasFolders ? data.photos.filter((p) => p.category !== undefined && photoFolderKey({ category: p.category, keyword: p.keyword }) === folderKey) : data.photos;

  return (
    <div className={styles.photoPicker} role="dialog" aria-label={t("newsdesk.photo.choose")} data-testid="press-photo-picker">
      <div className={styles.photoPickerHead}>
        <span className={styles.panelLabel}>{t("newsdesk.photo.choose")}</span>
        <button type="button" className={`${styles.btn} ${styles.small}`} onClick={onClose} data-testid="press-photo-picker-close">
          {t("lab.names.close")}
        </button>
      </div>
      {hasFolders ? (
        <label className={styles.photoFolderRow}>
          <span className={styles.hint} data-testid="press-photo-folder-label">
            {t("newsdesk.photo.folder")}
          </span>
          <select className={styles.select} value={folderKey ?? ""} onChange={(e) => onFolder(e.target.value)} disabled={busy} data-testid="press-photo-folder">
            {folders.map((f) => (
              <option key={photoFolderKey(f)} value={photoFolderKey(f)}>
                {`${f.category} / ${photoFolderLabel(f.keyword)} (${f.count})`}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className={styles.photoGrid}>
        {photos.map((p) => (
          <button
            key={p.photoId}
            type="button"
            className={`${styles.photoCell} ${p.photoId === currentPhotoId ? styles.photoCellOn : ""}`}
            onClick={() => onPick(p.photoId)}
            disabled={busy}
            title={[p.author, p.licenseName].filter(Boolean).join(" · ")}
            data-testid={`press-photo-pick-${p.photoId}`}
          >
            <img src={p.thumbUrl} alt="" loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}
