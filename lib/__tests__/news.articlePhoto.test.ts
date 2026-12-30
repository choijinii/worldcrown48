/**
 * PRESS-1 PR 3 — 기사 사진 공용 판단(lib/news/articlePhoto.ts) · 사진 칸 검사 · 기사 읽기.
 * 설계: docs/superpowers/specs/2026-12-07-press-1-pr3-photo-design.md 5-1 · 5-2 · 5-4
 */
import { describe, expect, it } from "vitest";
import { isValidArticlePhoto, pressKeywordsFor, type ArticlePhoto } from "@/lib/news/articleDoc";
import { toArticleRecord } from "@/lib/news/articleRecord";
import {
  PHOTO_CREDIT_MAX,
  defaultPhotoId,
  isUploadedPhoto,
  licenseDisplay,
  initialPhotoFolder,
  photoFolderKey,
  photoFolderLabel,
  photoFoldersForPicker,
  photosInFolderOrder,
  photoCaption,
  photoCredited,
  photoScopeOf,
  pickDefaultPhoto,
  toArticlePhoto,
  uploadedArticlePhoto,
  validateCredit,
  type DefaultPhotoDoc,
} from "@/lib/news/articlePhoto";

function doc(category: string, keyword: string, n: string, over: Partial<DefaultPhotoDoc> = {}): DefaultPhotoDoc {
  const file = `flickr_${n}.jpg`;
  return {
    photoId: defaultPhotoId(category, keyword, file),
    category,
    keyword,
    file,
    url: `https://img.test/${category}/${keyword}/_d/${n}.jpg`,
    thumbUrl: `https://img.test/${category}/${keyword}/_t/${n}.jpg`,
    originalPath: `news-default/${category}/${keyword}/${file}`,
    author: "Peter Kaminski",
    license: "by",
    licenseVersion: "2.0",
    licenseName: "CC BY 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    sourcePageUrl: `https://www.flickr.com/photos/x/${n}`,
    title: "KCON",
    source: "flickr",
    ...over,
  };
}

const first = () => 0;

describe("licenseDisplay", () => {
  it("by · by-sa 는 판 번호를 붙이고 작가 표기가 필요하다", () => {
    expect(licenseDisplay("by", "2.0")).toEqual({ name: "CC BY 2.0", url: "https://creativecommons.org/licenses/by/2.0/", needsAuthor: true });
    expect(licenseDisplay("by-sa", "4.0")).toEqual({ name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/", needsAuthor: true });
  });
  it("cc0 · pdm 은 판 번호 없이 · 작가 표기가 필요 없다", () => {
    expect(licenseDisplay("cc0", "1.0")).toEqual({ name: "CC0", url: "https://creativecommons.org/publicdomain/zero/1.0/", needsAuthor: false });
    expect(licenseDisplay("pdm", "")).toEqual({ name: "Public Domain", url: "https://creativecommons.org/publicdomain/mark/1.0/", needsAuthor: false });
  });
  it("그 밖의 라이선스(상업 이용 불가 등)는 null", () => {
    expect(licenseDisplay("by-nc", "2.0")).toBeNull();
    expect(licenseDisplay("by-nd", "2.0")).toBeNull();
    expect(licenseDisplay("", "")).toBeNull();
  });
});

describe("defaultPhotoId", () => {
  it("분야 · 키워드 · 확장자 뺀 파일 이름", () => {
    expect(defaultPhotoId("kpop", "reverse-run", "flickr_3a349a10.jpg")).toBe("kpop_reverse-run_flickr_3a349a10");
    expect(defaultPhotoId("creator", "sns", "woc.tech_1.PNG")).toBe("creator_sns_woc.tech_1");
  });
});

describe("pickDefaultPhoto", () => {
  const photos = [doc("kpop", "concert", "a"), doc("kpop", "default", "d"), doc("creator", "default", "c")];
  it("키워드 폴더에서 고른다", () => {
    expect(pickDefaultPhoto({ category: "kpop", keyword: "concert", photos, rand: first })?.photoId).toBe("kpop_concert_flickr_a");
  });
  it("키워드 폴더가 비면 같은 분야 default", () => {
    expect(pickDefaultPhoto({ category: "kpop", keyword: "debut", photos, rand: first })?.photoId).toBe("kpop_default_flickr_d");
  });
  it("default 도 비면 null — 다른 분야 사진은 쓰지 않는다", () => {
    expect(pickDefaultPhoto({ category: "kdrama", keyword: "default", photos, rand: first })).toBeNull();
    expect(pickDefaultPhoto({ category: "kpop", keyword: "concert", photos: [], rand: first })).toBeNull();
  });
  it("후보가 둘 이상이면 바로 앞 기사의 그림을 피한다", () => {
    const two = [doc("kpop", "concert", "a"), doc("kpop", "concert", "b")];
    expect(pickDefaultPhoto({ category: "kpop", keyword: "concert", photos: two, avoidUrl: two[0].url, rand: first })?.photoId).toBe("kpop_concert_flickr_b");
  });
  it("후보가 한 장뿐이면 피하지 않는다", () => {
    const one = [doc("kpop", "concert", "a")];
    expect(pickDefaultPhoto({ category: "kpop", keyword: "concert", photos: one, avoidUrl: one[0].url, rand: first })?.photoId).toBe("kpop_concert_flickr_a");
  });
  it("rand 로 후보 가운데 하나를 고른다", () => {
    const two = [doc("kpop", "concert", "a"), doc("kpop", "concert", "b")];
    expect(pickDefaultPhoto({ category: "kpop", keyword: "concert", photos: two, rand: () => 0.99 })?.photoId).toBe("kpop_concert_flickr_b");
  });
});

describe("NEWS-11 — 새 폴더 사진(출처 글) · 폴더 이름 · 자동은 CC 만", () => {
  const credited = (keyword: string, n: string) =>
    doc("kpop", keyword, n, { author: "", license: "", licenseVersion: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", credit: "빅히트 뮤직/넷플릭스" });
  it("폴더 이름 — 폴더 안 폴더는 ' / ' · 파인더의 ':' 는 '/' · 21개 키워드는 그대로", () => {
    expect(photoFolderLabel("라이징스타2027/유사랑_이즈나")).toBe("라이징스타2027 / 유사랑_이즈나");
    expect(photoFolderLabel("아이브:장원영(IVE:JANG WONYOUNG)")).toBe("아이브/장원영(IVE/JANG WONYOUNG)");
    expect(photoFolderLabel("chart")).toBe("chart");
  });
  it("자동 첫 사진은 출처 글 사진을 고르지 않는다 — 키워드 폴더가 출처 글뿐이면 default 의 CC 사진", () => {
    const photos = [credited("concert", "x"), doc("kpop", "default", "d")];
    expect(pickDefaultPhoto({ category: "kpop", keyword: "concert", photos, rand: first })?.photoId).toBe("kpop_default_flickr_d");
    expect(pickDefaultPhoto({ category: "kpop", keyword: "concert", photos: [credited("concert", "x"), credited("default", "y")], rand: first })).toBeNull();
  });
  it("출처 글 사진 → 기사 칸: 폴더 사진 · 기본 그림 아님 · 라이선스 빈칸 · 출처 글", () => {
    const p = toArticlePhoto(credited("라이징스타2027/유사랑_이즈나", "x"));
    expect(p).toMatchObject({ kind: "folder", isDefault: false, licenseName: "", licenseUrl: "", author: "", credit: "빅히트 뮤직/넷플릭스", keyword: "라이징스타2027/유사랑_이즈나" });
    expect(isValidArticlePhoto(p)).toBe(true);
    // 대표 2026-12-21 — 출처 빈칸도 모양은 맞다(발행 전 빨강이 잡는다) · 라이선스도 출처 칸도 없으면 모양이 틀림.
    expect(isValidArticlePhoto({ ...p, credit: "" })).toBe(true);
    const { credit: _c, ...noCredit } = p;
    expect(isValidArticlePhoto(noCredit)).toBe(false);
  });
  it("출처 글 사진의 지면 줄 — 안내 글 없이 '사진: {출처}'", () => {
    expect(photoCaption(toArticlePhoto(credited("concert", "x")))).toEqual({ note: false, credit: { kind: "upload", text: "빅히트 뮤직/넷플릭스" } });
  });
});

describe("photoFoldersForPicker · initialPhotoFolder · photosInFolderOrder — [사진 고르기] 폴더 선택 칸", () => {
  const photos = [
    doc("kpop", "concert", "b"),
    doc("kpop", "chart", "z"),
    doc("kpop", "default", "d"),
    doc("kpop", "concert", "a"),
    doc("creator", "sns", "s"),
    doc("creator", "default", "c"),
    doc("anime", "default", "x"),
  ];
  const kpop = pressKeywordsFor("kpop").filter((k) => ["concert", "chart", "default"].includes(k));
  it("사진이 있는 폴더만 · 기사 분야 먼저(그 분야 키워드 목록 순서) → 다른 분야는 이름 순서 · 장 수", () => {
    const folders = photoFoldersForPicker("kpop", photos);
    expect(folders.slice(0, 3).map((f) => `${f.category}/${f.keyword}`)).toEqual(kpop.map((k) => `kpop/${k}`));
    expect(folders.slice(3).map((f) => f.category)).toEqual(["anime", "creator", "creator"]);
    expect(folders.find((f) => f.category === "kpop" && f.keyword === "concert")?.count).toBe(2);
    expect(folders).toHaveLength(6);
  });
  it("처음 여는 폴더 = 기사 키워드 폴더 → 비었으면 그 분야 default → 그것도 없으면 첫 폴더 → 폴더가 없으면 null", () => {
    const folders = photoFoldersForPicker("kpop", photos);
    expect(initialPhotoFolder("kpop", "concert", folders)).toMatchObject({ category: "kpop", keyword: "concert" });
    expect(initialPhotoFolder("kpop", "stage", folders)).toMatchObject({ category: "kpop", keyword: "default" });
    const onlyOther = photoFoldersForPicker("kpop", [doc("creator", "sns", "s")]);
    expect(initialPhotoFolder("kpop", "stage", onlyOther)).toMatchObject({ category: "creator", keyword: "sns" });
    expect(initialPhotoFolder("kpop", "stage", [])).toBeNull();
  });
  it("사진은 폴더 순서대로 · 폴더 안은 id 순서 · 모든 분야", () => {
    const ids = photosInFolderOrder("kpop", photos).map((p) => p.photoId);
    expect(ids).toHaveLength(7);
    expect(ids.indexOf("kpop_concert_flickr_a")).toBeLessThan(ids.indexOf("kpop_concert_flickr_b"));
    expect(ids.slice(-3)).toEqual(["anime_default_flickr_x", "creator_default_flickr_c", "creator_sns_flickr_s"]);
  });
  it("photoFolderKey — 폴더 한 개를 가리키는 글자", () => {
    expect(photoFolderKey({ category: "kpop", keyword: "chart" })).toBe("kpop/chart");
  });
});

describe("validateCredit", () => {
  it("앞뒤 빈칸을 다듬는다", () => {
    expect(validateCredit("  연합뉴스 · yna.co.kr ")).toBe("연합뉴스 · yna.co.kr");
  });
  it("빈 글자 · 글자가 아님 · 200자 넘음 → null", () => {
    expect(validateCredit("   ")).toBeNull();
    expect(validateCredit(undefined)).toBeNull();
    expect(validateCredit(3)).toBeNull();
    expect(validateCredit("가".repeat(PHOTO_CREDIT_MAX))).toBe("가".repeat(PHOTO_CREDIT_MAX));
    expect(validateCredit("가".repeat(PHOTO_CREDIT_MAX + 1))).toBeNull();
  });
});

describe("사진 칸 모양", () => {
  const old: ArticlePhoto = { url: "https://img.test/a.jpg", author: "A", licenseName: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0/", sourcePageUrl: "https://flickr.com/a", isDefault: true };
  it("옛 모양(kind 없음)은 그대로 통과", () => {
    expect(isValidArticlePhoto(old)).toBe(true);
  });
  it("폴더 사진 → 기사 칸", () => {
    const p = toArticlePhoto(doc("kpop", "concert", "a"));
    expect(p).toMatchObject({ kind: "folder", isDefault: true, photoId: "kpop_concert_flickr_a", keyword: "concert", author: "Peter Kaminski", licenseName: "CC BY 2.0", thumbUrl: "https://img.test/kpop/concert/_t/a.jpg" });
    expect(isValidArticlePhoto(p)).toBe(true);
    expect(isUploadedPhoto(p)).toBe(false);
  });
  it("직접 넣은 사진은 라이선스가 비어도 되지만 출처 칸이 꼭 있어야 한다(빈 글은 모양은 맞고 발행 전 빨강 — 대표 2026-12-21)", () => {
    const p = uploadedArticlePhoto({ url: "https://img.test/u.jpg", thumbUrl: "https://img.test/u_600.jpg", credit: "연합뉴스", storagePath: "news-photos/articles/s/1.jpg" });
    expect(p).toMatchObject({ kind: "upload", isDefault: false, licenseName: "", credit: "연합뉴스", storagePath: "news-photos/articles/s/1.jpg" });
    expect(isValidArticlePhoto(p)).toBe(true);
    expect(isUploadedPhoto(p)).toBe(true);
    expect(isValidArticlePhoto({ ...p, credit: "" })).toBe(true);
    expect(isValidArticlePhoto({ ...p, credit: undefined })).toBe(false);
  });
  it("폴더 사진은 라이선스 이름이 비면 안 된다(옛 규칙 그대로)", () => {
    expect(isValidArticlePhoto({ ...old, licenseName: "" })).toBe(false);
  });
});

describe("photoCaption", () => {
  it("폴더 사진 — 안내 글 + 작가 · 라이선스", () => {
    expect(photoCaption(toArticlePhoto(doc("kpop", "concert", "a")))).toEqual({
      note: true,
      credit: { kind: "folder", author: "Peter Kaminski", authorUrl: "https://www.flickr.com/photos/x/a", licenseName: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0/" },
    });
  });
  it("작가가 빈 CC0 — 라이선스 글자가 원본 페이지로 간다", () => {
    const p = toArticlePhoto(doc("kpop", "concert", "a", { author: "", license: "cc0", licenseName: "CC0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/" }));
    expect(photoCaption(p)).toEqual({
      note: true,
      credit: { kind: "folder", author: "", authorUrl: "", licenseName: "CC0", licenseUrl: "https://www.flickr.com/photos/x/a" },
    });
  });
  it("직접 넣은 사진 — 안내 글 없이 출처 한 줄", () => {
    const p = uploadedArticlePhoto({ url: "https://img.test/u.jpg", thumbUrl: "https://img.test/u_600.jpg", credit: "연합뉴스", storagePath: "x/1.jpg" });
    expect(photoCaption(p)).toEqual({ note: false, credit: { kind: "upload", text: "연합뉴스" } });
  });
  it("옛 모양(kind 없음 · isDefault) — 폴더 사진처럼", () => {
    const old: ArticlePhoto = { url: "https://img.test/a.jpg", author: "A", licenseName: "CC BY 2.0", licenseUrl: "https://l", sourcePageUrl: "https://s", isDefault: true };
    expect(photoCaption(old)).toEqual({ note: true, credit: { kind: "folder", author: "A", authorUrl: "https://s", licenseName: "CC BY 2.0", licenseUrl: "https://l" } });
  });
});

describe("toArticleRecord", () => {
  const base = { slug: "s", template: "column", status: "published", origin: "cron_press" };
  it("사진 · 고친 시각을 읽는다", () => {
    const photo = toArticlePhoto(doc("kpop", "concert", "a"));
    const r = toArticleRecord("s", { ...base, photo, revisedAt: { toMillis: () => 123 } });
    expect(r.photo).toEqual(photo);
    expect(r.revisedAtMs).toBe(123);
  });
  it("옛 기사 — 사진 없음 · 고친 시각 null · 모양이 틀린 사진은 버린다", () => {
    expect(toArticleRecord("s", base).photo).toBeUndefined();
    expect(toArticleRecord("s", base).revisedAtMs).toBeNull();
    expect(toArticleRecord("s", { ...base, photo: { url: "x" } }).photo).toBeUndefined();
  });
});

// 대표 확인(2026-12-09) — creator/youtube 폴더가 비면(로고 사진을 뺌) 크리에이터 분야 기본 그림으로 넘어간다.
describe("키워드 폴더가 비었을 때 — 그 분야 기본 폴더로", () => {
  const photos = [doc("creator", "default", "d1"), doc("creator", "default", "d2"), doc("creator", "sns", "s1"), doc("kpop", "default", "k1")];
  it("creator · youtube 기사 → creator/default 에서 고른다(다른 키워드 · 다른 분야 사진은 고르지 않는다)", () => {
    for (const r of [0, 0.5, 0.99]) {
      const p = pickDefaultPhoto({ category: "creator", keyword: "youtube", photos, rand: () => r });
      expect(p?.category).toBe("creator");
      expect(p?.keyword).toBe("default");
    }
  });
});

describe("photoScopeOf — 사진 칸이 쓰는 분야 · 키워드 폴더 (모든 기사 · 대표 2026-12-10)", () => {
  it("외신 기사 = 기사 분야 · 기사 키워드(목록 밖 키워드는 default)", () => {
    expect(photoScopeOf({ origin: "cron_press", category: "kpop", photoKeyword: "chart" }, "CREATOR")).toEqual({ press: true, category: "kpop", keyword: "chart" });
    expect(photoScopeOf({ origin: "cron_press", category: "creator", photoKeyword: "chart" }, null)).toEqual({ press: true, category: "creator", keyword: "default" });
  });
  it("외신이 아닌 기사 = 대회 분야(소문자)의 기본 폴더", () => {
    expect(photoScopeOf({ origin: "event_deadline" }, "CREATOR")).toEqual({ press: false, category: "creator", keyword: "default" });
    expect(photoScopeOf({ origin: "manual_planned", photoKeyword: "chart" }, "kpop")).toEqual({ press: false, category: "kpop", keyword: "default" });
  });
  it("분야를 모르면 kpop/default — 대회 없음 · 빈 값 · 폴더 목록에 없는 분야", () => {
    const kpop = { press: false, category: "kpop", keyword: "default" };
    expect(photoScopeOf({ origin: "cron_weekly" }, null)).toEqual(kpop);
    expect(photoScopeOf({ origin: "cron_weekly" }, "")).toEqual(kpop);
    expect(photoScopeOf({ origin: "cron_weekly" }, "KDRAMA")).toEqual(kpop);
    expect(photoScopeOf({ origin: "cron_weekly" }, "constructor")).toEqual(kpop);
    expect(photoScopeOf({}, undefined)).toEqual(kpop);
  });
  it("CELEB(쪽지 D-184) — 대회 기사도 외신도 celeb/default · 비어 있으면 kpop 으로 넘어가지 않고 사진 없음", () => {
    const tour = photoScopeOf({ origin: "event_deadline" }, "CELEB");
    const press = photoScopeOf({ origin: "cron_press", category: "celeb", photoKeyword: "chart" }, null);
    expect(tour).toEqual({ press: false, category: "celeb", keyword: "default" });
    expect(press).toEqual({ press: true, category: "celeb", keyword: "default" });
    const kpopOnly = [doc("kpop", "default", "a")];
    expect(pickDefaultPhoto({ ...tour, photos: kpopOnly, rand: first })).toBeNull();
    expect(pickDefaultPhoto({ ...tour, photos: [...kpopOnly, doc("celeb", "default", "b")], rand: first })?.category).toBe("celeb");
  });
  it("외신인데 분야 칸이 틀렸으면 외신이 아닌 기사처럼", () => {
    expect(photoScopeOf({ origin: "cron_press", category: "K POP" }, null)).toEqual({ press: false, category: "kpop", keyword: "default" });
  });
});

describe("대표 2026-12-21 — 출처 빈칸 사진 · 출처가 채워졌나(photoCredited)", () => {
  const blank = doc("kpop", "라이징스타2027/유사랑_이즈나", "b", { author: "", license: "", licenseVersion: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", credit: "" });
  const noField = doc("kpop", "카리나", "n", { author: "", license: "", licenseVersion: "", licenseName: "", licenseUrl: "", sourcePageUrl: "" });
  it("출처 빈칸 폴더 사진 → 기사 칸: 기본 그림 아님(안내 글 없음) · credit 빈 글", () => {
    for (const d of [blank, noField]) expect(toArticlePhoto(d)).toMatchObject({ kind: "folder", isDefault: false, credit: "", licenseName: "", author: "" });
  });
  it("출처 빈칸 사진의 지면 줄 — 안내 글도 출처 줄도 없다", () => {
    expect(photoCaption(toArticlePhoto(blank))).toEqual({ note: false, credit: null });
  });
  it("자동 첫 사진은 출처 빈칸 사진을 고르지 않는다(CC 만 · 그대로)", () => {
    expect(pickDefaultPhoto({ category: "kpop", keyword: "default", photos: [{ ...blank, keyword: "default" }], rand: first })).toBeNull();
  });
  it("photoCredited — 직접 넣은 사진 = 출처 글 · 폴더 사진 = 출처 글 또는 CC 라이선스 이름", () => {
    const cc = toArticlePhoto(doc("kpop", "chart", "a"));
    expect(photoCredited(cc)).toBe(true);
    expect(photoCredited({ ...cc, credit: "" })).toBe(true); // CC 사진은 출처 칸을 비워도 작가 · 라이선스 표기가 남는다
    expect(photoCredited({ ...cc, credit: "대표가 적은 출처" })).toBe(true);
    expect(photoCredited(toArticlePhoto(blank))).toBe(false);
    expect(photoCredited({ ...toArticlePhoto(blank), credit: "  " })).toBe(false);
    expect(photoCredited({ ...toArticlePhoto(blank), credit: "팬페이지 A" })).toBe(true);
    const up = uploadedArticlePhoto({ url: "https://s/u.jpg", thumbUrl: "https://s/t.jpg", credit: "유튜브 코리아", storagePath: "news-photos/articles/x/u" });
    expect(photoCredited(up)).toBe(true);
    expect(photoCredited({ ...up, credit: "" })).toBe(false);
    expect(photoCredited({ ...up, licenseName: "CC BY 2.0", credit: "" })).toBe(false); // 직접 넣은 사진은 출처 글만 본다
    expect(photoCredited(null)).toBe(false);
  });
  it("CC 사진에 대표가 출처를 적으면 지면 줄은 그 글 · 비우면 작가 · 라이선스로 돌아간다", () => {
    const cc = toArticlePhoto(doc("kpop", "chart", "a"));
    expect(photoCaption({ ...cc, credit: "대표 출처" })).toEqual({ note: false, credit: { kind: "upload", text: "대표 출처" } });
    expect(photoCaption({ ...cc, credit: "" }).credit).toMatchObject({ kind: "folder", author: "Peter Kaminski" });
  });
});
