/**
 * PRESS-1 PR 3 — 폴더 사진 올리기 · 내리기 스크립트의 판단(scripts/ops/news-default-upload.lib.mjs · 설계 5-6).
 * 실서비스 · 파일을 부르지 않는다.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ALLOWED_KEYWORDS,
  licenseOf,
  parseCsv,
  photoDocFrom,
  photoIdOf,
  planFolder,
  excludedFor,
  planTakedown,
  summarize,
} from "../../../scripts/ops/news-default-upload.lib.mjs";
import { PRESS_PHOTO_KEYWORDS } from "@/lib/news/articleDoc";
import { defaultPhotoId, licenseDisplay, toArticlePhoto, type DefaultPhotoDoc } from "@/lib/news/articlePhoto";

const HEAD = "file,title,creator,license,license_version,source,landing_url,query";
const row = (file: string, over: Record<string, string> = {}) => ({
  file,
  title: "KCON 2012",
  creator: "Peter Kaminski",
  license: "by",
  license_version: "2.0",
  source: "flickr",
  landing_url: "https://www.flickr.com/photos/x/1",
  query: "kpop concert stage",
  ...over,
});

describe("parseCsv", () => {
  it("BOM · 큰따옴표 · 빈 줄을 다룬다", () => {
    const text = `﻿${HEAD}\n"a.jpg","KCON 2012","Peter Kaminski","by","2.0","flickr","https://f/1","kpop concert stage"\n\n`;
    expect(parseCsv(text)).toEqual([row("a.jpg", { landing_url: "https://f/1" })]);
  });
  it("칸 안의 쉼표 · 겹따옴표 · 줄바꿈", () => {
    const text = `${HEAD}\r\n"b.jpg","Seoul, ""Night"" stage","Kim, J.\nStudio","by-sa","4.0","wikimedia","https://w/1","q"\r\n`;
    expect(parseCsv(text)).toEqual([
      row("b.jpg", { title: 'Seoul, "Night" stage', creator: "Kim, J.\nStudio", license: "by-sa", license_version: "4.0", source: "wikimedia", landing_url: "https://w/1", query: "q" }),
    ]);
  });
  it("따옴표 없는 칸 · 모자란 칸은 빈 글자", () => {
    expect(parseCsv(`${HEAD}\nc.jpg,T,,cc0`)).toEqual([row("c.jpg", { title: "T", creator: "", license: "cc0", license_version: "", source: "", landing_url: "", query: "" })]);
  });
  it("머리 줄만 있으면 빈 목록", () => {
    expect(parseCsv(`${HEAD}\n`)).toEqual([]);
  });
});

describe("상수는 공용 모듈과 같다", () => {
  it("키워드 목록", () => {
    expect(ALLOWED_KEYWORDS).toEqual(PRESS_PHOTO_KEYWORDS);
  });
  it("라이선스 이름 · 주소 · photoId", () => {
    for (const [l, v] of [["by", "2.0"], ["by-sa", "4.0"], ["cc0", "1.0"], ["pdm", ""], ["by-nc", "2.0"], ["", ""]] as const) {
      const a = licenseDisplay(l, v);
      expect(licenseOf(l, v)).toEqual(a ? { name: a.name, url: a.url } : null);
    }
    expect(photoIdOf("kpop", "reverse-run", "flickr_3a.jpg")).toBe(defaultPhotoId("kpop", "reverse-run", "flickr_3a.jpg"));
  });
});

describe("planFolder — 올릴 것 · 건너뛸 것 · 보고할 것", () => {
  const base = { category: "kpop", keyword: "concert" };
  it("csv 에 있고 파일도 있으면 올린다", () => {
    const p = planFolder({ ...base, rows: [row("a.jpg"), row("b.png")], files: ["a.jpg", "b.png"] });
    expect(p.upload.map((u: { file: string }) => u.file)).toEqual(["a.jpg", "b.png"]);
    expect(p).toMatchObject({ skippedNoFile: 0, noCredit: [], badLicense: [] });
  });
  it("csv 에 있는데 파일이 없으면(대표가 버린 그림) 건너뛴다", () => {
    const p = planFolder({ ...base, rows: [row("a.jpg"), row("gone.jpg")], files: ["a.jpg"] });
    expect(p.upload).toHaveLength(1);
    expect(p.skippedNoFile).toBe(1);
  });
  it("출처(파일 이름 · 출처.txt · csv)가 없어도 출처 빈칸으로 올리고 '출처 빈칸'으로 보고한다 · 그림이 아닌 파일은 무시(대표 2026-12-21)", () => {
    const p = planFolder({ ...base, rows: [row("a.jpg")], files: ["a.jpg", "stray.jpg", "_sources.csv", ".DS_Store", "note.txt", "page.html"] });
    expect(p.upload.map((u: { file: string; from: string; credit?: string }) => [u.file, u.from, u.credit])).toEqual([
      ["a.jpg", "csv", undefined],
      ["stray.jpg", "none", ""],
    ]);
    expect(p.noCredit).toEqual(["stray.jpg"]);
  });
  it("허락 밖 라이선스는 출처 빈칸으로 올리고 보고한다(대표가 검수 때 적는다)", () => {
    const p = planFolder({ ...base, rows: [row("a.jpg"), row("nc.jpg", { license: "by-nc" })], files: ["a.jpg", "nc.jpg"] });
    expect(p.upload.map((u: { file: string; from: string }) => [u.file, u.from])).toEqual([
      ["a.jpg", "csv"],
      ["nc.jpg", "none"],
    ]);
    expect(p.badLicense).toEqual(["nc.jpg"]);
  });
  it("NEWS-11 — 키워드 목록에 없는 폴더도 받는다(D-166)", () => {
    const p = planFolder({ ...base, keyword: "random", rows: [row("a.jpg")], files: ["a.jpg"] });
    expect(p.upload.map((u: { file: string }) => u.file)).toEqual(["a.jpg"]);
  });
  it("같은 파일이 csv 에 두 번 나오면 한 번만", () => {
    expect(planFolder({ ...base, rows: [row("a.jpg"), row("a.jpg")], files: ["a.jpg"] }).upload).toHaveLength(1);
  });
});

describe("photoDocFrom", () => {
  it("csv 한 줄 → news_default_photos 문서(공용 모듈이 그대로 읽는 모양)", () => {
    const d = photoDocFrom({ category: "kpop", keyword: "concert", row: row("flickr_3a.jpg"), url: "https://s/d.jpg", thumbUrl: "https://s/t.jpg", originalPath: "news-default/kpop/concert/flickr_3a.jpg" });
    expect(d).toEqual({
      photoId: "kpop_concert_flickr_3a",
      category: "kpop",
      keyword: "concert",
      file: "flickr_3a.jpg",
      url: "https://s/d.jpg",
      thumbUrl: "https://s/t.jpg",
      originalPath: "news-default/kpop/concert/flickr_3a.jpg",
      author: "Peter Kaminski",
      license: "by",
      licenseVersion: "2.0",
      licenseName: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
      sourcePageUrl: "https://www.flickr.com/photos/x/1",
      title: "KCON 2012",
      source: "flickr",
    });
    expect(toArticlePhoto(d as DefaultPhotoDoc).licenseName).toBe("CC BY 2.0");
  });
});

describe("summarize", () => {
  it("폴더마다 올릴 수 · 건너뛴 수 · 보고 목록 · 빈 폴더", () => {
    const text = summarize([
      { category: "kpop", keyword: "concert", upload: [{ file: "a.jpg", from: "csv" }], skippedNoFile: 2, noCredit: ["stray.jpg"], badLicense: [] },
      { category: "creator", keyword: "cover", upload: [], skippedNoFile: 5, noCredit: [], badLicense: [] },
    ]);
    expect(text).toContain("kpop/concert");
    expect(text).toContain("stray.jpg");
    expect(text).toContain("creator/cover");
    expect(text).toMatch(/합계\D+1/);
  });
});

describe("빼는 사진 목록 — 대표가 빼라고 한 사진은 csv 줄이 있어도 올리지 않는다", () => {
  it("planFolder 는 exclude 에 든 파일을 올릴 것에서 빼고 excluded 에 적는다", () => {
    const p = planFolder({ category: "creator", keyword: "youtube", rows: [row("logo.jpg"), row("ok.jpg")], files: ["logo.jpg", "ok.jpg"], exclude: ["logo.jpg"] });
    expect(p.upload.map((u: { file: string }) => u.file)).toEqual(["ok.jpg"]);
    expect(p.excluded).toEqual(["logo.jpg"]);
    expect(p.noCredit).toEqual([]);
  });
  it("요약에 '대표가 뺌' 으로 보인다", () => {
    const p = planFolder({ category: "creator", keyword: "youtube", rows: [row("logo.jpg")], files: ["logo.jpg"], exclude: ["logo.jpg"] });
    expect(summarize([p])).toContain("대표가 뺌: logo.jpg");
  });
  it("excludedFor 는 그 폴더의 파일 이름만 돌려준다", () => {
    const list = [{ path: "creator/youtube/logo.jpg", reason: "시험" }];
    expect(excludedFor(list, "creator", "youtube")).toEqual(["logo.jpg"]);
    expect(excludedFor(list, "kpop", "youtube")).toEqual([]);
  });
  it("저장소의 목록 파일 — 지금은 빼는 사진이 없다(유튜브 로고 사진은 유튜브 기사에 고를 수 있게 둔다 · 대표 2026-12-09)", () => {
    const list = JSON.parse(readFileSync("scripts/ops/news-default-exclude.json", "utf8")) as { path: string; reason: string }[];
    expect(list).toEqual([]);
    expect(excludedFor(list, "creator", "youtube")).toEqual([]);
  });
});

describe("planTakedown — 폴더 사진 한 장 내리기", () => {
  const d = (n: string, keyword = "concert"): DefaultPhotoDoc =>
    photoDocFrom({ category: "kpop", keyword, row: row(`${n}.jpg`), url: `https://s/${n}.jpg`, thumbUrl: `https://s/${n}_t.jpg`, originalPath: `news-default/kpop/${keyword}/${n}.jpg` }) as DefaultPhotoDoc;
  const photos = [d("a"), d("b"), d("x", "default")];
  const using = (slug: string, n: string, over: Record<string, unknown> = {}) => ({ slug, category: "kpop", photoKeyword: "concert", photo: toArticlePhoto(d(n)), ...over });

  it("그 사진을 쓰는 기사는 같은 폴더의 다른 사진으로 바꾼다", () => {
    const p = planTakedown({ photoId: "kpop_concert_a", photos, articles: [using("s1", "a"), using("s2", "b")], revisions: [] });
    expect(p.found).toBe(true);
    expect(p.articles).toEqual([{ slug: "s1", photo: toArticlePhoto(d("b")) }]);
  });
  it("폴더에 남는 사진이 없으면 default 폴더 → 그것도 없으면 사진을 비운다", () => {
    const one = [d("a"), d("x", "default")];
    expect(planTakedown({ photoId: "kpop_concert_a", photos: one, articles: [using("s1", "a")], revisions: [] }).articles).toEqual([{ slug: "s1", photo: toArticlePhoto(d("x", "default")) }]);
    expect(planTakedown({ photoId: "kpop_concert_a", photos: [d("a")], articles: [using("s1", "a")], revisions: [] }).articles).toEqual([{ slug: "s1", photo: null }]);
  });
  it("기록이 이미 지워졌어도(앞 실행이 중간에 멈춤) 다시 돌릴 수 있다 — 파일 자리는 photoId 에서 읽고 기사는 그대로 바꾼다", () => {
    const rest = [d("b"), d("x", "default")];
    const p = planTakedown({ photoId: "kpop_concert_a", photos: rest, articles: [using("s1", "a")], revisions: [] });
    expect(p.found).toBe(false);
    expect(p.paths).toEqual(["news-default/kpop/concert/_d/kpop_concert_a.jpg", "news-default/kpop/concert/_t/kpop_concert_a.jpg"]);
    expect(p.originalPrefix).toBe("news-default/kpop/concert/a.");
    expect(p.articles).toEqual([{ slug: "s1", photo: toArticlePhoto(d("b")) }]);
  });
  it("기록이 있을 때도 원본 자리 앞머리를 돌려준다(확장자가 무엇이든 지우게)", () => {
    expect(planTakedown({ photoId: "kpop_concert_a", photos, articles: [], revisions: [] }).originalPrefix).toBe("news-default/kpop/concert/a.");
  });
  it("고친 판 안의 같은 사진도 함께 바꾼다", () => {
    const p = planTakedown({ photoId: "kpop_concert_a", photos, articles: [], revisions: [using("s3", "a")] });
    expect(p.revisions).toEqual([{ slug: "s3", photo: toArticlePhoto(d("b")) }]);
  });
  it("없는 photoId 면 found false · 바꿀 것 없음", () => {
    expect(planTakedown({ photoId: "nope", photos, articles: [using("s1", "a")], revisions: [] })).toMatchObject({ found: false, articles: [], revisions: [] });
  });
  it("지울 Storage 자리 셋(원본 · 사본 둘)", () => {
    const p = planTakedown({ photoId: "kpop_concert_a", photos, articles: [], revisions: [] });
    expect(p.paths).toEqual(["news-default/kpop/concert/a.jpg", "news-default/kpop/concert/_d/kpop_concert_a.jpg", "news-default/kpop/concert/_t/kpop_concert_a.jpg"]);
  });
});


// ── NEWS-11 PR 2 — 새 폴더 · 출처 글 · 겹친 폴더 · 맥 이름(원장 D-166) ──
import { creditFor, creditFromFileName, isSkippedDir, listCategoryFolders, listPhotoFolders, nfc } from "../../../scripts/ops/news-default-upload.lib.mjs";

const NFD = (s: string) => s.normalize("NFD");

describe("creditFor — 파일 이름 → 출처.txt → csv → 없음", () => {
  it("넷 순서", () => {
    const r = row("x.jpg");
    expect(creditFor({ file: "a사진=팬페이지 A.jpg", sourcesTxt: "출처 글", csvRow: r })).toEqual({ from: "file", credit: "팬페이지 A" });
    expect(creditFor({ file: "x.jpg", sourcesTxt: "출처 글", csvRow: r })).toEqual({ from: "txt", credit: "출처 글" });
    expect(creditFor({ file: "x.jpg", sourcesTxt: null, csvRow: r })).toEqual({ from: "csv", row: r });
    expect(creditFor({ file: "x.jpg", sourcesTxt: "  \n ", csvRow: null })).toBeNull();
  });
  it("대표 폴더의 실제 이름(맥이 / 를 : 로 · 끝 번호 · 띄어쓰기)", () => {
    expect(creditFromFileName("BTS-ARIRANG사진 = 빅히트 뮤직:넷플릭스.jpg")).toBe("빅히트 뮤직/넷플릭스");
    expect(creditFromFileName("사진=YoutubeRESCENE 리센느01.png")).toBe("YoutubeRESCENE 리센느");
    expect(creditFromFileName(NFD("사진=YoutubeRESCENE 리센느02.png"))).toBe("YoutubeRESCENE 리센느"); // 맥의 자모 분리 이름
    expect(creditFromFileName("사진 = 팬페이지 A (2).jpg")).toBe("팬페이지 A");
    expect(creditFromFileName("사진=Mnet 2024.jpg")).toBe("Mnet 2024"); // 네 자리 숫자는 번호가 아니다
    expect(creditFromFileName("사진=.jpg")).toBeNull();
    expect(creditFromFileName("RESCENE 리센느-rescene_official-01.jpg")).toBeNull();
  });
  it("출처.txt — BOM · 빈 줄을 건너뛴 첫 줄", () => {
    expect(creditFor({ file: "x.jpg", sourcesTxt: "\uFEFF\n\n  인스타 @fanpage  \n둘째 줄", csvRow: null })).toEqual({ from: "txt", credit: "인스타 @fanpage" });
  });
});

describe("planFolder — 출처 글 사진", () => {
  it("파일 이름 · 출처.txt 로 올리고 csv 라이선스는 묻지 않는다 · avif 도 읽는다", () => {
    const p = planFolder({ category: "kpop", keyword: "카리나", rows: [], files: ["사진=팬 A01.jpg", "b.avif", "c.png"], sourcesTxt: "폴더 출처" });
    expect(p.upload.map((u: { file: string; from: string; credit?: string }) => [u.file, u.from, u.credit])).toEqual([
      ["b.avif", "txt", "폴더 출처"],
      ["c.png", "txt", "폴더 출처"],
      ["사진=팬 A01.jpg", "file", "팬 A"],
    ]);
  });
  it("출처.txt 가 없고 파일 이름에도 없으면 출처 빈칸으로 올린다", () => {
    const p = planFolder({ category: "kpop", keyword: "카리나", rows: [], files: ["a.jpg"] });
    expect(p.upload).toEqual([{ file: "a.jpg", diskFile: "a.jpg", from: "none", credit: "" }]);
    expect(p.noCredit).toEqual(["a.jpg"]);
  });
  it("영어 'Photo=' 파일 이름도 출처 글로 읽는다(대소문자 상관없음)", () => {
    expect(creditFromFileName("이즈나 izna-Photo=WAKERONE01.jpg")).toBe("WAKERONE");
    expect(creditFromFileName("x-photo = Mnet.jpg")).toBe("Mnet");
    expect(creditFromFileName("Photograph.jpg")).toBeNull();
  });
});

describe("listPhotoFolders — 겹친 폴더 · 건너뛸 폴더 · 맥 이름", () => {
  const tree = {
    files: [],
    dirs: {
      chart: { files: ["a.jpg", "_sources.csv"], dirs: { _d: { files: ["x.jpg"], dirs: {} } } },
      [NFD("카리나")]: { files: ["k.jpg"], dirs: { "마크 리(nct)": { files: ["m.jpg"], dirs: {} } } },
      "라이징스타2027": { files: [], dirs: { "유사랑_이즈나": { files: ["y.jpg"], dirs: {} } } },
      "베스티 커버댄스대회": { files: ["Instagram.html"], dirs: { Instagram_files: { files: ["z.jpg"], dirs: {} } } },
      ".hidden": { files: ["h.jpg"], dirs: {} },
    },
  };
  it("그림이 있는 폴더만 · 폴더 길은 / 로 · 이름은 표준 한글로", () => {
    const got = listPhotoFolders(tree).map((f: { keyword: string; files: string[] }) => [f.keyword, f.files]);
    expect(got).toEqual([
      ["chart", ["a.jpg", "_sources.csv"]],
      ["라이징스타2027/유사랑_이즈나", ["y.jpg"]],
      ["카리나", ["k.jpg"]],
      ["카리나/마크 리(nct)", ["m.jpg"]],
    ]);
    expect(got[2][0]).toBe(nfc(NFD("카리나")));
  });
  it("분야 폴더 바로 아래 사진은 그 분야 이름 폴더로 받는다(대표 2026-12-21)", () => {
    const got = listCategoryFolders("kpop", { files: ["r.jpg", "note.txt", "출처.txt"], dirs: { chart: { files: ["a.jpg"], dirs: {} } } });
    expect(got.map((f: { keyword: string; dir: string }) => [f.keyword, f.dir])).toEqual([
      ["kpop", ""],
      ["chart", "chart"],
    ]);
    expect(listCategoryFolders("creator", { files: ["x.txt"], dirs: {} })).toEqual([]);
    expect(photoIdOf("kpop", "kpop", "r.jpg")).toBe("kpop_kpop_r");
  });
  it("건너뛸 폴더 — 점 · _d · _t · *_files", () => {
    for (const n of [".git", "_d", "_t", "Instagram_files"]) expect(isSkippedDir(n)).toBe(true);
    for (const n of ["chart", "유사랑_이즈나", "BTS 'ARIRANG'"]) expect(isSkippedDir(n)).toBe(false);
  });
});

describe("photoIdOf · photoDocFrom — 겹친 폴더 · 출처 글", () => {
  it("21개 폴더 id 는 그대로 · 겹친 폴더는 / → ~ · 공용 모듈과 같다", () => {
    expect(photoIdOf("kpop", "chart", "a.jpg")).toBe("kpop_chart_a");
    expect(photoIdOf("kpop", "라이징스타2027/유사랑_이즈나", "x.jpg")).toBe("kpop_라이징스타2027~유사랑_이즈나_x");
    expect(photoIdOf("kpop", "라이징스타2027/유사랑_이즈나", "x.jpg")).toBe(defaultPhotoId("kpop", "라이징스타2027/유사랑_이즈나", "x.jpg"));
  });
  it("출처 글 사진 기록 — credit 칸 · 라이선스 칸은 빈 글 · 공용 모듈이 '사진: {출처}'로 읽는다", () => {
    const d = photoDocFrom({ category: "kpop", keyword: "카리나", file: "사진=팬 A01.jpg", credit: "팬 A", url: "https://s/d.jpg", thumbUrl: "https://s/t.jpg", originalPath: "news-default/kpop/카리나/사진=팬 A01.jpg" });
    expect(d).toMatchObject({ photoId: "kpop_카리나_사진=팬 A01", credit: "팬 A", licenseName: "", author: "", license: "" });
    const a = toArticlePhoto(d as DefaultPhotoDoc);
    expect(a).toMatchObject({ kind: "folder", credit: "팬 A", isDefault: false });
  });
  it("출처 빈칸 사진 기록 — credit 빈 글 · 공용 모듈은 안내 글 없이 · 출처 빈칸으로 읽는다", () => {
    const d = photoDocFrom({ category: "kpop", keyword: "카리나", file: "a.jpg", credit: "", url: "https://s/d.jpg", thumbUrl: "https://s/t.jpg", originalPath: "news-default/kpop/카리나/a.jpg" });
    expect(d).toMatchObject({ credit: "", licenseName: "", author: "" });
    expect(toArticlePhoto(d as DefaultPhotoDoc)).toMatchObject({ kind: "folder", credit: "", isDefault: false });
  });
});

describe("summarize — 출처가 어디서 왔나", () => {
  it("폴더 | 올릴 것 | 파일 이름 | 출처.txt | csv | 출처 없음 | 건너뜀 열", () => {
    const text = summarize([
      planFolder({ category: "kpop", keyword: "카리나", rows: [], files: ["사진=팬 A.jpg", "b.jpg", "c.jpg"], sourcesTxt: null }),
      planFolder({ category: "kpop", keyword: "chart", rows: [row("a.jpg")], files: ["a.jpg"] }),
    ]);
    expect(text).toContain("폴더 | 올릴 것 | 파일 이름 | 출처.txt | csv | 출처 빈칸 | 건너뜀(파일 없음) | 보고");
    expect(text).toContain("kpop/카리나 | 3 | 1 | 0 | 0 | 2 | 0 |");
    expect(text).toContain("kpop/chart | 1 | 0 | 0 | 1 | 0 | 0 |");
    expect(text).toContain("출처 빈칸: b.jpg, c.jpg");
    expect(text).toContain("합계 올릴 것: 4 · 출처 빈칸: 2");
  });
});

describe("planTakedown — 새 폴더 사진 · 본문 사진(D-166 · D-167)", () => {
  const kw = "라이징스타2027/유사랑_이즈나";
  const cd = (n: string) =>
    photoDocFrom({ category: "kpop", keyword: kw, file: `${n}.jpg`, credit: "팬 A", url: `https://s/${n}.jpg`, thumbUrl: `https://s/${n}_t.jpg`, originalPath: `news-default/kpop/${kw}/${n}.jpg` }) as DefaultPhotoDoc;
  const id = (n: string) => photoIdOf("kpop", kw, `${n}.jpg`);
  const body = (p: unknown) => {
    const b = (l: string) => [{ type: "lead", text: l }, { type: "photo", photo: p }, { type: "closer", text: l }];
    return { ko: b("ko"), en: b("en"), es: b("es") };
  };
  it("파일 자리는 기록의 폴더(겹친 폴더) · 원본 앞머리", () => {
    const p = planTakedown({ photoId: id("y1"), photos: [cd("y1")], articles: [], revisions: [] });
    expect(p.paths).toEqual([`news-default/kpop/${kw}/y1.jpg`, `news-default/kpop/${kw}/_d/${id("y1")}.jpg`, `news-default/kpop/${kw}/_t/${id("y1")}.jpg`]);
    expect(p.originalPrefix).toBe(`news-default/kpop/${kw}/y1.`);
  });
  it("본문 사진 — 같은 폴더 다른 사진이 있으면 세 판 모두 그것으로 · 첫 사진 칸은 건드리지 않는다", () => {
    const p = planTakedown({ photoId: id("y1"), photos: [cd("y1"), cd("y2")], articles: [{ slug: "s1", category: "kpop", body: body(toArticlePhoto(cd("y1"))) }], revisions: [] });
    expect(p.articles).toHaveLength(1);
    expect(p.articles[0]).not.toHaveProperty("photo");
    for (const l of ["ko", "en", "es"]) expect(p.articles[0].body[l][1]).toEqual({ type: "photo", photo: toArticlePhoto(cd("y2")) });
  });
  it("본문 사진 — 같은 폴더에 남는 사진이 없으면 그 조각을 뺀다(default 로 바꾸지 않는다)", () => {
    const p = planTakedown({ photoId: id("y1"), photos: [cd("y1")], articles: [], revisions: [{ slug: "s2", body: body(toArticlePhoto(cd("y1"))) }] });
    for (const l of ["ko", "en", "es"]) expect(p.revisions[0].body[l].map((b: { type: string }) => b.type)).toEqual(["lead", "closer"]);
  });
  it("기록이 이미 지워졌고 폴더 이름에 '_'가 있어도 — 본문 사진은 사진 칸의 폴더로 같은 폴더 다른 사진을 찾는다", () => {
    const p = planTakedown({ photoId: id("y1"), photos: [cd("y2")], articles: [{ slug: "s4", category: "kpop", body: body(toArticlePhoto(cd("y1"))) }], revisions: [] });
    expect(p.found).toBe(false);
    for (const l of ["ko", "en", "es"]) expect(p.articles[0].body[l][1].photo).toEqual(toArticlePhoto(cd("y2")));
  });
  it("첫 사진과 본문 사진을 함께 쓰면 둘 다 바꾼다", () => {
    const a = { slug: "s3", category: "kpop", photoKeyword: "chart", photo: toArticlePhoto(cd("y1")), body: body(toArticlePhoto(cd("y1"))) };
    const p = planTakedown({ photoId: id("y1"), photos: [cd("y1"), cd("y2")], articles: [a], revisions: [] });
    expect(p.articles[0].photo).toEqual(toArticlePhoto(cd("y2")));
    expect(p.articles[0].body.ko[1].photo).toEqual(toArticlePhoto(cd("y2")));
  });
});
