/**
 * 통합 — 편집기의 사진 칸은 **모든 기사**에 있다(대표 2026-12-10 · NEWS-4 PR 4 ④를 먼저).
 *   · 외신이 아닌 기사(개막 · 차트 · 주간 차트 · 이슈 · 사설 · 기획)도 사진 칸 · [사진 고르기] · [사진 바꾸기] · [사진 직접 넣기] · 출처 칸
 *   · 발행된 기사에는 [다시 발행]
 *   · [다시 쓰기] 칸은 모든 초안에 · 발행된 기사에는 없음(NEWS-8 PR 2 · 원장 D-162 — 옛 "외신 초안에만" 바뀜)
 *   · 글자는 기존 승인 문구 그대로(새 문구 없음)
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { ArticleEditor } from "@/components/admin/newsdesk/ArticleEditor";
import { I18nProvider } from "@/lib/i18n";
import { toArticleRecord } from "@/lib/news/articleRecord";
import { MESSAGES } from "@/lib/i18n/messages";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function all(n: Node, id: string, out: Node[] = []): Node[] {
  if (attr(n, "data-testid") === id) out.push(n);
  for (const c of n.childNodes ?? []) all(c, id, out);
  return out;
}
const text = (n: Node): string => (n.nodeName === "#text" ? (n.value ?? "") : (n.childNodes ?? []).map(text).join(""));

/** 분류 7개를 만드는 template · origin 짝(lib/news/newsSection.ts `sectionOf`). */
const KINDS: { name: string; template: string; origin: string; press?: boolean }[] = [
  { name: "개막", template: "open", origin: "event_open" },
  { name: "차트", template: "result", origin: "event_deadline" },
  { name: "주간 차트", template: "weekly", origin: "cron_weekly" },
  { name: "이슈", template: "streak", origin: "event_streak" },
  { name: "사설", template: "editorial", origin: "manual_planned" },
  { name: "기획", template: "feature", origin: "manual_planned" },
  { name: "외신", template: "column", origin: "cron_press", press: true },
];

const record = (k: (typeof KINDS)[number], status: string) =>
  toArticleRecord("20261210-aaaaaa", {
    status,
    template: k.template,
    origin: k.origin,
    ...(k.press ? { category: "kpop", photoKeyword: "chart" } : { tournamentId: "t1" }),
    title: { ko: "제목", en: "Title", es: "Título" },
    subhead: { ko: "", en: "", es: "" },
    body: { ko: [{ type: "lead", text: "가" }], en: [{ type: "lead", text: "a" }], es: [{ type: "lead", text: "b" }] },
    checkBlocked: false,
    proofBlocked: false,
  });

const tree = (k: (typeof KINDS)[number], status: string, lang: "ko" | "en" | "es" = "ko") =>
  parseFragment(
    renderToStaticMarkup(
      createElement(I18nProvider, { initialLang: lang }, createElement(ArticleEditor, { article: record(k, status), limited: false, onSelect: () => {} })),
    ),
  ) as unknown as Node;

describe("사진 칸 — 모든 기사", () => {
  for (const k of KINDS) {
    it(`${k.name} 초안 — 사진 칸 · 단추 셋 · 출처 칸 · [다시 발행] 없음`, () => {
      const root = tree(k, "draft");
      expect(all(root, "press-photo-box")).toHaveLength(1);
      expect(all(root, "press-photo-choose")).toHaveLength(1);
      expect(all(root, "press-photo-change")).toHaveLength(1);
      expect(all(root, "press-photo-upload")).toHaveLength(1);
      expect(all(root, "press-photo-credit-input")).toHaveLength(1);
      expect(all(root, "republish-article")).toHaveLength(0);
    });
    it(`${k.name} 발행된 기사 — 사진 칸 + [다시 발행]`, () => {
      const root = tree(k, "published");
      expect(all(root, "press-photo-box")).toHaveLength(1);
      expect(all(root, "republish-article")).toHaveLength(1);
    });
  }

  it("[다시 쓰기] 칸은 모든 초안에 · 발행된 기사에는 없음(D-162)", () => {
    for (const k of KINDS) {
      expect(all(tree(k, "draft"), "rewrite-panel")).toHaveLength(1);
      expect(all(tree(k, "published"), "rewrite-panel")).toHaveLength(0);
    }
  });

  for (const lang of ["ko", "en", "es"] as const) {
    it(`${lang} — 외신이 아닌 기사의 단추 글자 = 기존 승인 문구`, () => {
      const root = tree(KINDS[1], "published", lang);
      expect(text(all(root, "press-photo-choose")[0])).toBe(MESSAGES["newsdesk.photo.choose"][lang]);
      expect(text(all(root, "press-photo-change")[0])).toBe(MESSAGES["newsdesk.photo.change"][lang]);
      expect(text(all(root, "press-photo-upload")[0])).toBe(MESSAGES["newsdesk.photo.upload"][lang]);
      expect(text(all(root, "republish-article")[0])).toBe(MESSAGES["newsdesk.republish"][lang]);
    });
  }
});
