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
  const base = { category: "kpop", keyword: "concert", allowedKeywords: ALLOWED_KEYWORDS.kpop };
  it("csv 에 있고 파일도 있으면 올린다", () => {
    const p = planFolder({ ...base, rows: [row("a.jpg"), row("b.png")], files: ["a.jpg", "b.png"] });
    expect(p.upload.map((u: { file: string }) => u.file)).toEqual(["a.jpg", "b.png"]);
    expect(p).toMatchObject({ skippedNoFile: 0, noCsvRow: [], badLicense: [], badKeyword: false });
  });
  it("csv 에 있는데 파일이 없으면(대표가 버린 그림) 건너뛴다", () => {
    const p = planFolder({ ...base, rows: [row("a.jpg"), row("gone.jpg")], files: ["a.jpg"] });
    expect(p.upload).toHaveLength(1);
    expect(p.skippedNoFile).toBe(1);
  });
  it("파일은 있는데 csv 줄이 없으면 올리지 않고 보고한다 · 그림이 아닌 파일은 무시", () => {
    const p = planFolder({ ...base, rows: [row("a.jpg")], files: ["a.jpg", "stray.jpg", "_sources.csv", ".DS_Store", "note.txt"] });
    expect(p.upload).toHaveLength(1);
    expect(p.noCsvRow).toEqual(["stray.jpg"]);
  });
  it("허락 밖 라이선스는 올리지 않고 보고한다", () => {
    const p = planFolder({ ...base, rows: [row("a.jpg"), row("nc.jpg", { license: "by-nc" })], files: ["a.jpg", "nc.jpg"] });
    expect(p.upload.map((u: { file: string }) => u.file)).toEqual(["a.jpg"]);
    expect(p.badLicense).toEqual(["nc.jpg"]);
  });
  it("키워드 목록에 없는 폴더는 통째로 올리지 않는다", () => {
    const p = planFolder({ ...base, keyword: "random", rows: [row("a.jpg")], files: ["a.jpg"] });
    expect(p.badKeyword).toBe(true);
    expect(p.upload).toEqual([]);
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
      { category: "kpop", keyword: "concert", upload: [{ file: "a.jpg" }], skippedNoFile: 2, noCsvRow: ["stray.jpg"], badLicense: [], badKeyword: false },
      { category: "creator", keyword: "cover", upload: [], skippedNoFile: 5, noCsvRow: [], badLicense: [], badKeyword: false },
    ]);
    expect(text).toContain("kpop/concert");
    expect(text).toContain("stray.jpg");
    expect(text).toContain("creator/cover");
    expect(text).toMatch(/합계\D+1/);
  });
});

describe("빼는 사진 목록 — 대표가 빼라고 한 사진은 csv 줄이 있어도 올리지 않는다", () => {
  it("planFolder 는 exclude 에 든 파일을 올릴 것에서 빼고 excluded 에 적는다", () => {
    const p = planFolder({ category: "creator", keyword: "youtube", rows: [row("logo.jpg"), row("ok.jpg")], files: ["logo.jpg", "ok.jpg"], allowedKeywords: ["youtube"], exclude: ["logo.jpg"] });
    expect(p.upload.map((u: { file: string }) => u.file)).toEqual(["ok.jpg"]);
    expect(p.excluded).toEqual(["logo.jpg"]);
    expect(p.noCsvRow).toEqual([]);
  });
  it("요약에 '대표가 뺌' 으로 보인다", () => {
    const p = planFolder({ category: "creator", keyword: "youtube", rows: [row("logo.jpg")], files: ["logo.jpg"], allowedKeywords: ["youtube"], exclude: ["logo.jpg"] });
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
