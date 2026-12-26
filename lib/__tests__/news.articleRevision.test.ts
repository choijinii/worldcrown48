/**
 * PRESS-1 PR 3 — 고친 판 · [다시 발행] 판단(lib/news/articleRevision.ts · 설계 5-3a).
 */
import { describe, expect, it } from "vitest";
import {
  REVISION_CHECK_FIELDS,
  REVISION_FIELDS,
  formatRevisedAt,
  hasRevision,
  hasTextRevision,
  republishPlan,
  revisionSavePlan,
  revisionWorkDoc,
} from "@/lib/news/articleRevision";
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
  it("고친 판에 실리는 칸 — 사진 · 제목 · 부제 · 본문(NEWS-7 ③ · D-133 남은 몫)", () => {
    expect(REVISION_FIELDS).toEqual(["photo", "title", "subhead", "body"]);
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
  it("빨강이 남았거나 · 검사 전이면 blocked · 노랑은 막지 않는다(NEWS-10 · D-168)", () => {
    expect(republishPlan(published({ checkBlocked: true }), { photo: folderPhoto })).toEqual({ outcome: "blocked" });
    expect(republishPlan(published({ proofBlocked: true }), { photo: folderPhoto }).outcome).toBe("republish");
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

// ── NEWS-7 ③ — 발행된 기사의 글 · 그림 고친 판 ──────────────────────────────
const L = (ko: string, en = `${ko}-en`, es = `${ko}-es`) => ({ ko, en, es });
const B = (t: string) => ({ ko: [{ type: "lead", text: t }], en: [{ type: "lead", text: `${t}-en` }], es: [{ type: "lead", text: `${t}-es` }] });
const live = (over: Record<string, unknown> = {}) =>
  published({ title: L("옛 제목"), subhead: L("옛 부제"), body: B("옛 리드"), checkWarnings: [], checkedText: { title: L("옛 제목"), subhead: L("옛 부제"), body: B("옛 리드") }, proofItems: [], ...over });
const newText = { title: L("새 제목"), subhead: L("옛 부제"), body: B("옛 리드") };

describe("hasTextRevision · revisionWorkDoc", () => {
  it("제목 · 부제 · 본문 중 하나라도 있으면 글 고친 판", () => {
    expect(hasTextRevision({ title: L("x") })).toBe(true);
    expect(hasTextRevision({ photo: folderPhoto })).toBe(false);
    expect(hasTextRevision(null)).toBe(false);
  });
  it("검사할 문서 = 지면 기사 위에 고친 판의 글 · 검사 칸을 얹은 것", () => {
    const w = revisionWorkDoc(live(), { title: L("새 제목"), checkBlocked: true, photo: folderPhoto });
    expect(w.title).toEqual(L("새 제목"));
    expect(w.body).toEqual(B("옛 리드"));
    expect(w.checkBlocked).toBe(true);
    expect(w.status).toBe("published");
    // 대표 2026-12-21 — 고친 판 사진도 얹는다(첫 사진 출처 빨강이 지금 보일 사진을 본다 · 쓰는 곳은 검사 칸만 적는다).
    expect(w.photo).toEqual(folderPhoto);
  });
  it("검사 칸 목록", () => {
    expect(REVISION_CHECK_FIELDS).toEqual([
      "checkWarnings", "checkedText", "checkBlocked", "clearedWarnings",
      "proofItems", "proofCheckedText", "proofKept", "proofBlocked", "proofStatus", "figureAuto", "translatedKo",
    ]);
  });
});

describe("revisionSavePlan — 발행된 기사의 [저장]", () => {
  it("발행된 기사가 아니면 not-published", () => {
    expect(revisionSavePlan({ status: "draft" }, newText)).toEqual({ outcome: "not-published" });
  });
  it("지면과 다르면 글 세 칸을 고친 판에 적는다", () => {
    expect(revisionSavePlan(live(), newText)).toEqual({ outcome: "set", text: newText });
  });
  it("지면과 같아지면(되돌림) 고친 판의 글 · 검사 칸을 지운다", () => {
    expect(revisionSavePlan(live(), { title: L("옛 제목"), subhead: L("옛 부제"), body: B("옛 리드") })).toEqual({ outcome: "clear" });
  });
});

describe("republishPlan — 글 고친 판", () => {
  const checked = (over: Record<string, unknown> = {}) => ({ ...newText, checkedText: newText, checkWarnings: [], checkBlocked: false, proofBlocked: false, proofItems: [], ...over });
  it("고친 판의 빨강 0 · 노랑 끝이면 글과 검사 칸을 지면으로 옮긴다(지면 기사 검사 칸이 아니라 고친 판 것을 본다)", () => {
    const plan = republishPlan(live({ checkBlocked: true }), checked({ figureAuto: { en: ["x"], es: [] } }));
    expect(plan).toMatchObject({ outcome: "republish", replacedPhoto: null });
    if (plan.outcome !== "republish") throw new Error();
    expect(plan.patch).toMatchObject({ ...newText, checkedText: newText, checkBlocked: false, proofBlocked: false, figureAuto: { en: ["x"], es: [] } });
  });
  it("고친 판에 빨강이 남았거나 검사 전이면 blocked · 노랑이 열려도 다시 발행(NEWS-10)", () => {
    expect(republishPlan(live(), checked({ checkBlocked: true }))).toEqual({ outcome: "blocked" });
    expect(republishPlan(live(), checked({ proofBlocked: true })).outcome).toBe("republish");
    // 검사한 글이 지금 글과 다름(저장 직후 · 다시 검사 전)
    expect(republishPlan(live(), checked({ checkedText: { ...newText, title: L("더 옛 글") } }))).toEqual({ outcome: "blocked" });
  });
  it("사진과 글을 함께 고쳤으면 둘 다 옮긴다", () => {
    const plan = republishPlan(live(), { ...checked(), photo: folderPhoto });
    expect(plan).toMatchObject({ outcome: "republish", patch: { photo: folderPhoto, title: L("새 제목") } });
  });
});

describe("대표 2026-12-21 — 첫 사진 출처 빈칸이면 [다시 발행] 막힘", () => {
  const ccPhoto = { url: "https://s/a.jpg", author: "P", licenseName: "CC BY 2.0", licenseUrl: "", sourcePageUrl: "", isDefault: true, kind: "folder" };
  const blank = { url: "https://s/z.jpg", author: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, kind: "folder", credit: "" };
  const pub = { status: "published", checkBlocked: false, title: { ko: "t", en: "t", es: "t" }, subhead: { ko: "", en: "", es: "" }, body: { ko: [], en: [], es: [] } };
  it("사진만 고친 고친 판의 사진이 출처 빈칸 → blocked · 채우면 옮김", () => {
    expect(republishPlan({ ...pub, photo: ccPhoto }, { photo: blank }).outcome).toBe("blocked");
    expect(republishPlan({ ...pub, photo: ccPhoto }, { photo: { ...blank, credit: "팬 A" } }).outcome).toBe("republish");
  });
  it("글만 고친 고친 판 — 지면 사진이 출처 빈칸이면 blocked", () => {
    const text = { title: pub.title, subhead: pub.subhead, body: pub.body, checkBlocked: false, checkedText: { title: pub.title, subhead: pub.subhead, body: pub.body } };
    expect(republishPlan({ ...pub, photo: blank }, text).outcome).toBe("blocked");
    expect(republishPlan({ ...pub, photo: ccPhoto }, text).outcome).toBe("republish");
  });
  it("고친 판 사진을 뺐으면(null) 막지 않는다", () => {
    expect(republishPlan({ ...pub, photo: blank }, { photo: null }).outcome).toBe("republish");
  });
  it("고친 판 작업본(revisionWorkDoc)은 고친 판 사진을 얹는다 — 검사가 지금 보일 사진을 본다", () => {
    expect(revisionWorkDoc({ ...pub, photo: ccPhoto }, { photo: blank }).photo).toEqual(blank);
    expect(revisionWorkDoc({ ...pub, photo: ccPhoto }, { title: pub.title }).photo).toEqual(ccPhoto);
  });
});
