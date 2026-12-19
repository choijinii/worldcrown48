/**
 * 통합 — 원장 D-155 보충(대표 결정 2026-12-19): 한국어 본문의 "-다." 문장 끝 노랑.
 * 서버 코드 검사(newsStyleCheck — mergeProof 가 노랑 칸에 그대로 넣는 줄)가 만든 노랑을 편집기가 그대로 그린다:
 *   · 한국어 노랑 줄 = 원문 "올랐다." → 제안 "올랐습니다." · 이유 줄 "기사 본문 문장은 '-습니다'로 끝냅니다"(대표 승인 2026-12-19)
 *   · [제안대로 고치기] · [그대로 두기] 단추
 *   · 노랑이 남아도 [발행]은 켜짐(D-168 — 노랑은 발행을 막지 않음)
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { ArticleEditor } from "@/components/admin/newsdesk/ArticleEditor";
import { I18nProvider } from "@/lib/i18n";
import { toArticleRecord } from "@/lib/news/articleRecord";
// 서버 노랑 찾기(코드 검사)만 부른다 — mergeProof 는 빌드 때 만드는 functions/src/_news 를 불러 CI 통합 판에 없다.
import { findPlainEndings } from "../../functions/src/core/newsStyleCheck";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function all(n: Node, id: string, out: Node[] = []): Node[] {
  if (attr(n, "data-testid") === id) out.push(n);
  for (const c of n.childNodes ?? []) all(c, id, out);
  return out;
}
const text = (n: Node): string => (n.nodeName === "#text" ? (n.value ?? "") : (n.childNodes ?? []).map(text).join(""));
const T = (ko: string) => ({ ko, en: "", es: "" });

function editorWith(ko: string) {
  const base = {
    status: "draft",
    template: "result",
    origin: "event_deadline",
    tournamentId: "t1",
    title: T("이즈나, 첫 1위"),
    subhead: T("팬이 고른 이름"),
    body: { ko: [{ type: "lead", text: ko }], en: [], es: [] },
    checkBlocked: false,
    checkWarnings: [],
  };
  const items = findPlainEndings(base).map((f) => ({ ...f, id: `${f.lang}|${f.field}|${f.original}|${f.suggestion}`, state: "open" }));
  const proof = { proofItems: items, proofBlocked: items.length > 0, proofStatus: "unavailable" };
  const r = toArticleRecord("20261219-styl01", { ...base, ...proof, checkedText: { title: base.title, subhead: base.subhead, body: base.body } });
  const html = renderToStaticMarkup(createElement(I18nProvider, { initialLang: "ko" }, createElement(ArticleEditor, { article: r, limited: false, onSelect: () => {} })));
  return parseFragment(html) as unknown as Node;
}

describe("편집기 — '-다.' 문장 끝 노랑", () => {
  it("한국어 노랑 한 줄 · 원문 → 제안 · 이유 줄 · 두 단추", () => {
    const root = editorWith("이즈나가 첫 차트 1위에 올랐다. 팬들이 모였습니다.");
    const rows = all(root, "proof-item");
    expect(rows).toHaveLength(1);
    expect(text(all(rows[0], "proof-lang")[0])).toBe("KO");
    expect(text(all(rows[0], "proof-original")[0])).toBe("올랐다.");
    expect(text(all(rows[0], "proof-suggestion")[0])).toBe("올랐습니다.");
    expect(text(all(rows[0], "proof-reason")[0])).toBe("기사 본문 문장은 '-습니다'로 끝냅니다");
    expect(all(rows[0], "proof-fix")).toHaveLength(1);
    expect(all(rows[0], "proof-keep")).toHaveLength(1);
  });
  it("노랑이 남아도 [발행]은 켜져 있다", () => {
    const btn = all(editorWith("1위에 올랐다."), "publish-article")[0];
    expect(attr(btn, "disabled")).toBeUndefined();
  });
  it("모든 문장이 '-습니다'면 노랑 없음", () => {
    expect(all(editorWith("이즈나가 1위에 올랐습니다. 팬들이 모였습니다."), "proof-item")).toHaveLength(0);
  });
});
