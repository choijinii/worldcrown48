/**
 * 통합 — NEWS-12(원장 D-172) 편집기 ✕: 인포그래픽 · 요약 띠 조각마다 오른쪽 위 ✕ 하나(화면 읽기 이름 = 승인 문구 newsdesk.close).
 * 글 조각 · 본문 사진에는 없다. − 단추는 그대로 남는다. 누름 · 되돌리기는 E2E(news12-figure-close.spec.ts)가 본다.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { ArticleEditor } from "@/components/admin/newsdesk/ArticleEditor";
import { I18nProvider } from "@/lib/i18n";
import { toArticleRecord } from "@/lib/news/articleRecord";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function all(n: Node, id: string, out: Node[] = []): Node[] {
  if (attr(n, "data-testid") === id) out.push(n);
  for (const c of n.childNodes ?? []) all(c, id, out);
  return out;
}

const T = (ko: string) => ({ ko, en: "", es: "" });
const body = [
  { type: "lead", text: "팬 812점" },
  { type: "infographic", chart: "line", title: "흐름", points: ["첫 발표", "둘째 발표"], series: [{ label: "가수 가", values: [640, 812] }] },
  { type: "paragraph", text: "가수 가 812점" },
  { type: "hero", kicker: "CHART", title: "가수 가", subtitle: "12월" },
  { type: "closer", text: "끝" },
];
const rec = toArticleRecord("20261225-cccccc", {
  status: "draft",
  template: "result",
  origin: "event_deadline",
  title: T("제목"),
  subhead: T(""),
  body: { ko: body, en: [], es: [] },
  checkBlocked: false,
  checkWarnings: [],
  proofBlocked: false,
  checkedText: { title: T("제목"), subhead: T(""), body: { ko: body, en: [], es: [] } },
});
const root = parseFragment(
  renderToStaticMarkup(createElement(I18nProvider, { initialLang: "ko" }, createElement(ArticleEditor, { article: rec, limited: false, onSelect: () => {} }))),
) as unknown as Node;

describe("NEWS-12 편집기 ✕", () => {
  it("그림 · 요약 띠 조각에만 ✕ 하나씩 · 이름 = 닫기", () => {
    const blocks = all(root, "edit-block");
    const closes = blocks.map((b) => all(b, "figure-close").length);
    expect(closes).toEqual([0, 1, 0, 1, 0]);
    for (const c of all(root, "figure-close")) {
      expect(attr(c, "aria-label")).toBe("닫기");
      expect(attr(c, "type")).toBe("button");
    }
  });
  it("− 단추는 그대로(그림 · 요약 띠 조각에도)", () => {
    const blocks = all(root, "edit-block");
    expect(all(blocks[1], "para-remove")).toHaveLength(1);
    expect(all(blocks[3], "para-remove")).toHaveLength(1);
  });
});
