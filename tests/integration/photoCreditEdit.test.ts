/**
 * 통합 — 사진 출처는 검수 때 대표가 고친다(대표 2026-12-21 · 원장 D-166 일부 바뀜).
 *   · 편집기 본문 사진 아래 "사진 출처 (작가 · 사이트)" 칸 = 그 사진의 출처 글(기존 승인 문구 · 새 문구 없음)
 *   · 첫 사진 출처 빨강(field photo)은 편집기 경고 상자에 겹쳐 보이지 않고(사진 칸이 보인다) [발행]은 잠김
 *   · 편집기에서 출처만 고침 → 발행된 기사 고친 판 → [다시 발행] 판단: 다시 번역하지 않는다(#268 규칙) · 출처 빈칸이면 막힘
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { ArticleEditor } from "@/components/admin/newsdesk/ArticleEditor";
import { I18nProvider } from "@/lib/i18n";
import { MESSAGES } from "@/lib/i18n/messages";
import { toArticleRecord } from "@/lib/news/articleRecord";
import { setBodyPhotoCredit } from "@/lib/news/deskInsert";
import { republishPlan, revisionWorkDoc } from "@/lib/news/articleRevision";
import { needsTranslation, photoSynced, translationBase } from "@/lib/news/translateOnPublish";
import type { ArticleBlock, LocalizedBlocks } from "@/lib/news/articleDoc";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function all(n: Node, id: string, out: Node[] = []): Node[] {
  if (attr(n, "data-testid") === id) out.push(n);
  for (const c of n.childNodes ?? []) all(c, id, out);
  return out;
}
const text = (n: Node): string => (n.nodeName === "#text" ? (n.value ?? "") : (n.childNodes ?? []).map(text).join(""));

const URL = "https://firebasestorage.googleapis.com/v0/b/b/o/news-default%2Fkpop%2F%EC%B9%B4%EB%A6%AC%EB%82%98%2F_d%2Fa.jpg?alt=media";
const photo = (credit: string) =>
  ({ type: "photo", photo: { url: URL, author: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, kind: "folder", photoId: "kpop_카리나_a", credit } }) as unknown as ArticleBlock;
const lead = (t: string) => ({ type: "lead", text: t }) as ArticleBlock;
const L = (ko: string, en = "", es = "") => ({ ko, en, es });

const record = (over: Record<string, unknown> = {}) =>
  toArticleRecord("20261226-aaaaaa", {
    status: "draft",
    template: "column",
    origin: "cron_press",
    category: "kpop",
    photoKeyword: "chart",
    title: L("제목"),
    subhead: L(""),
    body: { ko: [lead("첫 문장입니다."), photo("팬페이지 A")], en: [], es: [] },
    checkBlocked: false,
    proofBlocked: false,
    ...over,
  });
const tree = (rec: ReturnType<typeof record>, lang: "ko" | "en" | "es" = "ko") =>
  parseFragment(renderToStaticMarkup(createElement(I18nProvider, { initialLang: lang }, createElement(ArticleEditor, { article: rec, limited: false, onSelect: () => {} })))) as unknown as Node;

describe("편집기 — 사진 출처 칸", () => {
  for (const lang of ["ko", "en", "es"] as const) {
    it(`${lang} — 본문 사진 아래 출처 칸 = 그 사진의 출처 글 · 칸 이름은 기존 승인 문구`, () => {
      const root = tree(record(), lang);
      const input = all(root, "edit-photo-credit-input");
      expect(input).toHaveLength(1);
      expect(attr(input[0], "value")).toBe("팬페이지 A");
      expect(attr(input[0], "maxlength")).toBe("200");
      const box = all(root, "edit-photo")[0];
      expect(text(box)).toContain(MESSAGES["newsdesk.photo.creditLabel"][lang]);
      // 첫 사진 칸의 출처 칸도 그대로 있다(서버가 사진을 준 뒤 그 출처 글로 채운다 — E2E 가 확인)
      expect(all(root, "press-photo-credit-input")).toHaveLength(1);
    });
  }

  it("첫 사진 출처 빨강(field photo)은 경고 상자에 겹쳐 보이지 않는다 · [발행]은 잠김(checkBlocked)", () => {
    const red = { rule: "photo", lang: "ko", field: "photo", match: "사진 출처 (작가 · 사이트)" };
    const root = tree(record({ checkWarnings: [red], checkBlocked: true, checkedText: { title: L("제목"), subhead: L(""), body: { ko: [lead("첫 문장입니다."), photo("팬페이지 A")], en: [], es: [] } } }));
    expect(all(root, "editor-warnings")).toHaveLength(0);
    const pub = all(root, "publish-article");
    expect(pub.length).toBe(1);
    expect(attr(pub[0], "disabled")).not.toBeUndefined();
    // 본문 사진 빨강은 그대로 경고 상자에
    const bodyRed = { ...red, field: "body.1" };
    expect(all(tree(record({ checkWarnings: [bodyRed], checkBlocked: true })), "editor-warnings")).toHaveLength(1);
  });
});

describe("편집기에서 출처만 고침 → 고친 판 → [다시 발행] — 다시 번역하지 않는다(#268)", () => {
  const body: LocalizedBlocks = {
    ko: [lead("첫 문장입니다."), photo("")],
    en: [lead("First sentence."), photo("")],
    es: [lead("Primera frase."), photo("")],
  };
  const article = {
    slug: "20261226-aaaaaa",
    status: "published",
    checkBlocked: false,
    title: L("제목입니다", "Title", "Título"),
    subhead: L("부제", "Sub", "Sub"),
    body,
    translatedKo: { title: "제목입니다", subhead: "부제", body: body.ko },
  };

  it("본문 사진 출처를 한국어 판에서 고침 → 세 판 같은 사진에 같은 글 · 번역하지 않음", () => {
    const edited = setBodyPhotoCredit(body, "ko", 1, "팬페이지 A");
    for (const l of ["ko", "en", "es"] as const) expect((edited[l][1] as { photo: { credit: string } }).photo.credit).toBe("팬페이지 A");
    const revision = { title: article.title, subhead: article.subhead, body: edited };
    const work = revisionWorkDoc(article, revision);
    expect(needsTranslation(work, translationBase(article, revision))).toBe(false);
    expect(photoSynced(edited.ko, edited.en)).toEqual(edited.en);
  });

  it("영어 판에서 고쳐도 같다(한국어 판 사진 출처도 함께 바뀐다 · 번역하지 않음)", () => {
    const edited = setBodyPhotoCredit(body, "en", 1, "Fan page A");
    expect((edited.ko[1] as { photo: { credit: string } }).photo.credit).toBe("Fan page A");
    const revision = { title: article.title, subhead: article.subhead, body: edited };
    expect(needsTranslation(revisionWorkDoc(article, revision), translationBase(article, revision))).toBe(false);
  });

  it("첫 사진 출처만 고친 고친 판 → 글 고친 판이 아니다(번역 단계 없음) · 빈칸이면 막힘 · 채우면 옮김", () => {
    const blank = (photo("") as { photo: Record<string, unknown> }).photo;
    expect(republishPlan(article, { photo: blank }).outcome).toBe("blocked");
    const plan = republishPlan(article, { photo: { ...blank, credit: "팬페이지 A" } });
    expect(plan.outcome).toBe("republish");
    if (plan.outcome === "republish") expect(Object.keys(plan.patch)).toEqual(["photo"]);
  });
});
