/**
 * PRESS-1 PR 3 — 고친 판 · [다시 발행] 판단(lib/news/articleRevision.ts · 설계 5-3a).
 */
import { describe, expect, it } from "vitest";
import { REVISION_FIELDS, formatRevisedAt, hasRevision, republishPlan } from "@/lib/news/articleRevision";
import { uploadedArticlePhoto } from "@/lib/news/articlePhoto";
import type { ArticlePhoto } from "@/lib/news/articleDoc";

const folderPhoto: ArticlePhoto = {
  url: "https://img.test/a.jpg",
  author: "A",
  licenseName: "CC BY 2.0",
  licenseUrl: "https://l",
  sourcePageUrl: "https://s",
  isDefault: true,
  kind: "folder",
  photoId: "kpop_concert_a",
  keyword: "concert",
};
const upload = (n: string) => uploadedArticlePhoto({ url: `https://img.test/${n}.jpg`, thumbUrl: `https://img.test/${n}_600.jpg`, credit: "연합뉴스", storagePath: `news-photos/articles/s/${n}.jpg` });

const published = (over: Record<string, unknown> = {}) => ({ status: "published", checkBlocked: false, proofBlocked: false, ...over });

describe("hasRevision", () => {
  it("고친 판에 실리는 칸은 지금 photo 하나", () => {
    expect(REVISION_FIELDS).toEqual(["photo"]);
  });
  it("칸이 있으면(값이 null 이어도) 고친 판이 있다", () => {
    expect(hasRevision({ photo: folderPhoto })).toBe(true);
    expect(hasRevision({ photo: null })).toBe(true);
    expect(hasRevision({ slug: "s", updatedAt: 1 })).toBe(false);
    expect(hasRevision(null)).toBe(false);
  });
});

describe("republishPlan", () => {
  it("발행된 기사가 아니면 not-published", () => {
    expect(republishPlan({ status: "draft" }, { photo: folderPhoto })).toEqual({ outcome: "not-published" });
    expect(republishPlan(null, { photo: folderPhoto })).toEqual({ outcome: "not-published" });
  });
  it("고친 판이 없으면 nothing", () => {
    expect(republishPlan(published(), null)).toEqual({ outcome: "nothing" });
    expect(republishPlan(published(), { slug: "s" })).toEqual({ outcome: "nothing" });
  });
  it("빨강이 남았거나 · 노랑 처리가 안 끝났거나 · 검사 전이면 blocked", () => {
    expect(republishPlan(published({ checkBlocked: true }), { photo: folderPhoto })).toEqual({ outcome: "blocked" });
    expect(republishPlan(published({ proofBlocked: true }), { photo: folderPhoto })).toEqual({ outcome: "blocked" });
    expect(republishPlan({ status: "published" }, { photo: folderPhoto })).toEqual({ outcome: "blocked" });
  });
  it("통과면 고친 판의 칸을 옮긴다", () => {
    expect(republishPlan(published(), { slug: "s", updatedAt: 1, photo: folderPhoto })).toEqual({
      outcome: "republish",
      patch: { photo: folderPhoto },
      replacedPhoto: null,
    });
  });
  it("밀려난 옛 사진이 직접 넣은 사진이면 지울 것으로 알려 준다", () => {
    const old = upload("old");
    expect(republishPlan(published({ photo: old }), { photo: folderPhoto })).toMatchObject({ outcome: "republish", replacedPhoto: old });
    expect(republishPlan(published({ photo: old }), { photo: null })).toMatchObject({ outcome: "republish", patch: { photo: null }, replacedPhoto: old });
  });
  it("옛 사진이 폴더 사진이면 지울 것이 없다", () => {
    expect(republishPlan(published({ photo: folderPhoto }), { photo: upload("new") })).toMatchObject({ outcome: "republish", replacedPhoto: null });
  });
  it("지면과 고친 판이 같은 파일이면 지우지 않는다", () => {
    const same = upload("same");
    expect(republishPlan(published({ photo: same }), { photo: { ...same } })).toMatchObject({ outcome: "republish", replacedPhoto: null });
  });
});

describe("formatRevisedAt", () => {
  it("한국 시각 · 세 언어 같은 모양", () => {
    expect(formatRevisedAt(Date.UTC(2026, 11, 8, 5, 30))).toBe("2026-12-08 14:30 KST");
    expect(formatRevisedAt(Date.UTC(2026, 11, 8, 15, 5))).toBe("2026-12-09 00:05 KST");
  });
});
