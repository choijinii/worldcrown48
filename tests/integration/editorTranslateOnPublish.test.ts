/**
 * 통합 — NEWS-10(원장 D-168) 번역은 발행 직전에 한 번: 편집기 화면.
 *   · 발행 전(초안)의 EN · ES 탭 = 안내 한 줄만("발행할 때 한국어 최종본으로 번역됩니다") · 발행된 기사는 세 언어 글 그대로
 *   · 노랑이 남아도 [발행] 켜짐(빨강 0 · 검사한 글 = 저장한 글)
 *   · 번역본(영어 · 스페인어)에서 빨강이 나와 멈췄으면 단추 옆 한 줄("번역본에서 고칠 곳이 나와 발행을 멈췄습니다")
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { ArticleEditor } from "@/components/admin/newsdesk/ArticleEditor";
import { I18nProvider } from "@/lib/i18n";
import { toArticleRecord } from "@/lib/news/articleRecord";
import { DESK_TRANSLATE_COPY } from "@/lib/news/deskTranslateCopy";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function all(n: Node, id: string, out: Node[] = []): Node[] {
  if (attr(n, "data-testid") === id) out.push(n);
  for (const c of n.childNodes ?? []) all(c, id, out);
  return out;
}
const text = (n: Node): string => (n.nodeName === "#text" ? (n.value ?? "") : (n.childNodes ?? []).map(text).join(""));

const T = (ko: string, en: string, es: string) => ({ ko, en, es });
function rec(over: Record<string, unknown>) {
  const base = {
    status: "draft",
    template: "result",
    origin: "event_deadline",
    tournamentId: "t1",
    title: T("제목", "", ""),
    subhead: T("", "", ""),
    body: { ko: [{ type: "lead", text: "가" }], en: [], es: [] },
    checkBlocked: false,
    checkWarnings: [],
    proofBlocked: false,
    ...over,
  };
  return toArticleRecord("20261218-aaaaaa", { ...base, checkedText: { title: base.title, subhead: base.subhead, body: base.body } });
}
const tree = (r: ReturnType<typeof rec>) =>
  parseFragment(renderToStaticMarkup(createElement(I18nProvider, { initialLang: "ko" }, createElement(ArticleEditor, { article: r, limited: false, onSelect: () => {} })))) as unknown as Node;

describe("NEWS-10 편집기", () => {
  it("초안 · 한국어 탭 — 글 칸이 있고 안내는 없다", () => {
    const root = tree(rec({}));
    expect(all(root, "edit-title")).toHaveLength(1);
    expect(all(root, "translate-on-publish-note")).toHaveLength(0);
  });

  it("초안 · 영어 탭(처음 열린 탭이 영어인 옛 초안) — 안내 한 줄만 · 글 칸 없음", () => {
    const root = tree(rec({ title: T("", "Title", "Título"), body: { ko: [], en: [{ type: "lead", text: "a" }], es: [{ type: "lead", text: "b" }] } }));
    const note = all(root, "translate-on-publish-note");
    expect(note).toHaveLength(1);
    expect(text(note[0])).toBe(DESK_TRANSLATE_COPY.draftLangNote);
    expect(all(root, "edit-title")).toHaveLength(0);
  });

  it("발행된 기사 · 영어 탭 — 세 언어 글 그대로(안내 없음)", () => {
    const root = tree(rec({ status: "published", title: T("", "Title", "Título"), body: { ko: [], en: [{ type: "lead", text: "a" }], es: [{ type: "lead", text: "b" }] } }));
    expect(all(root, "translate-on-publish-note")).toHaveLength(0);
    expect(all(root, "edit-title")).toHaveLength(1);
  });

  it("노랑이 남아도 [발행]은 켜져 있다(글자는 기존 문구 '발행 — 노랑 n 남음')", () => {
    const item = { id: "ko|title|제목|제목.", lang: "ko", field: "title", original: "제목", suggestion: "제목.", reason: "r", state: "open" };
    const root = tree(rec({ proofItems: [item], proofBlocked: true }));
    const btn = all(root, "publish-article")[0];
    expect(attr(btn, "disabled")).toBeUndefined();
    expect(text(btn)).toContain("1");
  });

  it("번역본에서 빨강이 나와 멈춤 — 단추 옆 한 줄 · [발행]은 빨강이라 꺼짐", () => {
    const w = { rule: "lang_mismatch", lang: "en", field: "article", match: "812" };
    const root = tree(rec({ checkWarnings: [w], checkBlocked: true }));
    const line = all(root, "translation-stopped");
    expect(line).toHaveLength(1);
    expect(text(line[0])).toBe(DESK_TRANSLATE_COPY.stopped);
    expect(attr(all(root, "publish-article")[0], "disabled")).toBeDefined();
  });

  it("한국어 판 빨강뿐이면 멈춤 줄은 없다", () => {
    const w = { rule: "forbidden_word", lang: "ko", field: "title", match: "전쟁" };
    expect(all(tree(rec({ checkWarnings: [w], checkBlocked: true })), "translation-stopped")).toHaveLength(0);
  });
});
