/**
 * 원장 D-153 통합 — 뉴스데스크 머리의 [외신 종합] 칸: 카테고리(카테고리 데이터 · 공개된 것만) · 주제와 방향 한 줄 · [초안 만들기].
 *   · 새 문구 없음 — "외신 종합" · "카테고리" · "주제와 방향" · "초안 만들기"는 기존 승인 문구
 *   · 주제는 비워도 된다(→ 분야 전체) · 200자까지 · 한 달 한도면 [초안 만들기] 꺼짐
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { PressNowPanel } from "@/components/admin/newsdesk/PressNowPanel";
import { I18nProvider } from "@/lib/i18n";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function all(n: Node, id: string, out: Node[] = []): Node[] {
  if (attr(n, "data-testid") === id) out.push(n);
  for (const c of n.childNodes ?? []) all(c, id, out);
  return out;
}
function tags(n: Node, tag: string, out: Node[] = []): Node[] {
  if (n.nodeName === tag) out.push(n);
  for (const c of n.childNodes ?? []) tags(c, tag, out);
  return out;
}
const text = (n: Node): string => (n.nodeName === "#text" ? (n.value ?? "") : (n.childNodes ?? []).map(text).join(""));

const CATS = [
  { id: "kpop", name: { ko: "케이팝", en: "K-POP", es: "K-POP" } },
  { id: "creator", name: { ko: "크리에이터", en: "Creator", es: "Creador" } },
];

const tree = (lang: "ko" | "en" | "es", limited = false) =>
  parseFragment(
    renderToStaticMarkup(
      createElement(I18nProvider, { initialLang: lang }, createElement(PressNowPanel, { categories: CATS, limited, onCreated: () => {} })),
    ),
  ) as unknown as Node;

describe("[외신 종합] 칸(D-153)", () => {
  it("카테고리 칸 = 받은 카테고리 · 첫 것이 골라져 있다", () => {
    const sel = all(tree("ko"), "press-category")[0];
    const opts = tags(sel, "option");
    expect(opts.map((o) => attr(o, "value"))).toEqual(["kpop", "creator"]);
    expect(opts.map(text)).toEqual(["K-POP", "CREATOR"]);
  });
  it("주제와 방향 한 줄 — 비워도 됨(required 아님) · 200자 · 이름표는 승인 문구", () => {
    const root = tree("ko");
    const input = all(root, "press-topic")[0];
    expect(input.nodeName).toBe("input");
    expect(attr(input, "maxlength")).toBe("200");
    expect(attr(input, "required")).toBeUndefined();
    expect(text(all(root, "press-topic-label")[0])).toBe("주제와 방향");
    expect(text(all(root, "press-category-label")[0])).toBe("카테고리");
  });
  it("[초안 만들기] — 세 언어 승인 문구 · 한도면 꺼짐", () => {
    expect(text(all(tree("ko"), "press-create")[0])).toBe("초안 만들기");
    expect(text(all(tree("en"), "press-create")[0])).toBe("Create draft");
    expect(text(all(tree("es"), "press-create")[0])).toBe("Crear borrador");
    expect(attr(all(tree("ko"), "press-create")[0], "disabled")).toBeUndefined();
    expect(attr(all(tree("ko", true), "press-create")[0], "disabled")).toBeDefined();
  });
});
