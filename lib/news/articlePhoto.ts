/**
 * articlePhoto — 기사 사진의 공용 판단 (PRESS-1 PR 3 · 설계 5-1 · 5-2 · 5-4).
 *
 * 화면 · 서버(functions `_news/` 복사본) · 시험이 같은 파일을 읽는다 — import 는 "./articleDoc" 만(copy-news.mjs 가 그대로 복사).
 *
 *   폴더 사진   대표가 추린 사진 폴더(`news-default/{분야}/{키워드}/`)의 한 장 = Firestore `news_default_photos` 문서 하나.
 *               모두 "기본 그림"이다 → 지면에 안내 글 + "사진: {작가} · {라이선스}".
 *   직접 넣은 사진  대표가 올린 파일의 우리 Storage 복사본. 출처 한 줄이 꼭 있다 → 지면에 "사진: {출처}" 만.
 *
 * 채우기 순서 = 키워드 폴더 → 같은 분야 default 폴더 → 없으면 사진 없는 기사(대표 2026-12-08 — 로고 단계 없음).
 */
import { PRESS_PHOTO_KEYWORDS, isValidArticleCategory, normalizePhotoKeyword, pressKeywordsFor, type ArticlePhoto, type PhotoPlacement } from "./articleDoc";

/** `news_default_photos/{photoId}` 한 장. */
export interface DefaultPhotoDoc {
  photoId: string;
  category: string;
  keyword: string;
  file: string;
  /** 지면용(긴 변 1600 이하 사본). */
  url: string;
  /** 목록 · 홈 카드용(긴 변 600 이하 사본). */
  thumbUrl: string;
  originalPath: string;
  author: string;
  license: string;
  licenseVersion: string;
  licenseName: string;
  licenseUrl: string;
  sourcePageUrl: string;
  title: string;
  source: string;
  /**
   * NEWS-11 — 파일 이름("사진=…") · 폴더의 출처.txt 에서 온 출처 글(원장 D-166). 있으면 CC 칸(작가 · 라이선스)은 빈 글이다.
   * 이런 사진은 [사진 고르기]로 대표가 고를 때만 쓰고, 자동 첫 사진 후보가 되지 않는다.
   */
  credit?: string;
}

/** 직접 넣은 사진의 출처 한 줄 상한. */
export const PHOTO_CREDIT_MAX = 200;

const CC = "https://creativecommons.org";

/** csv 의 license 코드 + 판 번호 → 표기 이름 · 주소. 상업 이용이 허락된 넷(by · by-sa · cc0 · pdm) 밖은 null. */
export function licenseDisplay(license: string, version: string): { name: string; url: string; needsAuthor: boolean } | null {
  const v = String(version ?? "").trim();
  switch (String(license ?? "").trim().toLowerCase()) {
    case "by":
      return { name: `CC BY ${v}`.trim(), url: `${CC}/licenses/by/${v}/`, needsAuthor: true };
    case "by-sa":
      return { name: `CC BY-SA ${v}`.trim(), url: `${CC}/licenses/by-sa/${v}/`, needsAuthor: true };
    case "cc0":
      return { name: "CC0", url: `${CC}/publicdomain/zero/1.0/`, needsAuthor: false };
    case "pdm":
      return { name: "Public Domain", url: `${CC}/publicdomain/mark/1.0/`, needsAuthor: false };
    default:
      return null;
  }
}

/** 다시 올려도 같은 id — `{분야}_{키워드}_{확장자 뺀 파일 이름}`. */
export function defaultPhotoId(category: string, keyword: string, file: string): string {
  // NEWS-11 — 겹친 폴더("라이징스타2027/유사랑_이즈나")의 "/"는 "~"(Firestore 문서 id 에 "/"를 못 쓴다 · 21개 폴더 id 는 그대로).
  return `${category}_${keyword.normalize("NFC").replace(/\//g, "~")}_${file.normalize("NFC").replace(/\.[^.]+$/, "")}`;
}

const byId = (a: DefaultPhotoDoc, b: DefaultPhotoDoc) => (a.photoId < b.photoId ? -1 : a.photoId > b.photoId ? 1 : 0);

function folder(photos: readonly DefaultPhotoDoc[], category: string, keyword: string): DefaultPhotoDoc[] {
  return photos.filter((p) => p.category === category && p.keyword === keyword).sort(byId);
}

/** 키워드 폴더 → 비었으면 같은 분야 default 폴더. */
function folderOrDefault(photos: readonly DefaultPhotoDoc[], category: string, keyword: string): DefaultPhotoDoc[] {
  const own = folder(photos, category, keyword);
  return own.length > 0 ? own : folder(photos, category, "default");
}

/** 사진이 없는 기사에 채울 한 장. 후보가 둘 이상일 때만 바로 앞 기사의 그림(avoidUrl)을 뺀다. */
/** 자동 첫 사진 후보 — CC 사진(라이선스 이름이 있는 기록)만. 출처 글 사진은 대표가 고를 때만(NEWS-11). */
const autoPickable = (p: DefaultPhotoDoc) => !p.credit && p.licenseName.trim() !== "";

export function pickDefaultPhoto(a: {
  category: string;
  keyword: string;
  photos: readonly DefaultPhotoDoc[];
  avoidUrl?: string | null;
  rand?: () => number;
}): DefaultPhotoDoc | null {
  let pool = folderOrDefault(a.photos.filter(autoPickable), a.category, a.keyword);
  if (pool.length === 0) return null;
  if (pool.length > 1 && a.avoidUrl) {
    const rest = pool.filter((p) => p.url !== a.avoidUrl);
    if (rest.length > 0) pool = rest;
  }
  const r = (a.rand ?? Math.random)();
  return pool[Math.min(pool.length - 1, Math.max(0, Math.floor(r * pool.length)))];
}

/** [사진 고르기] 폴더 선택 칸의 폴더 하나(`news-default/{분야}/{키워드}/`)와 그 안의 사진 수. */
export interface PhotoFolder {
  category: string;
  keyword: string;
  count: number;
}

/** 폴더 하나를 가리키는 글자 — 선택 칸의 값("kpop/chart"). */
export function photoFolderKey(f: Pick<PhotoFolder, "category" | "keyword">): string {
  return `${f.category}/${f.keyword}`;
}

/**
 * NEWS-11 — [사진 고르기] 폴더 선택 칸에 보이는 폴더 이름. 폴더 안 폴더(`라이징스타2027/유사랑_이즈나`)는 ' / ' 로,
 * 맥 파인더가 '/' 대신 저장한 ':' 는 '/' 로 되돌린다. 21개 키워드 폴더 이름은 그대로.
 */
export function photoFolderLabel(keyword: string): string {
  return keyword
    .split("/")
    .map((part) => part.replace(/:/g, "/"))
    .join(" / ");
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * [사진 고르기] 폴더 목록 — 사진이 있는 폴더만. 기사 분야가 먼저, 다른 분야는 이름 순서.
 * 분야 안은 그 분야 키워드 목록 순서(목록에 없는 키워드는 뒤 · 이름 순서).
 */
export function photoFoldersForPicker(category: string, photos: readonly DefaultPhotoDoc[]): PhotoFolder[] {
  const counts = new Map<string, PhotoFolder>();
  for (const p of photos) {
    const key = photoFolderKey(p);
    const f = counts.get(key);
    if (f) f.count += 1;
    else counts.set(key, { category: p.category, keyword: p.keyword, count: 1 });
  }
  const rank = (f: PhotoFolder) => {
    const i = pressKeywordsFor(f.category).indexOf(f.keyword);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return Array.from(counts.values()).sort(
    (x, y) =>
      Number(x.category !== category) - Number(y.category !== category) || cmp(x.category, y.category) || rank(x) - rank(y) || cmp(x.keyword, y.keyword),
  );
}

/** 처음 여는 폴더 — 기사 키워드 폴더 → 비었으면 그 분야 default 폴더 → 그것도 없으면 목록의 첫 폴더(없으면 null). */
export function initialPhotoFolder(category: string, keyword: string, folders: readonly PhotoFolder[]): PhotoFolder | null {
  const find = (k: string) => folders.find((f) => f.category === category && f.keyword === k);
  return find(keyword) ?? find("default") ?? folders[0] ?? null;
}

/** [사진 고르기] 사진 순서 — 폴더 목록 순서 · 폴더 안은 id 순서(모든 분야). */
export function photosInFolderOrder(category: string, photos: readonly DefaultPhotoDoc[]): DefaultPhotoDoc[] {
  const order = new Map(photoFoldersForPicker(category, photos).map((f, i) => [photoFolderKey(f), i]));
  return [...photos].sort((x, y) => order.get(photoFolderKey(x))! - order.get(photoFolderKey(y))! || byId(x, y));
}

/** 분야를 모르는 기사의 사진 폴더 분야(대표 2026-12-10). */
export const FALLBACK_PHOTO_CATEGORY = "kpop";

/** 사진 칸이 쓰는 분야 · 키워드 폴더. press = 외신 기사인가(미리 고르기 · 발행 때 그물은 외신만). */
export interface PhotoScope {
  press: boolean;
  category: string;
  keyword: string;
}

/**
 * 사진 칸은 모든 기사에 있다(대표 2026-12-10 · NEWS-4 PR 4 ④를 먼저).
 *   외신 기사            기사의 분야 · 키워드 폴더(옛 그대로)
 *   그 밖(우리 대회 기사)  그 기사 대회의 분야(카테고리 id 소문자) 기본 폴더 — 분야를 모르거나 사진 폴더 목록에 없는 분야면 kpop/default
 */
export function photoScopeOf(
  article: { origin?: unknown; category?: unknown; photoKeyword?: unknown },
  tournamentCategory: unknown,
): PhotoScope {
  if (article.origin === "cron_press" && isValidArticleCategory(article.category)) {
    return { press: true, category: article.category, keyword: normalizePhotoKeyword(article.category, article.photoKeyword) };
  }
  const c = typeof tournamentCategory === "string" ? tournamentCategory.trim().toLowerCase() : "";
  const known = Object.prototype.hasOwnProperty.call(PRESS_PHOTO_KEYWORDS, c);
  return { press: false, category: known ? c : FALLBACK_PHOTO_CATEGORY, keyword: "default" };
}

/** 폴더 사진 → 기사 사진 칸(주소와 표기를 기사에 복사해 둔다 — 폴더가 바뀌어도 발행된 기사는 그대로). */
export function toArticlePhoto(d: DefaultPhotoDoc): ArticlePhoto {
  const credit = (d.credit ?? "").trim();
  // 대표 2026-12-21 — 출처 빈칸 사진(출처 글도 CC 라이선스도 없음)도 같은 모양 · credit 빈 글 · 대표가 뉴스데스크에서 적는다(빈칸이면 빨강).
  if (credit || !String(d.licenseName ?? "").trim()) {
    // NEWS-11 — 출처 글 사진: 대표가 모은 아티스트 사진이지 기본 그림이 아니다 → 안내 글 없이 "사진: {출처}"(원장 D-166).
    return {
      url: d.url,
      author: "",
      licenseName: "",
      licenseUrl: "",
      sourcePageUrl: "",
      isDefault: false,
      kind: "folder",
      thumbUrl: d.thumbUrl,
      photoId: d.photoId,
      keyword: d.keyword,
      credit,
    };
  }
  return {
    url: d.url,
    author: d.author,
    licenseName: d.licenseName,
    licenseUrl: d.licenseUrl,
    sourcePageUrl: d.sourcePageUrl,
    isDefault: true,
    kind: "folder",
    thumbUrl: d.thumbUrl,
    photoId: d.photoId,
    keyword: d.keyword,
  };
}

/** 직접 넣은 사진 → 기사 사진 칸. credit 은 validateCredit 을 지난 글자. */
export function uploadedArticlePhoto(a: { url: string; thumbUrl: string; credit: string; storagePath: string }): ArticlePhoto {
  return {
    url: a.url,
    author: "",
    licenseName: "",
    licenseUrl: "",
    sourcePageUrl: "",
    isDefault: false,
    kind: "upload",
    thumbUrl: a.thumbUrl,
    credit: a.credit,
    storagePath: a.storagePath,
  };
}

/**
 * 사진의 출처가 채워졌나 — 발행 전 빨강(첫 사진 · 본문 사진) · [다시 발행] 막기 · 사진 칸 줄이 모두 이것 하나로 본다(대표 2026-12-21).
 * 직접 넣은 사진 = 출처 글 · 폴더 사진 = 출처 글 또는 CC 라이선스 이름(작가 · 라이선스 표기가 남는다).
 */
export function photoCredited(p: Pick<ArticlePhoto, "kind" | "licenseName" | "credit"> | null | undefined): boolean {
  if (!p) return false;
  const has = (v: unknown) => typeof v === "string" && v.trim().length > 0;
  return p.kind === "upload" ? has(p.credit) : has(p.credit) || has(p.licenseName);
}

/** 출처 한 줄 — 다듬은 글자, 비었거나 너무 길면 null. */
export function validateCredit(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length >= 1 && t.length <= PHOTO_CREDIT_MAX ? t : null;
}

export function isUploadedPhoto(p: ArticlePhoto | null | undefined): boolean {
  return !!p && p.kind === "upload";
}

export type PhotoCaption = {
  /** "이해를 돕기 위한 이미지이며 …" 안내 글을 붙이는가(기본 그림). */
  note: boolean;
  credit:
    | null
    | { kind: "folder"; author: string; authorUrl: string; licenseName: string; licenseUrl: string }
    | { kind: "upload"; text: string };
};

/**
 * 지면 사진 아래 표기. 폴더 사진 = "사진: {작가 → 원본 페이지} · {라이선스 → 라이선스 주소}".
 * 작가가 비면(CC0 · 퍼블릭 도메인) "사진: {라이선스}" 이고 라이선스 글자가 원본 페이지로 간다.
 */
export function photoCaption(p: ArticlePhoto): PhotoCaption {
  if (p.kind === "upload") {
    return { note: false, credit: p.credit ? { kind: "upload", text: p.credit } : null };
  }
  // NEWS-11 — 출처 글이 있는 폴더 사진도 출처 한 줄만(안내 글 없음).
  if (p.credit && p.credit.trim()) return { note: false, credit: { kind: "upload", text: p.credit.trim() } };
  const author = p.author.trim();
  // 출처 빈칸 폴더 사진(대표 2026-12-21) — 안내 글도 출처 줄도 없다(발행 전 빨강이 막는다).
  if (!author && !p.licenseName.trim()) return { note: false, credit: null };
  return {
    note: p.isDefault,
    credit: {
      kind: "folder",
      author,
      authorUrl: author ? p.sourcePageUrl : "",
      licenseName: p.licenseName,
      licenseUrl: author ? p.licenseUrl : p.sourcePageUrl || p.licenseUrl,
    },
  };
}

// ── NEWS-9 — 기사 첫 사진의 자리(지시서 §1 · 대표 2026-12-15 11:18 자동 기본 = 오른쪽) ──

export type PhotoSize = { width: number; height: number };

const PLACEMENTS: readonly PhotoPlacement[] = ["left", "right", "center"];

/** 세 값만 받는다(그 밖 = null). */
export function parsePlacement(v: unknown): PhotoPlacement | null {
  return typeof v === "string" && (PLACEMENTS as readonly string[]).includes(v) ? (v as PhotoPlacement) : null;
}

const goodSize = (s: Partial<PhotoSize> | null | undefined): s is PhotoSize =>
  !!s && Number.isFinite(s.width) && Number.isFinite(s.height) && (s.width as number) > 0 && (s.height as number) > 0;

/** 높이가 폭보다 길면 세로 사진. 크기를 모르면 false. */
export function isPortrait(s: Partial<PhotoSize> | null | undefined): boolean {
  return goodSize(s) && s.height > s.width;
}

/**
 * 사진 자리 — 대표가 고른 값 → 저장된 폭 · 높이(세로 = 오른쪽 · 가로 · 정사각 = 가운데) → 브라우저가 잰 폭 · 높이 → 가운데.
 * 지면 · 편집기 · 시험이 모두 이 함수 하나로 정한다.
 */
export function photoPlacement(photo: ArticlePhoto | null | undefined, measured?: PhotoSize | null): PhotoPlacement {
  if (!photo) return "center";
  const chosen = parsePlacement(photo.placement);
  if (chosen) return chosen;
  const size = goodSize(photo) ? photo : goodSize(measured) ? measured : null;
  return size && isPortrait(size) ? "right" : "center";
}

/** 사진이 바뀔 때 — 대표가 고른 자리가 있으면 새 사진에 옮긴다. 고른 적이 없으면 새 사진 모양으로 다시 정한다. */
export function carryPlacement(old: ArticlePhoto | null | undefined, next: ArticlePhoto): ArticlePhoto {
  const chosen = parsePlacement(old?.placement);
  return chosen ? { ...next, placement: chosen } : next;
}
