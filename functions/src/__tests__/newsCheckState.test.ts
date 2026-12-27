/**
 * NEWS-2 · 결정 J — 경고가 남은 초안은 발행하지 못한다 · 저장 때 서버가 다시 검사 · [경고 풀기].
 * 순수 판단(newsCheckState): 다시 검사할 때 문서에 적을 칸 · 경고 풀기 계획.
 */
import { describe, expect, it } from "vitest";
import { checkPatchFor, planClearWarnings, recheckPatch, warningKey } from "../core/newsCheckState";
import type { ArticleBlock } from "../_news/articleDoc";

const body = (text: string): ArticleBlock[] => [{ type: "lead", text }];
const L = (ko: string, en = "fans", es = "fans") => ({ ko, en, es });
const doc = (koLead: string, extra: Record<string, unknown> = {}) => ({
  status: "draft",
  title: L("제목"),
  subhead: L(""),
  body: { ko: body(koLead), en: body("fans"), es: body("fans") },
  ...extra,
});

describe("recheckPatch — 저장 뒤 다시 검사", () => {
  it("처음(checkedText 없음) — 경고 · 검사한 글 · 잠금 여부를 적는다", () => {
    const p = recheckPatch(doc("애정 전쟁의 시작"));
    expect(p).not.toBeNull();
    expect(p!.checkWarnings).toEqual([{ rule: "forbidden_word", lang: "ko", field: "body.0", match: "전쟁" }]);
    expect(p!.checkBlocked).toBe(true);
    expect(p!.checkedText).toEqual({ title: L("제목"), subhead: L(""), body: { ko: body("애정 전쟁의 시작"), en: body("fans"), es: body("fans") } });
  });

  it("글이 검사한 글과 같으면 아무것도 쓰지 않는다(조회 수 같은 다른 칸 저장 · 자기 쓰기)", () => {
    const first = recheckPatch(doc("설렘의 시작"))!;
    expect(first.checkBlocked).toBe(false);
    expect(recheckPatch(doc("설렘의 시작", { ...first, views: 9 }))).toBeNull();
  });

  it("글을 고치면 다시 검사 — 경고가 사라지면 풀린다", () => {
    const first = recheckPatch(doc("애정 전쟁"))!;
    const p = recheckPatch(doc("애정이 모이는 자리", first));
    expect(p!.checkWarnings).toEqual([]);
    expect(p!.checkBlocked).toBe(false);
  });

  it("이미 푼 같은 경고로는 다시 잠그지 않는다 · 새 경고는 다시 잠근다", () => {
    const first = recheckPatch(doc("애정 전쟁"))!;
    const cleared = [{ ...first.checkWarnings[0], by: "op", at: 1 }];
    // 같은 경고(전쟁) + 다른 글 고침 → 잠기지 않음
    const same = recheckPatch(doc("애정 전쟁 !", { ...first, clearedWarnings: cleared }))!;
    expect(same.checkWarnings.map(warningKey)).toEqual(["forbidden_word|ko|body.0|전쟁"]);
    expect(same.checkBlocked).toBe(false);
    // 새 경고(투표) → 다시 잠김
    const added = recheckPatch(doc("애정 전쟁과 투표", { ...first, clearedWarnings: cleared }))!;
    expect(added.checkBlocked).toBe(true);
  });

  it("발행된 기사도 다시 검사해 경고만 적는다(상태는 건드리지 않는다)", () => {
    const p = recheckPatch(doc("애정 전쟁", { status: "published" }))!;
    expect(p.checkBlocked).toBe(true);
    expect(p).not.toHaveProperty("status");
  });
});

describe("planClearWarnings — [경고 풀기]", () => {
  const checked = (lead: string) => {
    const d = doc(lead);
    return { ...d, ...recheckPatch(d)! };
  };

  it("지금 경고를 모두 풀림으로 적는다(누가 · 언제) · 잠금 해제 · 기록에 남길 경고", () => {
    const r = planClearWarnings(checked("애정 전쟁과 투표"), "op-uid", 1000);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.cleared.map(warningKey)).toEqual(["forbidden_word|ko|body.0|전쟁", "forbidden_word|ko|body.0|투표"]);
    expect(r.patch.checkBlocked).toBe(false);
    expect(r.patch.clearedWarnings).toEqual(r.cleared.map((w) => ({ ...w, by: "op-uid", at: 1000 })));
  });

  it("이미 푼 경고는 다시 적지 않는다(기록에 남지 않음)", () => {
    const first = planClearWarnings(checked("애정 전쟁"), "a", 1);
    if (!first.ok) throw new Error("x");
    const again = planClearWarnings({ ...checked("애정 전쟁"), ...first.patch }, "b", 2);
    expect(again.ok && again.cleared).toEqual([]);
    expect(again.ok && again.patch.clearedWarnings).toHaveLength(1);
  });

  it("글을 고친 뒤 아직 다시 검사하지 않았으면 거절(check-pending) — 본 적 없는 경고를 풀지 않게", () => {
    const d = { ...checked("애정 전쟁"), body: { ko: body("새 글 투표"), en: body("fans"), es: body("fans") } };
    expect(planClearWarnings(d, "op", 1)).toEqual({ ok: false, code: "check-pending" });
  });

  it("문서가 없으면 not-found", () => {
    expect(planClearWarnings(undefined, "op", 1)).toEqual({ ok: false, code: "not-found" });
  });
});

// ── NEWS-11 — 본문 사진 빨강 rule "photo"(원장 D-167) · [경고 풀기]로 풀리지 않는다 ──
import { PHOTO_WARNING_MATCH, bodyFolderPhotoIds, checkBodyPhotos, checkFirstPhoto } from "../core/newsCheck";

const SLUG = "20261218-abcdef";
const st = (path: string) => `https://firebasestorage.googleapis.com/v0/b/worldcrown48.firebasestorage.app/o/${encodeURIComponent(path)}?alt=media&v=1`;
const folderCc = { url: st("news-default/kpop/chart/_d/kpop_chart_a.jpg"), author: "A", licenseName: "CC BY 2.0", licenseUrl: "", sourcePageUrl: "", isDefault: true, kind: "folder", photoId: "kpop_chart_a", keyword: "chart" };
const folderCredit = { url: st("news-default/kpop/라이징스타2027/유사랑_이즈나/_d/x.jpg"), author: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, kind: "folder", photoId: "kpop_라이징스타2027~유사랑_이즈나_x", credit: "팬페이지 A" };
const upload = { url: st(`news-photos/articles/${SLUG}/1.jpg`), author: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, kind: "upload", credit: "연합뉴스", storagePath: `news-photos/articles/${SLUG}/1.jpg` };
const withPhoto = (photo: Record<string, unknown>) => {
  const b = (lead: string, close: string) => [{ type: "lead", text: lead }, { type: "photo", photo }, { type: "closer", text: close }] as unknown as ArticleBlock[];
  return { ko: b("첫 문장", "끝 문장"), en: b("first", "last"), es: b("primera", "final") };
};

describe("checkBodyPhotos — 출처 빈칸 · 우리 Storage 밖 · 내린 사진", () => {
  it("정상 세 가지(폴더 CC · 폴더 출처 글 · 이 기사 자리 직접 넣기) → 0", () => {
    for (const p of [folderCc, folderCredit, upload]) expect(checkBodyPhotos({ slug: SLUG, body: withPhoto(p) }, new Set())).toEqual([]);
  });
  it("출처 빈칸 — 판마다 빨강 한 줄 · field body.1 · match = 출처 칸 이름", () => {
    for (const p of [{ ...folderCc, licenseName: "" }, { ...folderCredit, credit: " " }, { ...upload, credit: "" }]) {
      const w = checkBodyPhotos({ slug: SLUG, body: withPhoto(p) }, new Set());
      expect(w).toEqual(["ko", "en", "es"].map((lang) => ({ rule: "photo", lang, field: "body.1", match: PHOTO_WARNING_MATCH })));
    }
    expect(PHOTO_WARNING_MATCH).toBe("사진 출처 (작가 · 사이트)");
  });
  it("다른 기사 자리 · 바깥 주소 · 내린 폴더 사진 → 빨강", () => {
    expect(checkBodyPhotos({ slug: SLUG, body: withPhoto({ ...upload, url: st("news-photos/articles/20261201-zzzzzz/1.jpg") }) }, new Set())).toHaveLength(3);
    expect(checkBodyPhotos({ slug: SLUG, body: withPhoto({ ...upload, url: "https://example.com/a.jpg" }) }, new Set())).toHaveLength(3);
    expect(checkBodyPhotos({ slug: SLUG, body: withPhoto(folderCc) }, new Set(["kpop_chart_a"]))).toHaveLength(3);
  });
  it("bodyFolderPhotoIds — 세 판의 폴더 사진 id(겹침 없이)", () => {
    expect(bodyFolderPhotoIds(withPhoto(folderCc))).toEqual(["kpop_chart_a"]);
    expect(bodyFolderPhotoIds(withPhoto(upload))).toEqual([]);
  });
});

describe("recheckPatch · planClearWarnings — 사진 빨강은 풀리지 않는다", () => {
  const photoDoc = (photo: Record<string, unknown>) => ({ slug: SLUG, status: "draft", title: L("제목", "title", "título"), subhead: L("", "", ""), body: withPhoto(photo) });
  it("출처 빈 사진이 있으면 잠김 · 내린 사진 id 를 넘기면 잠김", () => {
    expect(recheckPatch(photoDoc({ ...upload, credit: "" }))!.checkBlocked).toBe(true);
    expect(recheckPatch(photoDoc(folderCc))!.checkWarnings).toEqual([]);
    expect(recheckPatch(photoDoc(folderCc))!.checkBlocked).toBe(false);
    expect(recheckPatch(photoDoc(folderCc), new Set(["kpop_chart_a"]))!.checkBlocked).toBe(true);
  });
  it("[경고 풀기]를 해도 사진 빨강은 풀린 목록에 들지 않고 잠김 그대로", () => {
    const d = photoDoc({ ...upload, credit: "" });
    const p = recheckPatch(d)!;
    const plan = planClearWarnings({ ...d, ...p }, "admin", 1);
    expect(plan.ok).toBe(true);
    if (plan.ok) {
      expect(plan.cleared).toEqual([]);
      expect(plan.patch.checkBlocked).toBe(true);
    }
  });
  it("이미 풀린 목록에 같은 사진 경고가 있어도 잠김(옛 기록으로 풀리지 않게)", () => {
    const d = photoDoc({ ...upload, credit: "" });
    const w = { rule: "photo", lang: "ko", field: "body.1", match: PHOTO_WARNING_MATCH, by: "x", at: 1 };
    expect(recheckPatch({ ...d, clearedWarnings: [w] })!.checkBlocked).toBe(true);
  });
});

describe("NEWS-10 — 저장 뒤 빨강은 한국어 판만(koOnly) · 검사한 글은 세 판 그대로", () => {
  const stale = (extra: Record<string, unknown> = {}) => ({
    ...doc("설렘의 시작 812점"),
    body: { ko: body("설렘의 시작 812점"), en: body("old translation 700"), es: body("vieja 700") },
    ...extra,
  });
  it("옛 번역의 숫자 불일치는 잠그지 않는다 · checkedText 는 세 판 전체", () => {
    const p = recheckPatch(stale(), undefined, { koOnly: true })!;
    expect(p.checkWarnings).toEqual([]);
    expect(p.checkBlocked).toBe(false);
    expect(p.checkedText.body.en).toEqual(body("old translation 700"));
  });
  it("한 번 검사한 글은 다시 쓰지 않는다(트리거 되풀이 없음)", () => {
    const first = recheckPatch(stale(), undefined, { koOnly: true })!;
    expect(recheckPatch(stale(first as unknown as Record<string, unknown>), undefined, { koOnly: true })).toBeNull();
  });
  it("koOnly 없이(발행 때)는 세 판을 맞댄다", () => {
    expect(recheckPatch(stale())!.checkWarnings.some((w) => w.rule === "lang_mismatch")).toBe(true);
  });
  it("한국어 판의 빨강은 그대로 잡는다", () => {
    const p = recheckPatch(stale({ body: { ko: body("애정 전쟁"), en: [], es: [] } }), undefined, { koOnly: true })!;
    expect(p.checkBlocked).toBe(true);
  });
});

describe("대표 2026-12-21 — 첫 사진 출처 빈칸 = 빨강(field photo · [경고 풀기]로 안 풀림)", () => {
  const blankFolder = { ...folderCredit, credit: "" };
  const first = (photo: Record<string, unknown> | undefined, extra: Record<string, unknown> = {}) => ({
    slug: SLUG,
    status: "draft",
    title: L("제목", "title", "título"),
    subhead: L("", "", ""),
    body: { ko: body("설렘"), en: body("fans"), es: body("fans") },
    ...(photo ? { photo } : {}),
    ...extra,
  });
  const RED = { rule: "photo", lang: "ko", field: "photo", match: PHOTO_WARNING_MATCH };

  it("checkFirstPhoto — 출처 빈칸이면 한국어 한 줄 · 출처 있음 · CC · 사진 없음은 0", () => {
    expect(checkFirstPhoto(blankFolder)).toEqual([RED]);
    expect(checkFirstPhoto({ ...upload, credit: " " })).toEqual([RED]);
    for (const p of [folderCc, folderCredit, upload, undefined, null]) expect(checkFirstPhoto(p)).toEqual([]);
  });
  it("저장 뒤 검사에 들고 잠근다 · [경고 풀기]로 풀리지 않는다", () => {
    const p = recheckPatch(first(blankFolder))!;
    expect(p.checkWarnings).toEqual([RED]);
    expect(p.checkBlocked).toBe(true);
    const plan = planClearWarnings({ ...first(blankFolder), ...p }, "admin", 1);
    expect(plan.ok && plan.cleared).toEqual([]);
    expect(plan.ok && plan.patch.checkBlocked).toBe(true);
  });
  it("글은 그대로이고 사진만 바뀌어도 다시 검사한다 — 빈칸이 되면 빨강 · 채우면 풀림 · 같으면 쓰지 않음", () => {
    const ok = recheckPatch(first(folderCc))!;
    expect(ok.checkWarnings).toEqual([]);
    expect(recheckPatch(first(folderCc, ok))).toBeNull();
    const red = recheckPatch(first(blankFolder, ok))!;
    expect(red.checkWarnings).toEqual([RED]);
    expect(recheckPatch(first(blankFolder, red))).toBeNull();
    const fixed = recheckPatch(first({ ...blankFolder, credit: "팬 A" }, red))!;
    expect(fixed.checkWarnings).toEqual([]);
    expect(fixed.checkBlocked).toBe(false);
  });
  it("세 판 검사(발행 때 · koOnly 아님)도 한국어 한 줄만", () => {
    expect(checkPatchFor(first(blankFolder)).checkWarnings).toEqual([RED]);
  });
});
