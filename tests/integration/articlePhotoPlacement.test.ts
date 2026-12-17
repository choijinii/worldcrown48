/**
 * 통합 — NEWS-9 기사 페이지 지면의 사진 자리(ArticleView 를 그대로 그린다 · 세 언어).
 *   · 세로 사진(고르지 않음) = 오른쪽 · 사진이 부제 앞 · 그림 · 띠는 사진 아래에서(clear 감쌈)
 *   · 가로 사진 · 옛 기사(폭 · 높이 없음) = 가운데 = 지금 모양(부제 → 사진 · 감쌈 없음)
 *   · 대표가 고른 왼쪽 · 가운데가 이긴다
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { ArticleView } from "@/components/news/ArticleView";
import { I18nProvider } from "@/lib/i18n";
import { toArticleRecord } from "@/lib/news/articleRecord";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function find(n: Node, pred: (x: Node) => boolean, out: Node[] = []): Node[] {
  if (pred(n)) out.push(n);
  for (const c of n.childNodes ?? []) find(c, pred, out);
  return out;
}
const byId = (root: Node, id: string) => find(root, (x) => attr(x, "data-testid") === id);

const photo = (over: Record<string, unknown> = {}) => ({
  url: "https://example.com/p.jpg",
  author: "",
  licenseName: "",
  licenseUrl: "",
  sourcePageUrl: "",
  isDefault: false,
  kind: "upload",
  credit: "대표 사진",
  ...over,
});
const fig = { type: "infographic", chart: "bar", title: "점수", items: [{ label: "A", value: 812, highlight: true }, { label: "B", value: 640 }] };
const body = (t: string) => [{ type: "lead", text: `${t} 리드` }, { type: "paragraph", text: `${t} 문단` }, fig, { type: "closer", text: `${t} 끝` }];

const render = (p: Record<string, unknown> | null, lang: "ko" | "en" | "es" = "ko") => {
  const rec = toArticleRecord("20261215-n9aaaa", {
    status: "published",
    template: "result",
    origin: "event_deadline",
    tournamentId: "t1",
    title: { ko: "제목", en: "Title", es: "Título" },
    subhead: { ko: "부제", en: "Sub", es: "Sub" },
    body: { ko: body("가"), en: body("a"), es: body("b") },
    ...(p ? { photo: p } : {}),
  });
  return parseFragment(renderToStaticMarkup(createElement(I18nProvider, { initialLang: lang }, createElement(ArticleView, { article: rec, area: null })))) as unknown as Node;
};

/** 카드 바로 아래 자식 차례 — 사진(figure) · 부제(p) 중 무엇이 먼저인가. */
function order(root: Node): string[] {
  const card = byId(root, "article-card")[0];
  return (card.childNodes ?? [])
    .filter((c) => c.nodeName !== "#text")
    .map((c) => (attr(c, "data-testid") === "article-photo" ? "photo" : c.nodeName === "p" && /sub/.test(attr(c, "class") ?? "") ? "sub" : ""))
    .filter(Boolean);
}

describe("기사 지면 — 사진 자리", () => {
  for (const lang of ["ko", "en", "es"] as const) {
    it(`${lang} — 세로 사진(고르지 않음) = 오른쪽 · 사진이 부제 앞 · 인포그래픽은 사진 아래에서`, () => {
      const root = render(photo({ width: 1080, height: 1350 }), lang);
      expect(attr(byId(root, "article-photo")[0], "data-placement")).toBe("right");
      expect(order(root)).toEqual(["photo", "sub"]);
      const card = byId(root, "article-card")[0];
      expect(attr(card, "class")).toMatch(/cardSide/);
      // 인포그래픽은 clear 감쌈 안 · 글 문단은 감싸지 않는다
      const wraps = find(card, (x) => /clearSide/.test(attr(x, "class") ?? ""));
      expect(wraps).toHaveLength(1);
    });
  }

  it("가로 사진 = 가운데 = 지금 모양(부제 → 사진 · 감쌈 없음)", () => {
    const root = render(photo({ width: 1600, height: 900 }));
    expect(attr(byId(root, "article-photo")[0], "data-placement")).toBe("center");
    expect(order(root)).toEqual(["sub", "photo"]);
    expect(find(root, (x) => /clearSide|cardSide/.test(attr(x, "class") ?? ""))).toHaveLength(0);
  });

  it("옛 기사(폭 · 높이 없음)는 처음 그릴 때 가운데(지면이 사진을 읽은 뒤 잰다)", () => {
    const root = render(photo());
    expect(attr(byId(root, "article-photo")[0], "data-placement")).toBe("center");
    expect(order(root)).toEqual(["sub", "photo"]);
  });

  it("대표가 고른 값이 이긴다 — 세로 사진에 가운데 · 가로 사진에 왼쪽", () => {
    expect(attr(byId(render(photo({ width: 1080, height: 1350, placement: "center" })), "article-photo")[0], "data-placement")).toBe("center");
    const left = render(photo({ width: 1600, height: 900, placement: "left" }));
    expect(attr(byId(left, "article-photo")[0], "data-placement")).toBe("left");
    expect(order(left)).toEqual(["photo", "sub"]);
  });

  it("사진 없는 기사 — 사진도 감쌈도 없다", () => {
    const root = render(null);
    expect(byId(root, "article-photo")).toHaveLength(0);
    expect(find(root, (x) => /clearSide|cardSide/.test(attr(x, "class") ?? ""))).toHaveLength(0);
  });
});
