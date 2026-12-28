/**
 * pressPhotoCore — 기사 사진의 서버 판단 (PRESS-1 PR 3 · 설계 5-3 · 5-3a). Firestore · Storage 는 주입식 deps.
 *
 * 사진 칸은 모든 기사에 있다(대표 2026-12-10 · NEWS-4 PR 4 ④를 먼저) — 외신이 아닌 기사(개막 · 차트 · 주간 차트 · 이슈 ·
 * 사설 · 기획)도 고르기 · 바꾸기 · 직접 넣기 · [다시 발행]을 받는다. 그 기사의 폴더 = 그 기사 대회의 분야 기본 폴더
 * (분야를 모르면 kpop/default · `photoScopeOf`). 미리 고르기(ensure) · 발행 때 그물은 그대로 외신만.
 *
 *   setPressPhotoCore    ensure(초안을 열 때 미리 고름) · next([사진 바꾸기]) · pick([사진 고르기]) · upload([사진 직접 넣기])
 *                        · place("사진 자리" — NEWS-9 · 사진 칸 안 placement · 같은 길: 초안 = 기사 · 발행 = 고친 판)
 *                        · credit("사진 출처" 칸 [저장] — 대표 2026-12-21 · 그 기사 사진 칸의 출처 글만 · 빈칸도 적는다(빨강이 막는다) · place 와 같은 길)
 *                        새 사진에는 폭 · 높이(NEWS-9)를 함께 적고, 대표가 고른 자리는 새 사진에 옮긴다.
 *   listPressPhotosCore  [사진 고르기] 목록 — 모든 분야의 폴더 · 처음 여는 폴더(기사 키워드 폴더)
 *   getRevisionCore      편집기가 열 때 — 지금 보일 사진(고친 판 우선)
 *   republishCore        [다시 발행] — 고친 판을 지면으로
 *   fillOnPublishCore    발행 때 그물 — 사진 없이 발행된 외신 기사에 채움
 *
 * 쓰는 곳: 발행된 기사 → 고친 판(`news_revisions/{slug}`) · 초안 · 보관 → 기사 문서. 지면은 [다시 발행] 전까지 옛 판 그대로.
 * 직접 넣은 사진 파일 지우기: 지면이 쓰는 파일은 [다시 발행]으로 밀려난 뒤에만, 지면이 쓰지 않는 파일(초안 · 고친 판에만 있던 것)은 바로.
 */
import { normalizePhotoKeyword, type ArticlePhoto, type LocalizedBlocks } from "../_news/articleDoc";
import {
  PHOTO_CREDIT_MAX,
  carryPlacement,
  parsePlacement,
  photoScopeOf,
  type PhotoScope,
  initialPhotoFolder,
  photoFoldersForPicker,
  photosInFolderOrder,
  pickDefaultPhoto,
  toArticlePhoto,
  uploadedArticlePhoto,
  validateCredit,
  type DefaultPhotoDoc,
  type PhotoFolder,
} from "../_news/articlePhoto";
import type { RepublishPlan } from "../_news/articleRevision";

export type PressPhotoErrorCode = "not-found" | "bad-request" | "photo-credit-required" | "bad-upload" | "not-published";

export class PressPhotoError extends Error {
  constructor(readonly code: PressPhotoErrorCode) {
    super(code);
    this.name = "PressPhotoError";
  }
}

export interface PressPhotoDeps {
  getArticle(slug: string): Promise<Record<string, unknown> | null>;
  getRevision(slug: string): Promise<Record<string, unknown> | null>;
  /** 대회 문서의 분야 칸(카테고리 id · 예 "KPOP"). 대회가 없거나 칸이 없으면 null — 외신이 아닌 기사의 사진 폴더를 정한다. */
  tournamentCategory(tournamentId: string): Promise<string | null>;
  /** 그 분야의 폴더 사진 전부(`news_default_photos`). */
  listPhotos(category: string): Promise<DefaultPhotoDoc[]>;
  /** 모든 분야의 폴더 사진 — [사진 고르기] 폴더 선택 칸(다른 분야 폴더도 고른다). */
  listAllPhotos(): Promise<DefaultPhotoDoc[]>;
  /** 같은 분야에서 가장 최근에 발행된 외신 기사의 사진 주소(자기 자신 제외). */
  lastPublishedPhotoUrl(category: string, exceptSlug: string): Promise<string | null>;
  setArticlePhoto(slug: string, photo: ArticlePhoto | null): Promise<void>;
  setRevisionPhoto(slug: string, photo: ArticlePhoto | null): Promise<void>;
  /** 임시 파일 → `news-photos/articles/{slug}/` 사본 둘 · 임시 파일 삭제. 그림이 아니거나 너무 크면 PressPhotoError("bad-upload"). */
  importUpload(uid: string, slug: string, uploadPath: string): Promise<{ url: string; thumbUrl: string; storagePath: string; width?: number; height?: number }>;
  /** NEWS-9 — 지면용 사진의 폭 · 높이(못 읽으면 null). 없으면 크기 없이 적는다(지면이 잰다). */
  imageSize?(url: string): Promise<{ width: number; height: number } | null>;
  deleteUploadFiles(storagePath: string): Promise<void>;
  deleteRevision(slug: string): Promise<void>;
  /** 직접 넣은 사진 파일 둘을 다른 기사 자리(`news-photos/articles/{toSlug}/`)로 복사한다. */
  copyUploadFiles(storagePath: string, toSlug: string): Promise<{ url: string; thumbUrl: string; storagePath: string }>;
  /** 그 기사 자리(`news-photos/articles/{slug}/`)의 파일 전부를 지운다. */
  deleteArticleFiles(slug: string): Promise<void>;
  /** 한 번의 트랜잭션으로 republishPlan 을 다시 계산해 적용한다. */
  applyRepublish(slug: string): Promise<{ plan: RepublishPlan; revisedAtMs?: number }>;
  rand?: () => number;
}

export type PhotoAction = "ensure" | "pick" | "upload" | "place" | "credit";

export interface PhotoView {
  photo: ArticlePhoto | null;
  /** 아직 지면에 나가지 않은 고친 판이 있는가. */
  pending: boolean;
}

export const uploadTempPrefix = (uid: string): string => `news-photos/uploads/${uid}/`;

function parseSlug(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s || s.includes("/")) throw new PressPhotoError("bad-request");
  return s;
}

const own = (o: object | null, k: string): boolean => !!o && Object.prototype.hasOwnProperty.call(o, k);

interface Ctx {
  slug: string;
  article: Record<string, unknown>;
  /** 외신 기사인가 — 초안을 열 때 미리 고르는 것은 외신만. */
  press: boolean;
  category: string;
  keyword: string;
  published: boolean;
  /** 지금 보일 사진 — 발행된 기사는 고친 판에 photo 칸이 있으면 그것. */
  current: ArticlePhoto | null;
  /** current 가 고친 판에서 온 것인가(= 지면은 그 파일을 쓰지 않는다). */
  fromRevision: boolean;
  pending: boolean;
  /** 발행 전 상태인데 남아 있는 옛 고친 판(발행 → 내리기 뒤) — 사진을 바꿀 때 지운다. */
  staleRevision: Record<string, unknown> | null;
}

function isPress(a: Record<string, unknown>): boolean {
  return photoScopeOf(a, null).press;
}

/** 사진 칸의 분야 · 폴더 — 외신은 기사 칸 그대로(대회를 묻지 않는다) · 그 밖은 그 기사 대회의 분야 기본 폴더. */
async function scopeOf(article: Record<string, unknown>, deps: PressPhotoDeps): Promise<PhotoScope> {
  if (isPress(article)) return photoScopeOf(article, null);
  const tid = typeof article.tournamentId === "string" ? article.tournamentId.trim() : "";
  return photoScopeOf(article, tid && !tid.includes("/") ? await deps.tournamentCategory(tid) : null);
}

async function load(slugIn: unknown, deps: PressPhotoDeps): Promise<Ctx> {
  const slug = parseSlug(slugIn);
  const article = await deps.getArticle(slug);
  if (!article) throw new PressPhotoError("not-found");
  const { press, category, keyword } = await scopeOf(article, deps);
  const published = article.status === "published";
  const stored = await deps.getRevision(slug);
  const revision = published ? stored : null;
  const fromRevision = own(revision, "photo");
  const current = ((fromRevision ? revision!.photo : article.photo) as ArticlePhoto | null | undefined) ?? null;
  return {
    slug,
    article,
    press,
    category,
    keyword,
    published,
    current,
    fromRevision,
    pending: fromRevision,
    staleRevision: published ? null : stored,
  };
}

function view(_c: Ctx, photo: ArticlePhoto | null, _photos: readonly DefaultPhotoDoc[], pending: boolean): PhotoView {
  return { photo, pending };
}

/** NEWS-9 — 폴더 사진의 폭 · 높이를 붙인다(못 읽으면 그대로). */
async function withSize(photo: ArticlePhoto, deps: PressPhotoDeps): Promise<ArticlePhoto> {
  if (!deps.imageSize) return photo;
  try {
    const s = await deps.imageSize(photo.url);
    return s && s.width > 0 && s.height > 0 ? { ...photo, width: s.width, height: s.height } : photo;
  } catch {
    return photo;
  }
}

/** 사진을 바꿔 적는다 — 발행된 기사는 고친 판에, 그 밖은 기사 문서에. 밀려난 파일은 지면이 쓰지 않을 때만 바로 지운다. */
async function write(c: Ctx, photo: ArticlePhoto, deps: PressPhotoDeps): Promise<void> {
  if (c.published) await deps.setRevisionPhoto(c.slug, photo);
  else await deps.setArticlePhoto(c.slug, photo);
  const old = c.current;
  const unused = !c.published || c.fromRevision;
  if (old && old.kind === "upload" && old.storagePath && old.storagePath !== photo.storagePath && unused) {
    await deps.deleteUploadFiles(old.storagePath);
  }
  // 발행 → 내리기 뒤에 남은 옛 고친 판은 여기서 끝낸다 — 두면 다시 발행했을 때 지금 고른 사진을 덮는다.
  if (c.staleRevision) {
    await deps.deleteRevision(c.slug);
    const stale = c.staleRevision.photo as ArticlePhoto | null | undefined;
    if (stale && stale.kind === "upload" && stale.storagePath && stale.storagePath !== photo.storagePath && stale.storagePath !== old?.storagePath) {
      await deps.deleteUploadFiles(stale.storagePath);
    }
  }
}

/**
 * [다시 쓰기] — 옛 초안의 사진을 새 초안에 넘긴다(없으면 아무것도 안 함).
 * 직접 넣은 사진은 파일을 새 기사 자리로 복사해 넘긴다 — 두 기사가 한 파일을 같이 쓰면 한쪽에서 바꿀 때 다른 쪽 그림이 깨진다.
 */
export async function carryPhotoCore(fromSlug: string, toSlug: string, deps: PressPhotoDeps): Promise<void> {
  const photo = ((await deps.getArticle(fromSlug))?.photo ?? null) as ArticlePhoto | null;
  if (!photo) return;
  if (photo.kind === "upload" && photo.storagePath) {
    const copy = await deps.copyUploadFiles(photo.storagePath, toSlug);
    await deps.setArticlePhoto(toSlug, { ...photo, ...copy });
    return;
  }
  await deps.setArticlePhoto(toSlug, photo);
}

/** 다시 쓰기 두 길(newsRewriteCore · pressDeskCore)이 함께 쓴다. */
/** NEWS-11 — 세 판의 직접 넣은 본문 사진을 새 초안 자리로(같은 파일은 한 번만 복사) · 폴더 사진은 그대로. */
export async function carryBodyUploads(
  body: LocalizedBlocks,
  toSlug: string,
  copy: ((storagePath: string, toSlug: string) => Promise<{ url: string; thumbUrl: string; storagePath: string }>) | undefined,
): Promise<LocalizedBlocks> {
  if (!copy) return body;
  const done = new Map<string, { url: string; thumbUrl: string; storagePath: string }>();
  const out = {} as LocalizedBlocks;
  for (const l of ["ko", "en", "es"] as const) {
    const next = [];
    for (const b of body[l] ?? []) {
      if (b.type === "photo" && b.photo?.kind === "upload" && b.photo.storagePath) {
        const from = b.photo.storagePath;
        if (!done.has(from)) done.set(from, await copy(from, toSlug));
        next.push({ ...b, photo: { ...b.photo, ...done.get(from)! } });
      } else next.push(b);
    }
    out[l] = next;
  }
  return out;
}

/** 기사가 지워지면 — 고친 판과 그 기사 자리의 직접 넣은 사진 파일도 지운다(주소가 계속 열려 있지 않게). */
export async function cleanupDeletedArticleCore(slug: string, deps: PressPhotoDeps): Promise<void> {
  await deps.deleteRevision(slug);
  await deps.deleteArticleFiles(slug);
}

export async function setPressPhotoCore(
  uid: string,
  req: { slug: unknown; action: unknown; photoId?: unknown; uploadPath?: unknown; credit?: unknown; placement?: unknown },
  deps: PressPhotoDeps,
): Promise<PhotoView> {
  const slug = parseSlug(req.slug);
  const action = req.action;
  // NEWS-11 — [사진 바꾸기](next)는 없어졌다(원장 D-165) · [사진 고르기](pick) 하나.
  if (action !== "ensure" && action !== "pick" && action !== "upload" && action !== "place" && action !== "credit") throw new PressPhotoError("bad-request");
  const c = await load(slug, deps);

  if (action === "credit") {
    // 대표 2026-12-21 — 지금 사진(발행된 기사는 고친 판 우선)의 출처 글만 바꿔 적는다. 빈칸도 적는다(발행 전 빨강이 막는다).
    if (!c.current || typeof req.credit !== "string") throw new PressPhotoError("bad-request");
    const credit = req.credit.trim();
    if (credit.length > PHOTO_CREDIT_MAX) throw new PressPhotoError("bad-request");
    const photo: ArticlePhoto = { ...c.current, credit };
    if (c.published) await deps.setRevisionPhoto(c.slug, photo);
    else await deps.setArticlePhoto(c.slug, photo);
    return view(c, photo, [], c.published);
  }

  if (action === "place") {
    // NEWS-9 "사진 자리" — 지금 사진(발행된 기사는 고친 판 우선)에 고른 자리만 바꿔 적는다. 사진이 없으면 고를 것이 없다.
    const placement = parsePlacement(req.placement);
    if (!placement || !c.current) throw new PressPhotoError("bad-request");
    const photo: ArticlePhoto = { ...c.current, placement };
    if (c.published) await deps.setRevisionPhoto(c.slug, photo);
    else await deps.setArticlePhoto(c.slug, photo);
    return view(c, photo, await deps.listPhotos(c.category), c.published);
  }

  if (action === "upload") {
    const photo = carryPlacement(c.current, await importUploaded(uid, slug, req, deps));
    await write(c, photo, deps);
    return view(c, photo, await deps.listPhotos(c.category), c.published);
  }

  const photos = await deps.listPhotos(c.category);

  if (action === "ensure") {
    // 미리 고르는 것은 외신 초안만 — 우리 대회 기사는 대표가 고를 때까지 사진 없는 기사 그대로(대표 2026-12-10).
    if (c.current || c.article.status !== "draft" || !c.press) return view(c, c.current, photos, c.pending);
    const avoidUrl = await deps.lastPublishedPhotoUrl(c.category, slug);
    const picked = pickDefaultPhoto({ category: c.category, keyword: c.keyword, photos, avoidUrl, rand: deps.rand });
    if (!picked) return view(c, null, photos, false);
    const photo = await withSize(toArticlePhoto(picked), deps);
    await deps.setArticlePhoto(slug, photo);
    return view(c, photo, photos, false);
  }

  // pick — 폴더 선택 칸 · 다른 분야 폴더의 사진도 고를 수 있다(대표 2026-12-10).
  const picked = await findPhoto(req.photoId, deps);
  const photo = carryPlacement(c.current, await withSize(toArticlePhoto(picked), deps));
  await write(c, photo, deps);
  return view(c, photo, photos, c.published);
}

async function findPhoto(photoId: unknown, deps: PressPhotoDeps): Promise<DefaultPhotoDoc> {
  const picked = (await deps.listAllPhotos()).find((p) => p.photoId === photoId) ?? null;
  if (!picked) throw new PressPhotoError("bad-request");
  return picked;
}

/** [사진 직접 넣기]의 출처 · 임시 자리 검사 → 그 기사 자리 사본의 기사 칸(첫 사진 · 본문 사진 같은 규칙). */
async function importUploaded(uid: string, slug: string, req: { uploadPath?: unknown; credit?: unknown }, deps: PressPhotoDeps): Promise<ArticlePhoto> {
  // 출처 검사가 먼저다 — 출처 없는 사진은 파일을 읽지도 않는다(대표 2026-12-07).
  const credit = validateCredit(req.credit);
  if (!credit) throw new PressPhotoError("photo-credit-required");
  const path = typeof req.uploadPath === "string" ? req.uploadPath : "";
  const prefix = uploadTempPrefix(uid);
  if (!path.startsWith(prefix) || path.length === prefix.length || path.includes("..") || path.slice(prefix.length).includes("/")) {
    throw new PressPhotoError("bad-upload");
  }
  const saved = await deps.importUpload(uid, slug, path);
  const base = uploadedArticlePhoto({ url: saved.url, thumbUrl: saved.thumbUrl, storagePath: saved.storagePath, credit });
  return saved.width && saved.height ? { ...base, width: saved.width, height: saved.height } : base;
}

/**
 * NEWS-11 본문 사진(원장 D-167) — 편집기 ＋ → 사진이 넣을 사진 칸 값만 만든다. 기사 · 고친 판 문서는 쓰지 않는다
 * (편집기가 블록으로 넣고 보통 [저장] · 고친 판 길을 탄다 · 발행 전 검사가 주소 · 출처를 지킨다).
 */
export async function makeBodyPhotoCore(
  uid: string,
  req: { slug: unknown; action: unknown; photoId?: unknown; uploadPath?: unknown; credit?: unknown },
  deps: PressPhotoDeps,
): Promise<{ photo: ArticlePhoto }> {
  const slug = parseSlug(req.slug);
  if (req.action !== "pick" && req.action !== "upload") throw new PressPhotoError("bad-request");
  if (!(await deps.getArticle(slug))) throw new PressPhotoError("not-found");
  if (req.action === "upload") return { photo: await importUploaded(uid, slug, req, deps) };
  return { photo: await withSize(toArticlePhoto(await findPhoto(req.photoId, deps)), deps) };
}

export interface PhotoPickerList {
  /** 모든 폴더의 사진(폴더 목록 순서 · 폴더 안은 id 순서) — 화면이 고른 폴더만 그린다. */
  photos: { photoId: string; category: string; keyword: string; thumbUrl: string; author: string; licenseName: string }[];
  /** 사진이 있는 폴더 — 기사 분야 먼저 · 다른 분야도. */
  folders: PhotoFolder[];
  /** 처음 여는 폴더 — 기사 키워드 폴더(비었으면 그 분야 default · 사진이 하나도 없으면 null). */
  initialFolder: { category: string; keyword: string } | null;
  currentPhotoId: string | null;
}

export async function listPressPhotosCore(slug: unknown, deps: PressPhotoDeps): Promise<PhotoPickerList> {
  const c = await load(slug, deps);
  const all = await deps.listAllPhotos();
  const folders = photoFoldersForPicker(c.category, all);
  const first = initialPhotoFolder(c.category, c.keyword, folders);
  return {
    photos: photosInFolderOrder(c.category, all).map((p) => ({
      photoId: p.photoId,
      category: p.category,
      keyword: p.keyword,
      thumbUrl: p.thumbUrl,
      author: p.author,
      licenseName: p.licenseName,
    })),
    folders,
    initialFolder: first ? { category: first.category, keyword: first.keyword } : null,
    currentPhotoId: c.current?.photoId ?? null,
  };
}

export async function getRevisionCore(slug: unknown, deps: PressPhotoDeps): Promise<PhotoView> {
  const c = await load(slug, deps);
  return view(c, c.current, await deps.listPhotos(c.category), c.pending);
}

/**
 * NEWS-10(원장 D-168) — prepare = [다시 발행] 앞 단계(글 고친 판이면 한국어 비교 · 번역 → 세 판 빨강 검사를 고친 판에 ·
 * newsPublishCore.prepareRepublishCore). 번역이 실패하거나 그 사이 고친 판이 바뀌면 옮기지 않는다.
 */
export async function republishCore(
  slugIn: unknown,
  deps: PressPhotoDeps,
  prepare?: (slug: string) => Promise<"ready" | "nothing" | "translate-failed" | "changed">,
): Promise<{ outcome: "republished" | "nothing" | "blocked" | "translate-failed" | "changed"; revisedAtMs?: number }> {
  const slug = parseSlug(slugIn);
  if (prepare) {
    const p = await prepare(slug);
    if (p === "translate-failed" || p === "changed") return { outcome: p };
  }
  const { plan, revisedAtMs } = await deps.applyRepublish(slug);
  if (plan.outcome === "not-published") throw new PressPhotoError("not-published");
  if (plan.outcome !== "republish") return { outcome: plan.outcome };
  // 지면이 새 판으로 바뀐 뒤에만 옛 파일을 지운다.
  if (plan.replacedPhoto?.storagePath) await deps.deleteUploadFiles(plan.replacedPhoto.storagePath);
  return { outcome: "republished", revisedAtMs };
}

/** 발행 때 그물 — 상태가 published 로 바뀌는 순간 · 외신 · 사진 없음일 때만 기사 문서에 바로 채운다(처음 발행이라 고친 판이 아니다). */
export async function fillOnPublishCore(
  slug: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  deps: PressPhotoDeps,
): Promise<boolean> {
  if (!after || after.status !== "published" || before?.status === "published") return false;
  if (!isPress(after) || after.photo) return false;
  const category = after.category as string;
  const picked = pickDefaultPhoto({
    category,
    keyword: normalizePhotoKeyword(category, after.photoKeyword),
    photos: await deps.listPhotos(category),
    avoidUrl: await deps.lastPublishedPhotoUrl(category, slug),
    rand: deps.rand,
  });
  if (!picked) return false;
  await deps.setArticlePhoto(slug, await withSize(toArticlePhoto(picked), deps));
  return true;
}
