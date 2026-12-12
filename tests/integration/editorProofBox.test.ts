/**
 * PROOF-FIX-1 통합 — 편집기가 **발행된 기사**를 열어도 노랑 칸을 그린다(D-126 · D-133).
 *   · 남은(open) 노랑마다 한 줄: 언어 · 원문 → 제안 · 이유 · [제안대로 고치기] · [그대로 두기]
 *   · 처리한 노랑(fixed · kept)은 그리지 않는다 · 남은 노랑이 없으면 칸 자체가 없다
 *   · 단추 글자는 세 언어 승인본 그대로
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { ArticleEditor } from "@/components/admin/newsdesk/ArticleEditor";
import { I18nProvider } from "@/lib/i18n";
import { toArticleRecord, type ArticleProofItem } from "@/lib/news/articleRecord";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function all(n: Node, id: string, out: Node[] = []): Node[] {
  if (attr(n, "data-testid") === id) out.push(n);
  for (const c of n.childNodes ?? []) all(c, id, out);
  return out;
}
const text = (n: Node): string => (n.nodeName === "#text" ? (n.value ?? "") : (n.childNodes ?? []).map(text).join(""));

const item = (over: Partial<ArticleProofItem>): ArticleProofItem => ({
  id: "a",
  lang: "ko",
  field: "title",
  original: "유튜브  크리에이터",
  suggestion: "유튜브 크리에이터",
  reason: "이중 띄어쓰기 오류.",
  state: "open",
  ...over,
});

const record = (status: string, proofItems: ArticleProofItem[]) =>
  toArticleRecord("20261127-0f0cb1", {
    status,
    template: "column",
    origin: "cron_press",
    category: "creator",
    title: { ko: "사미 라이나, 유튜브  크리에이터", en: "Samay Raina", es: "Samay Raina" },
    subhead: { ko: "", en: "", es: "" },
    body: { ko: [{ type: "lead", text: "가" }], en: [{ type: "lead", text: "a" }], es: [{ type: "lead", text: "b" }] },
    checkBlocked: false,
    proofBlocked: proofItems.some((i) => i.state === "open"),
    proofItems,
  });

const tree = (lang: "ko" | "en" | "es", status: string, items: ArticleProofItem[]) =>
  parseFragment(
    renderToStaticMarkup(
      createElement(I18nProvider, { initialLang: lang }, createElement(ArticleEditor, { article: record(status, items), limited: false, onSelect: () => {} })),
    ),
  ) as unknown as Node;

const ITEMS = [
  item({ id: "a" }),
  item({ id: "b", state: "kept" }),
  item({ id: "c", lang: "es", field: "body.3", original: "tras una polémica en 2025", suggestion: "tras una polémica en 2025 por un invitado", reason: "원인이 빠짐." }),
  item({ id: "d", state: "fixed" }),
];

for (const status of ["published", "draft"] as const) {
  describe(`노랑 칸 — ${status} 기사`, () => {
    const root = tree("ko", status, ITEMS);
    const rows = all(root, "proof-item");
    it("남은 노랑만 한 줄씩", () => {
      expect(all(root, "editor-proof")).toHaveLength(1);
      // NEWS-4 PR 4b(캔버스 ④) — 노랑은 걸린 자리 바로 아래. 지금 언어의 지면에 없는 자리(es body.3)는
      // 지면 맨 위 "다른 자리" 칸에 먼저 · 제목에 걸린 노랑은 제목 바로 아래.
      expect(rows.map((r) => attr(r, "data-proof-id"))).toEqual(["c", "a"]);
    });
    it("줄마다 언어 · 원문 · 제안 · 이유", () => {
      const a = rows.find((r) => attr(r, "data-proof-id") === "a")!;
      const c = rows.find((r) => attr(r, "data-proof-id") === "c")!;
      expect(text(all(a, "proof-lang")[0])).toBe("KO");
      expect(text(all(a, "proof-original")[0])).toBe("유튜브  크리에이터");
      expect(text(all(a, "proof-suggestion")[0])).toBe("유튜브 크리에이터");
      expect(text(all(a, "proof-reason")[0])).toBe("이중 띄어쓰기 오류.");
      expect(text(all(c, "proof-lang")[0])).toBe("ES");
    });
    it("줄마다 [제안대로 고치기] · [그대로 두기]", () => {
      for (const r of rows) {
        expect(all(r, "proof-fix")).toHaveLength(1);
        expect(all(r, "proof-keep")).toHaveLength(1);
      }
    });
  });
}

describe("노랑 칸 — 남은 노랑이 없으면 그리지 않는다", () => {
  it("처리한 노랑만 있을 때", () => expect(all(tree("ko", "published", [item({ state: "kept" })]), "editor-proof")).toHaveLength(0));
  it("노랑 칸이 없는 옛 기사", () => expect(all(tree("ko", "published", []), "editor-proof")).toHaveLength(0));
});

describe("노랑 단추 글자 — 세 언어", () => {
  const COPY = {
    ko: ["제안대로 고치기", "그대로 두기"],
    en: ["Apply suggestion", "Keep as is"],
    es: ["Aplicar sugerencia", "Dejar como está"],
  } as const;
  for (const lang of ["ko", "en", "es"] as const) {
    it(lang, () => {
      const root = tree(lang, "published", [item({})]);
      expect(text(all(root, "proof-fix")[0])).toBe(COPY[lang][0]);
      expect(text(all(root, "proof-keep")[0])).toBe(COPY[lang][1]);
    });
  }
});
