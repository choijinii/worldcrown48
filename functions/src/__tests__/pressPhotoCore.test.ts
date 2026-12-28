/**
 * PRESS-1 PR 3 — 기사 사진 서버 판단(core/pressPhotoCore.ts · 설계 5-3 · 5-3a). Firestore · Storage 는 가짜 deps.
 *
 * 기억 안의 가짜 창고: articles(news) · revisions(news_revisions) · files(직접 넣은 사진 파일).
 */
import { describe, expect, it } from "vitest";
import {
  PressPhotoError,
  carryPhotoCore,
  cleanupDeletedArticleCore,
  fillOnPublishCore,
  getRevisionCore,
  listPressPhotosCore,
  makeBodyPhotoCore,
  republishCore,
  setPressPhotoCore,
  uploadTempPrefix,
  type PressPhotoDeps,
} from "../core/pressPhotoCore";
import { defaultPhotoId, toArticlePhoto, uploadedArticlePhoto, type DefaultPhotoDoc } from "../_news/articlePhoto";
import { republishPlan } from "../_news/articleRevision";
import type { ArticlePhoto } from "../_news/articleDoc";

const UID = "admin1";

function doc(category: string, keyword: string, n: string): DefaultPhotoDoc {
  const file = `f_${n}.jpg`;
  return {
    photoId: defaultPhotoId(category, keyword, file),
    category,
    keyword,
    file,
    url: `https://img.test/${category}/${keyword}/${n}.jpg`,
    thumbUrl: `https://img.test/${category}/${keyword}/${n}_t.jpg`,
    originalPath: `news-default/${category}/${keyword}/${file}`,
    author: "Peter",
    license: "by",
    licenseVersion: "2.0",
    licenseName: "CC BY 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    sourcePageUrl: `https://flickr.com/${n}`,
    title: "t",
    source: "flickr",
  };
}

const PHOTOS = [doc("kpop", "concert", "a"), doc("kpop", "concert", "b"), doc("kpop", "default", "d"), doc("creator", "default", "c")];
const A = toArticlePhoto(PHOTOS[0]);
const B = toArticlePhoto(PHOTOS[1]);

const article = (over: Record<string, unknown> = {}) => ({
  slug: "s1",
  status: "draft",
  origin: "cron_press",
  category: "kpop",
  photoKeyword: "concert",
  checkBlocked: false,
  proofBlocked: false,
  ...over,
});

function world(
  opts: {
    article?: Record<string, unknown> | null;
    revision?: Record<string, unknown> | null;
    photos?: DefaultPhotoDoc[];
    lastUrl?: string | null;
    /** 대회 id → 대회 문서의 분야 칸(카테고리 id · 대문자). */
    tournaments?: Record<string, string>;
  } = {},
) {
  const articles: Record<string, Record<string, unknown> | null> = { s1: opts.article === undefined ? article() : opts.article };
  const revisions: Record<string, Record<string, unknown> | null> = { s1: opts.revision ?? null };
  const deleted: string[] = [];
  const imported: string[] = [];
  const copied: string[] = [];
  const folders: string[] = [];
  const asked: string[] = [];
  let n = 0;
  const deps: PressPhotoDeps = {
    getArticle: async (slug) => articles[slug] ?? null,
    getRevision: async (slug) => revisions[slug] ?? null,
    tournamentCategory: async (id) => {
      asked.push(id);
      return opts.tournaments?.[id] ?? null;
    },
    listPhotos: async (category) => (opts.photos ?? PHOTOS).filter((p) => p.category === category),
    listAllPhotos: async () => opts.photos ?? PHOTOS,
    lastPublishedPhotoUrl: async () => opts.lastUrl ?? null,
    setArticlePhoto: async (slug, photo) => {
      const a = { ...(articles[slug] as Record<string, unknown>) };
      if (photo) a.photo = photo;
      else delete a.photo;
      articles[slug] = a;
    },
    setRevisionPhoto: async (slug, photo) => {
      revisions[slug] = { ...(revisions[slug] ?? { slug }), photo };
    },
    importUpload: async (_uid, slug, uploadPath) => {
      imported.push(uploadPath);
      n += 1;
      return { url: `https://img.test/up/${n}.jpg`, thumbUrl: `https://img.test/up/${n}_600.jpg`, storagePath: `news-photos/articles/${slug}/${n}.jpg` };
    },
    deleteUploadFiles: async (storagePath) => {
      deleted.push(storagePath);
    },
    applyRepublish: async (slug) => {
      const plan = republishPlan(articles[slug] ?? null, revisions[slug] ?? null);
      if (plan.outcome !== "republish") return { plan };
      const a = { ...(articles[slug] as Record<string, unknown>), revisedAt: 777 };
      for (const [k, v] of Object.entries(plan.patch)) {
        if (v === null) delete a[k];
        else a[k] = v;
      }
      articles[slug] = a;
      revisions[slug] = null;
      return { plan, revisedAtMs: 777 };
    },
    deleteRevision: async (slug) => {
      revisions[slug] = null;
    },
    copyUploadFiles: async (storagePath, toSlug) => {
      copied.push(`${storagePath}→${toSlug}`);
      return { url: `https://img.test/copy/${toSlug}.jpg`, thumbUrl: `https://img.test/copy/${toSlug}_600.jpg`, storagePath: `news-photos/articles/${toSlug}/copy.jpg` };
    },
    deleteArticleFiles: async (slug) => {
      folders.push(slug);
    },
    rand: () => 0,
  };
  return { deps, articles, revisions, deleted, imported, copied, folders, asked };
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof PressPhotoError) return e.code;
    throw e;
  }
  return "(no error)";
}

const up = (n: string): ArticlePhoto =>
  uploadedArticlePhoto({ url: `https://img.test/${n}.jpg`, thumbUrl: `https://img.test/${n}_600.jpg`, credit: "연합뉴스", storagePath: `news-photos/articles/s1/${n}.jpg` });

describe("받는 기사", () => {
  it("없는 기사 → not-found · slug 모양이 틀리면 bad-request", async () => {
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "ensure" }, world({ article: null }).deps))).toBe("not-found");
    expect(await code(setPressPhotoCore(UID, { slug: "a/b", action: "ensure" }, world().deps))).toBe("bad-request");
    expect(await code(setPressPhotoCore(UID, { slug: "", action: "ensure" }, world().deps))).toBe("bad-request");
  });
  it("외신 기사가 아니어도 받는다(대표 2026-12-10)", async () => {
    const w = world({ article: article({ origin: "cron_weekly", category: undefined, photoKeyword: undefined }) });
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[0].photoId }, w.deps))).toBe("(no error)");
  });
  it("NEWS-11 — [사진 바꾸기](next)는 없어졌다 → bad-request · 저장 0", async () => {
    const w = world({ article: article({ photo: A }) });
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "next" }, w.deps))).toBe("bad-request");
    expect(w.articles.s1?.photo).toEqual(A);
  });
  it("모르는 action → bad-request", async () => {
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "remove" }, world().deps))).toBe("bad-request");
  });
});

describe("ensure — 초안을 열 때 미리 고른다", () => {
  it("사진이 없으면 키워드 폴더에서 골라 기사에 적는다", async () => {
    const w = world();
    const r = await setPressPhotoCore(UID, { slug: "s1", action: "ensure" }, w.deps);
    expect(r).toEqual({ photo: A, pending: false });
    expect(w.articles.s1?.photo).toEqual(A);
  });
  it("같은 분야에서 바로 앞에 발행된 기사의 그림은 피한다", async () => {
    const w = world({ lastUrl: A.url });
    expect((await setPressPhotoCore(UID, { slug: "s1", action: "ensure" }, w.deps)).photo).toEqual(B);
  });
  it("사진이 이미 있으면 그대로 둔다", async () => {
    const w = world({ article: article({ photo: B }) });
    expect((await setPressPhotoCore(UID, { slug: "s1", action: "ensure" }, w.deps)).photo).toEqual(B);
    expect(w.articles.s1?.photo).toEqual(B);
  });
  it("발행된 기사는 저절로 채우지 않는다", async () => {
    const w = world({ article: article({ status: "published" }) });
    expect(await setPressPhotoCore(UID, { slug: "s1", action: "ensure" }, w.deps)).toEqual({ photo: null, pending: false });
    expect(w.articles.s1?.photo).toBeUndefined();
    expect(w.revisions.s1).toBeNull();
  });
  it("폴더 문서가 하나도 없으면 오류 없이 사진 없음", async () => {
    const w = world({ photos: [] });
    expect(await setPressPhotoCore(UID, { slug: "s1", action: "ensure" }, w.deps)).toEqual({ photo: null, pending: false });
    expect(w.articles.s1?.photo).toBeUndefined();
  });
});

describe("pick — 초안은 기사에 바로", () => {
  it("pick = 그 분야의 사진이면 그것으로", async () => {
    const w = world({ article: article({ photo: A }) });
    expect((await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[2].photoId }, w.deps)).photo).toEqual(toArticlePhoto(PHOTOS[2]));
  });
  it("pick — 다른 분야 폴더의 사진도 고를 수 있다(폴더 선택 칸)", async () => {
    const w = world({ article: article({ photo: A }) });
    const r = await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[3].photoId }, w.deps);
    expect(r.photo).toEqual(toArticlePhoto(PHOTOS[3]));
    expect(w.articles.s1?.photo).toEqual(toArticlePhoto(PHOTOS[3]));
  });
  it("pick — 없는 photoId → bad-request · 저장 0", async () => {
    const w = world({ article: article({ photo: A }) });
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: "nope" }, w.deps))).toBe("bad-request");
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "pick" }, w.deps))).toBe("bad-request");
    expect(w.articles.s1?.photo).toEqual(A);
  });
});

describe("upload — 직접 넣기", () => {
  const path = `${uploadTempPrefix(UID)}1-a.jpg`;
  it("임시 자리 = news-photos/uploads/{uid}/", () => {
    expect(uploadTempPrefix(UID)).toBe("news-photos/uploads/admin1/");
  });
  it("출처가 있으면 복사본을 만들어 적는다", async () => {
    const w = world({ article: article({ photo: A }) });
    const r = await setPressPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: path, credit: "  연합뉴스 " }, w.deps);
    expect(r.photo).toMatchObject({ kind: "upload", credit: "연합뉴스", isDefault: false, storagePath: "news-photos/articles/s1/1.jpg" });
    expect(w.articles.s1?.photo).toEqual(r.photo);
    expect(w.imported).toEqual([path]);
  });
  it("출처가 비면 photo-credit-required — 파일을 읽지도 저장하지도 않는다", async () => {
    const w = world({ article: article({ photo: A }) });
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: path, credit: "  " }, w.deps))).toBe("photo-credit-required");
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: path }, w.deps))).toBe("photo-credit-required");
    expect(w.imported).toEqual([]);
    expect(w.articles.s1?.photo).toEqual(A);
  });
  it("남의 임시 자리 · 자리를 벗어나는 경로 → bad-upload", async () => {
    const w = world();
    for (const bad of ["news-photos/uploads/other/1.jpg", `${uploadTempPrefix(UID)}../x.jpg`, "news-default/kpop/default/a.jpg", "", 3]) {
      expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: bad, credit: "연합뉴스" }, w.deps))).toBe("bad-upload");
    }
    expect(w.imported).toEqual([]);
  });
  it("초안에서 직접 넣은 사진을 다른 것으로 바꾸면 옛 파일을 지운다", async () => {
    const w = world({ article: article({ photo: up("old") }) });
    await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[1].photoId }, w.deps);
    expect(w.deleted).toEqual(["news-photos/articles/s1/old.jpg"]);
  });
});

describe("발행된 기사 — 고친 판에만 적는다", () => {
  const pub = (over: Record<string, unknown> = {}) => article({ status: "published", photo: A, ...over });
  it("pick 은 고친 판에 적고 기사 문서는 그대로", async () => {
    const w = world({ article: pub() });
    const r = await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[1].photoId }, w.deps);
    expect(r).toEqual({ photo: B, pending: true });
    expect(w.articles.s1?.photo).toEqual(A);
    expect(w.revisions.s1?.photo).toEqual(B);
  });
  it("고친 판이 있으면 '지금 사진' = 고친 판의 사진", async () => {
    const w = world({ article: pub(), revision: { slug: "s1", photo: B } });
    expect((await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[0].photoId }, w.deps)).photo).toEqual(A);
    expect(await getRevisionCore("s1", w.deps)).toEqual({ photo: A, pending: true });
  });
  it("지면이 쓰는 직접 넣은 사진은 [다시 발행] 전에 지우지 않는다", async () => {
    const w = world({ article: pub({ photo: up("live") }) });
    await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[1].photoId }, w.deps);
    expect(w.deleted).toEqual([]);
  });
  it("고친 판에만 있던 직접 넣은 사진을 또 바꾸면 그 파일은 바로 지운다", async () => {
    const w = world({ article: pub({ photo: up("live") }), revision: { slug: "s1", photo: up("pending") } });
    await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[1].photoId }, w.deps);
    expect(w.deleted).toEqual(["news-photos/articles/s1/pending.jpg"]);
  });
  it("getRevisionCore — 고친 판이 없으면 지면 사진 · pending false", async () => {
    expect(await getRevisionCore("s1", world({ article: pub() }).deps)).toEqual({ photo: A, pending: false });
  });
});

describe("republishCore — [다시 발행]", () => {
  const pub = (over: Record<string, unknown> = {}) => article({ status: "published", photo: A, ...over });
  it("고친 판을 지면으로 옮기고 고친 시각을 돌려준다 · 고친 판은 비운다", async () => {
    const w = world({ article: pub(), revision: { slug: "s1", photo: B } });
    expect(await republishCore("s1", w.deps)).toEqual({ outcome: "republished", revisedAtMs: 777 });
    expect(w.articles.s1?.photo).toEqual(B);
    expect(w.revisions.s1).toBeNull();
  });
  it("NEWS-10 — 앞 단계(번역 · 세 판 검사)가 실패하거나 그 사이 바뀌면 옮기지 않는다 · ready/nothing 이면 그대로 옮긴다", async () => {
    for (const p of ["translate-failed", "changed"] as const) {
      const w = world({ article: pub(), revision: { slug: "s1", photo: B } });
      expect(await republishCore("s1", w.deps, async () => p)).toEqual({ outcome: p });
      expect(w.articles.s1?.photo).toEqual(A);
    }
    const seen: string[] = [];
    const w = world({ article: pub(), revision: { slug: "s1", photo: B } });
    expect((await republishCore("s1", w.deps, async (s) => (seen.push(s), "nothing"))).outcome).toBe("republished");
    expect(seen).toEqual(["s1"]);
  });
  it("밀려난 직접 넣은 사진 파일은 옮긴 뒤에 지운다", async () => {
    const w = world({ article: pub({ photo: up("live") }), revision: { slug: "s1", photo: B } });
    await republishCore("s1", w.deps);
    expect(w.deleted).toEqual(["news-photos/articles/s1/live.jpg"]);
  });
  it("지면과 고친 판이 같은 파일이면 지우지 않는다", async () => {
    const same = up("same");
    const w = world({ article: pub({ photo: same }), revision: { slug: "s1", photo: { ...same } } });
    await republishCore("s1", w.deps);
    expect(w.deleted).toEqual([]);
  });
  it("두 번 연달아 바꾼 뒤 다시 발행 — 중간 파일은 바로, 지면 파일은 발행 뒤에 지워진다", async () => {
    const w = world({ article: pub({ photo: up("live") }) });
    const p1 = `${uploadTempPrefix(UID)}1.jpg`;
    await setPressPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: p1, credit: "가" }, w.deps);
    await setPressPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: p1, credit: "나" }, w.deps);
    expect(w.deleted).toEqual(["news-photos/articles/s1/1.jpg"]);
    await republishCore("s1", w.deps);
    expect(w.deleted).toEqual(["news-photos/articles/s1/1.jpg", "news-photos/articles/s1/live.jpg"]);
    expect(w.articles.s1?.photo).toMatchObject({ credit: "나", storagePath: "news-photos/articles/s1/2.jpg" });
  });
  it("고친 판이 없으면 nothing", async () => {
    expect(await republishCore("s1", world({ article: pub() }).deps)).toEqual({ outcome: "nothing" });
  });
  it("빨강 · 노랑이 남으면 blocked — 아무것도 바뀌지 않는다", async () => {
    const w = world({ article: pub({ checkBlocked: true }), revision: { slug: "s1", photo: B } });
    expect(await republishCore("s1", w.deps)).toEqual({ outcome: "blocked" });
    expect(w.articles.s1?.photo).toEqual(A);
    expect(w.revisions.s1?.photo).toEqual(B);
    expect(w.deleted).toEqual([]);
  });
  it("발행된 기사가 아니면 not-published", async () => {
    expect(await code(republishCore("s1", world().deps))).toBe("not-published");
    expect(await code(republishCore("s1", world({ article: null }).deps))).toBe("not-published");
  });
});

describe("listPressPhotosCore — [사진 고르기] 목록", () => {
  it("모든 분야의 폴더 · 처음 여는 폴더 = 기사 키워드 폴더 · 지금 사진 id", async () => {
    const w = world({ article: article({ photo: A }) });
    const r = await listPressPhotosCore("s1", w.deps);
    expect(r.folders).toEqual([
      { category: "kpop", keyword: "default", count: 1 },
      { category: "kpop", keyword: "concert", count: 2 },
      { category: "creator", keyword: "default", count: 1 },
    ]);
    expect(r.initialFolder).toEqual({ category: "kpop", keyword: "concert" });
    expect(r.photos.map((p) => p.photoId)).toEqual([PHOTOS[2].photoId, PHOTOS[0].photoId, PHOTOS[1].photoId, PHOTOS[3].photoId]);
    expect(r.photos[0]).toEqual({ photoId: PHOTOS[2].photoId, category: "kpop", keyword: "default", thumbUrl: PHOTOS[2].thumbUrl, author: "Peter", licenseName: "CC BY 2.0" });
    expect(r.currentPhotoId).toBe(A.photoId);
  });
  it("기사 키워드 폴더가 비었으면 그 분야 default 폴더를 처음 연다 · 사진이 하나도 없으면 null", async () => {
    const w = world({ article: article({ photoKeyword: "chart" }) });
    expect((await listPressPhotosCore("s1", w.deps)).initialFolder).toEqual({ category: "kpop", keyword: "default" });
    const empty = await listPressPhotosCore("s1", world({ photos: [] }).deps);
    expect(empty).toMatchObject({ photos: [], folders: [], initialFolder: null });
  });
  it("발행된 기사는 고친 판의 사진이 '지금 사진'", async () => {
    const w = world({ article: article({ status: "published", photo: A }), revision: { slug: "s1", photo: B } });
    expect((await listPressPhotosCore("s1", w.deps)).currentPhotoId).toBe(B.photoId);
  });
});

describe("fillOnPublishCore — 발행 때 그물", () => {
  it("초안 → 발행 · 외신 · 사진 없음이면 기사에 바로 채운다", async () => {
    const after = article({ status: "published" });
    const w = world({ article: after });
    expect(await fillOnPublishCore("s1", article(), after, w.deps)).toBe(true);
    expect(w.articles.s1?.photo).toEqual(A);
    expect(w.revisions.s1).toBeNull();
  });
  it("이미 사진이 있거나 · 이미 발행돼 있었거나 · 외신이 아니면 아무것도 하지 않는다", async () => {
    for (const [before, after] of [
      [article(), article({ status: "published", photo: B })],
      [article({ status: "published" }), article({ status: "published" })],
      [article({ origin: "cron_weekly" }), article({ origin: "cron_weekly", status: "published" })],
      [article(), article({ status: "archived" })],
      [article(), null],
    ] as const) {
      const w = world({ article: after });
      expect(await fillOnPublishCore("s1", before, after, w.deps)).toBe(false);
    }
  });
  it("폴더 문서가 없으면 조용히 false", async () => {
    const after = article({ status: "published" });
    expect(await fillOnPublishCore("s1", article(), after, world({ article: after, photos: [] }).deps)).toBe(false);
  });
});

// ── 최종 검토에서 나온 것(직접 넣은 사진 파일의 수명) ─────────────────────────────────────────
describe("[다시 쓰기] 사진 넘기기 — 직접 넣은 사진은 새 기사 자리로 파일을 복사한다", () => {
  const UP = uploadedArticlePhoto({ url: "https://img.test/up/1.jpg", thumbUrl: "https://img.test/up/1_600.jpg", storagePath: "news-photos/articles/s1/1.jpg", credit: "홍길동" });

  it("직접 넣은 사진 — 새 기사는 자기 자리의 복사본을 가리킨다(옛 기사 파일을 같이 쓰지 않는다)", async () => {
    const w = world({ article: article({ photo: UP }) });
    w.articles.s2 = article({ slug: "s2" });
    await carryPhotoCore("s1", "s2", w.deps);
    const got = w.articles.s2!.photo as ArticlePhoto;
    expect(w.copied).toEqual(["news-photos/articles/s1/1.jpg→s2"]);
    expect(got.storagePath).toBe("news-photos/articles/s2/copy.jpg");
    expect(got.url).toBe("https://img.test/copy/s2.jpg");
    expect(got.thumbUrl).toBe("https://img.test/copy/s2_600.jpg");
    expect(got.credit).toBe("홍길동");
    expect((w.articles.s1!.photo as ArticlePhoto).storagePath).toBe("news-photos/articles/s1/1.jpg");
  });
  it("폴더 사진 — 그대로 넘긴다(파일 복사 없음)", async () => {
    const w = world({ article: article({ photo: A }) });
    w.articles.s2 = article({ slug: "s2" });
    await carryPhotoCore("s1", "s2", w.deps);
    expect(w.articles.s2!.photo).toEqual(A);
    expect(w.copied).toEqual([]);
  });
  it("옛 기사에 사진이 없으면 아무것도 하지 않는다", async () => {
    const w = world();
    w.articles.s2 = article({ slug: "s2" });
    await carryPhotoCore("s1", "s2", w.deps);
    expect(w.articles.s2!.photo).toBeUndefined();
  });
});

describe("기사가 지워지면 고친 판과 직접 넣은 사진 파일도 지운다", () => {
  it("고친 판 문서 · 그 기사 자리의 파일", async () => {
    const w = world({ revision: { slug: "s1", photo: B } });
    await cleanupDeletedArticleCore("s1", w.deps);
    expect(w.revisions.s1).toBeNull();
    expect(w.folders).toEqual(["s1"]);
  });
});

describe("발행 전 상태에서 사진을 바꾸면 남아 있던 옛 고친 판을 지운다", () => {
  const UP = uploadedArticlePhoto({ url: "https://img.test/up/9.jpg", thumbUrl: "https://img.test/up/9_600.jpg", storagePath: "news-photos/articles/s1/9.jpg", credit: "c" });

  it("보관된 기사 — 고친 판이 사라지고 그 안의 직접 넣은 파일도 지운다", async () => {
    const w = world({ article: article({ status: "archived", photo: A }), revision: { slug: "s1", photo: UP } });
    await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[1].photoId }, w.deps);
    expect((w.articles.s1!.photo as ArticlePhoto).photoId).toBe(B.photoId);
    expect(w.revisions.s1).toBeNull();
    expect(w.deleted).toEqual(["news-photos/articles/s1/9.jpg"]);
  });
  it("발행된 기사 — 고친 판은 그대로 쓰인다(지우지 않는다)", async () => {
    const w = world({ article: article({ status: "published", photo: A }) });
    await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[1].photoId }, w.deps);
    expect((w.revisions.s1!.photo as ArticlePhoto).photoId).toBe(B.photoId);
  });
});

describe("외신이 아닌 기사(개막 · 차트 · 주간 · 이슈 · 사설 · 기획) — 사진 칸을 모든 기사로 (대표 2026-12-10)", () => {
  const ours = (over: Record<string, unknown> = {}) =>
    article({ origin: "event_deadline", category: undefined, photoKeyword: undefined, tournamentId: "t1", ...over });
  const CREATOR_D = PHOTOS[3];
  const KPOP_D = PHOTOS[2];

  it("[사진 고르기] 처음 폴더 = 그 기사 대회의 분야 기본 폴더", async () => {
    const r = await listPressPhotosCore("s1", world({ article: ours(), tournaments: { t1: "CREATOR" } }).deps);
    expect(r.initialFolder).toEqual({ category: "creator", keyword: "default" });
    expect(r.folders[0].category).toBe("creator");
    expect(r.folders.map((f) => f.category)).toContain("kpop");
  });
  it("대회가 없거나 · 대회 분야를 모르거나 · 폴더 목록에 없는 분야면 kpop/default", async () => {
    const open = async (a: Record<string, unknown>, tournaments?: Record<string, string>) =>
      (await listPressPhotosCore("s1", world({ article: a, tournaments }).deps)).initialFolder;
    expect(await open(ours({ tournamentId: undefined }))).toEqual({ category: "kpop", keyword: "default" });
    expect(await open(ours())).toEqual({ category: "kpop", keyword: "default" });
    expect(await open(ours(), { t1: "KDRAMA" })).toEqual({ category: "kpop", keyword: "default" });
    expect(await open(ours(), { t1: "KPOP" })).toEqual({ category: "kpop", keyword: "default" });
  });
  it("외신 기사는 대회를 묻지 않는다 — 기사 키워드 폴더 그대로", async () => {
    const w = world({ article: article({ tournamentId: "t1" }), tournaments: { t1: "CREATOR" } });
    expect((await listPressPhotosCore("s1", w.deps)).initialFolder).toEqual({ category: "kpop", keyword: "concert" });
    expect(w.asked).toEqual([]);
  });
  it("ensure — 초안을 열어도 저절로 채우지 않는다(사진 없음 그대로 · 저장 0)", async () => {
    const w = world({ article: ours(), tournaments: { t1: "CREATOR" } });
    const v = await setPressPhotoCore(UID, { slug: "s1", action: "ensure" }, w.deps);
    expect(v.photo).toBeNull();
    expect(w.articles.s1!.photo).toBeUndefined();
  });
  it("pick — 초안은 기사에 바로 · 다른 분야 폴더 사진도", async () => {
    const w = world({ article: ours(), tournaments: { t1: "CREATOR" } });
    const v = await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: A.photoId }, w.deps);
    expect(v.photo?.photoId).toBe(A.photoId);
    expect((w.articles.s1!.photo as ArticlePhoto).photoId).toBe(A.photoId);
  });
  it("upload — 출처가 있으면 받고 · 없으면 photo-credit-required", async () => {
    const path = `${uploadTempPrefix(UID)}a.jpg`;
    const w = world({ article: ours() });
    const v = await setPressPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: path, credit: "연합뉴스" }, w.deps);
    expect(v.photo?.kind).toBe("upload");
    expect((w.articles.s1!.photo as ArticlePhoto).credit).toBe("연합뉴스");
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: path, credit: " " }, world({ article: ours() }).deps))).toBe(
      "photo-credit-required",
    );
  });
  it("발행된 기사 — 고친 판에만 적고 [다시 발행]으로 지면에 나간다", async () => {
    const w = world({ article: ours({ status: "published" }), tournaments: { t1: "CREATOR" } });
    const v = await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: CREATOR_D.photoId }, w.deps);
    expect(v.pending).toBe(true);
    expect(w.articles.s1!.photo).toBeUndefined();
    expect((await getRevisionCore("s1", w.deps)).photo?.photoId).toBe(CREATOR_D.photoId);
    expect((await republishCore("s1", w.deps)).outcome).toBe("republished");
    expect((w.articles.s1!.photo as ArticlePhoto).photoId).toBe(CREATOR_D.photoId);
  });
  it("발행 때 그물은 그대로 외신만 — 우리 기사는 저절로 채우지 않는다", async () => {
    const w = world({ article: ours({ status: "published" }), tournaments: { t1: "CREATOR" } });
    expect(await fillOnPublishCore("s1", ours(), ours({ status: "published" }), w.deps)).toBe(false);
    expect(w.articles.s1!.photo).toBeUndefined();
  });
});

describe("NEWS-9 — 사진 자리 · 폭 · 높이", () => {
  const sized = (w: ReturnType<typeof world>, size: { width: number; height: number } | null) => {
    w.deps.imageSize = async () => size;
    return w;
  };

  it("place — 초안은 기사 사진 칸에 고른 자리를 바로 적는다", async () => {
    const w = world({ article: article({ photo: A }) });
    const v = await setPressPhotoCore(UID, { slug: "s1", action: "place", placement: "left" }, w.deps);
    expect((w.articles.s1!.photo as ArticlePhoto).placement).toBe("left");
    expect(v.photo?.placement).toBe("left");
    expect(v.pending).toBe(false);
  });

  it("place — 발행된 기사는 고친 판에만 적는다(지면은 [다시 발행] 전까지 그대로)", async () => {
    const w = world({ article: article({ status: "published", photo: A }) });
    const v = await setPressPhotoCore(UID, { slug: "s1", action: "place", placement: "right" }, w.deps);
    expect((w.articles.s1!.photo as ArticlePhoto).placement).toBeUndefined();
    expect((w.revisions.s1!.photo as ArticlePhoto).placement).toBe("right");
    expect(v.pending).toBe(true);
  });

  it("place — 틀린 자리 · 사진 없는 기사 → bad-request · 저장 0", async () => {
    const w = world({ article: article({ photo: A }) });
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "place", placement: "top" }, w.deps))).toBe("bad-request");
    const none = world();
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "place", placement: "left" }, none.deps))).toBe("bad-request");
    expect(none.articles.s1!.photo).toBeUndefined();
  });

  it("폴더 사진을 고르면 그 사진의 폭 · 높이를 함께 적는다", async () => {
    const w = sized(world(), { width: 1080, height: 1350 });
    await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[1].photoId }, w.deps);
    const ph = w.articles.s1!.photo as ArticlePhoto;
    expect([ph.width, ph.height]).toEqual([1080, 1350]);
  });

  it("크기를 못 읽으면 폭 · 높이 없이 그대로 적는다(지면이 잰다)", async () => {
    const w = sized(world(), null);
    await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[1].photoId }, w.deps);
    const ph = w.articles.s1!.photo as ArticlePhoto;
    expect(ph.width).toBeUndefined();
    expect(ph.url).toBe(B.url);
  });

  it("직접 넣은 사진은 줄인 사본의 폭 · 높이를 적는다", async () => {
    const w = world();
    w.deps.importUpload = async (_u, slug) => ({ url: "https://img.test/up/x.jpg", thumbUrl: "https://img.test/up/x_600.jpg", storagePath: `news-photos/articles/${slug}/x.jpg`, width: 1200, height: 1600 });
    await setPressPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: `${uploadTempPrefix(UID)}a.jpg`, credit: "대표 사진" }, w.deps);
    const ph = w.articles.s1!.photo as ArticlePhoto;
    expect([ph.width, ph.height]).toEqual([1200, 1600]);
  });

  it("사진을 바꿔도 대표가 고른 자리는 새 사진에 남는다 · 고른 적이 없으면 자리 칸 없음", async () => {
    const w = world({ article: article({ photo: { ...A, placement: "left" } }) });
    await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[1].photoId }, w.deps);
    expect((w.articles.s1!.photo as ArticlePhoto).placement).toBe("left");
    const w2 = world({ article: article({ photo: A }) });
    await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[1].photoId }, w2.deps);
    expect(w2.articles.s1!.photo).not.toHaveProperty("placement");
  });
});

describe("NEWS-11 makeBodyPhotoCore — 본문 사진 값만 만든다(기사 · 고친 판에 쓰지 않음)", () => {
  const path = `${uploadTempPrefix(UID)}9-b.jpg`;
  const untouched = (w: ReturnType<typeof world>, photo: unknown) => {
    expect(w.articles.s1?.photo).toEqual(photo);
    expect(w.revisions.s1).toBeNull();
  };
  it("pick — 그 폴더 사진의 기사 칸(다른 분야 폴더도)", async () => {
    const w = world({ article: article({ photo: A }) });
    const r = await makeBodyPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[3].photoId }, w.deps);
    expect(r.photo).toEqual(toArticlePhoto(PHOTOS[3]));
    untouched(w, A);
  });
  it("pick — 출처 글 사진이면 출처 글이 실린다", async () => {
    const credited = { ...doc("kpop", "라이징스타2027/유사랑_이즈나", "x"), author: "", licenseName: "", licenseUrl: "", license: "", credit: "팬페이지 A" };
    const w = world({ article: article({ photo: A }), photos: [...PHOTOS, credited] });
    const r = await makeBodyPhotoCore(UID, { slug: "s1", action: "pick", photoId: credited.photoId }, w.deps);
    expect(r.photo).toMatchObject({ kind: "folder", credit: "팬페이지 A", isDefault: false, keyword: "라이징스타2027/유사랑_이즈나" });
  });
  it("pick — 없는 photoId → bad-request", async () => {
    const w = world();
    expect(await code(makeBodyPhotoCore(UID, { slug: "s1", action: "pick", photoId: "nope" }, w.deps))).toBe("bad-request");
  });
  it("upload — 출처가 있으면 그 기사 자리 사본 · 기사 칸엔 쓰지 않음", async () => {
    const w = world({ article: article({ photo: A }) });
    const r = await makeBodyPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: path, credit: " 팬페이지 A " }, w.deps);
    expect(r.photo).toMatchObject({ kind: "upload", credit: "팬페이지 A", storagePath: "news-photos/articles/s1/1.jpg" });
    expect(w.imported).toEqual([path]);
    untouched(w, A);
  });
  it("upload — 출처 빈칸이면 photo-credit-required(파일 안 읽음) · 남의 자리면 bad-upload", async () => {
    const w = world();
    expect(await code(makeBodyPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: path, credit: " " }, w.deps))).toBe("photo-credit-required");
    expect(await code(makeBodyPhotoCore(UID, { slug: "s1", action: "upload", uploadPath: "news-photos/uploads/other/1.jpg", credit: "c" }, w.deps))).toBe("bad-upload");
    expect(w.imported).toEqual([]);
  });
  it("모르는 action · 없는 기사 → bad-request · not-found", async () => {
    expect(await code(makeBodyPhotoCore(UID, { slug: "s1", action: "next" }, world().deps))).toBe("bad-request");
    expect(await code(makeBodyPhotoCore(UID, { slug: "s1", action: "pick", photoId: PHOTOS[0].photoId }, world({ article: null }).deps))).toBe("not-found");
  });
});

describe("대표 2026-12-21 — 사진 출처 칸 credit(검수 때 대표가 적고 고친다)", () => {
  const blankDoc: DefaultPhotoDoc = { ...doc("kpop", "카리나", "z"), author: "", license: "", licenseVersion: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", credit: "" };
  const Z = toArticlePhoto(blankDoc);

  it("출처 빈칸 사진을 [사진 고르기]로 고르면 출처 빈 글 그대로 · 기본 그림 아님", async () => {
    const w = world({ photos: [...PHOTOS, blankDoc] });
    const v = await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: blankDoc.photoId }, w.deps);
    expect(v.photo).toMatchObject({ kind: "folder", credit: "", isDefault: false, photoId: blankDoc.photoId });
  });

  it("초안 — 그 기사 사진 칸에만 바로 적는다(다른 칸 · 자리는 그대로) · 앞뒤 빈칸은 다듬는다", async () => {
    const w = world({ article: article({ photo: { ...Z, placement: "left" } }) });
    const v = await setPressPhotoCore(UID, { slug: "s1", action: "credit", credit: "  팬페이지 A  " }, w.deps);
    expect(w.articles.s1!.photo).toEqual({ ...Z, placement: "left", credit: "팬페이지 A" });
    expect(v).toEqual({ photo: { ...Z, placement: "left", credit: "팬페이지 A" }, pending: false });
    expect(w.revisions.s1).toBeNull();
  });

  it("발행된 기사 — 고친 판에만(지면은 [다시 발행] 전까지 그대로) · 고친 판 사진이 있으면 그것을 고친다", async () => {
    const w = world({ article: article({ status: "published", photo: A }) });
    await setPressPhotoCore(UID, { slug: "s1", action: "credit", credit: "대표 출처" }, w.deps);
    expect((w.articles.s1!.photo as ArticlePhoto).credit).toBeUndefined();
    expect(w.revisions.s1!.photo).toEqual({ ...A, credit: "대표 출처" });
    const v = await setPressPhotoCore(UID, { slug: "s1", action: "credit", credit: "다시 고침" }, w.deps);
    expect(v).toMatchObject({ pending: true, photo: { credit: "다시 고침" } });
  });

  it("빈칸으로 고쳐도 적는다(발행 전 빨강이 막는다) · 직접 넣은 사진도", async () => {
    const up = uploadedArticlePhoto({ url: "https://img.test/up/1.jpg", thumbUrl: "https://img.test/up/1_600.jpg", credit: "연합뉴스", storagePath: "news-photos/articles/s1/1.jpg" });
    const w = world({ article: article({ photo: up }) });
    await setPressPhotoCore(UID, { slug: "s1", action: "credit", credit: "   " }, w.deps);
    expect(w.articles.s1!.photo).toEqual({ ...up, credit: "" });
    expect(w.deleted).toEqual([]); // 파일은 그대로
  });

  it("사진이 없거나 · 글자가 아니거나 · 200자를 넘으면 bad-request · 저장 0", async () => {
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "credit", credit: "x" }, world().deps))).toBe("bad-request");
    const w = world({ article: article({ photo: Z }) });
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "credit", credit: 5 }, w.deps))).toBe("bad-request");
    expect(await code(setPressPhotoCore(UID, { slug: "s1", action: "credit", credit: "가".repeat(201) }, w.deps))).toBe("bad-request");
    expect(w.articles.s1!.photo).toEqual(Z);
    await setPressPhotoCore(UID, { slug: "s1", action: "credit", credit: "가".repeat(200) }, w.deps);
    expect((w.articles.s1!.photo as ArticlePhoto).credit).toHaveLength(200);
  });

  it("[다시 발행] — 지금 보일 첫 사진의 출처가 비면 막힌다(사진만 고친 고친 판 · 지면 사진 모두)", async () => {
    const w = world({ article: article({ status: "published", photo: A }) });
    await setPressPhotoCore(UID, { slug: "s1", action: "pick", photoId: blankDoc.photoId }, { ...w.deps, listAllPhotos: async () => [...PHOTOS, blankDoc] });
    expect((await republishCore("s1", w.deps)).outcome).toBe("blocked");
    expect((w.articles.s1!.photo as ArticlePhoto).photoId).toBe(A.photoId);
    await setPressPhotoCore(UID, { slug: "s1", action: "credit", credit: "팬페이지 A" }, w.deps);
    expect((await republishCore("s1", w.deps)).outcome).toBe("republished");
    expect(w.articles.s1!.photo).toMatchObject({ photoId: blankDoc.photoId, credit: "팬페이지 A" });
  });
});
