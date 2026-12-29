/**
 * 통합 — NEWS-13(쪽지 D-182 · D-183). 실제 부품을 그대로 그린다.
 *   · 기사 지면(ArticleView): 요약 카드(강조 칸 하나 · 단위) · 타임라인(시간 순서 · 마지막 점만 찬 점 · 날짜는 언어마다 —
 *     영어 · 스페인어 판에 한국어 날짜 글자 없음)
 *   · 편집기(ArticleEditor): AI 그림 두 그릇이 보이고 ✕ 가 붙는다 · ＋ 고르기 줄은 E2E 가 누른다(정적 그리기로는 열 수 없다).
 *   · 고치기 칸(FigureForm): 종류 줄 9가지(요약 카드 · 타임라인이 끝에) · 요약 카드 줄 = 항목 이름 · 숫자 · 단위 · 덧붙이는 글 · 강조 ·
 *     타임라인 줄 = 날짜 · 항목 제목 · 덧붙이는 글(날짜 모양이 섞이면 [넣기] 꺼짐은 유닛 deskInsertNews13 이 본다).
 *   · ＋ 고르기 줄(InsertMenu): 문단 · 요약 띠 · 사진 · 닫기 — 인포그래픽 없음 · 2개 상한 안내 없음.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { ArticleView } from "@/components/news/ArticleView";
import { ArticleEditor } from "@/components/admin/newsdesk/ArticleEditor";
import { FigureForm, InsertMenu } from "@/components/admin/newsdesk/InsertPanel";
import { I18nProvider } from "@/lib/i18n";
import { toArticleRecord } from "@/lib/news/articleRecord";
import type { InfographicBlock } from "@/lib/news/infographic";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function find(n: Node, pred: (x: Node) => boolean, out: Node[] = []): Node[] {
  if (pred(n)) out.push(n);
  for (const c of n.childNodes ?? []) find(c, pred, out);
  return out;
}
const byId = (root: Node, id: string) => find(root, (x) => attr(x, "data-testid") === id);
const text = (n: Node): string => (n.nodeName === "#text" ? (n.value ?? "") : (n.childNodes ?? []).map(text).join(""));
const html = (el: ReturnType<typeof createElement>, lang: "ko" | "en" | "es" = "ko") =>
  parseFragment(renderToStaticMarkup(createElement(I18nProvider, { initialLang: lang }, el))) as unknown as Node;

const SUMMARY = {
  type: "infographic",
  chart: "summary",
  title: "한눈에",
  items: [
    { value: 1, unit: "위", label: "차트", highlight: true },
    { value: 11, unit: "회", label: "연속", note: "발표 기준" },
    { value: 812, unit: "점", label: "Crown Score" },
  ],
};
const TIMELINE = {
  type: "infographic",
  chart: "timeline",
  title: "흐름",
  events: [
    { date: { y: 2026, m: 12, d: 31 }, title: "마감" },
    { date: { y: 2026, m: 11, d: 26 }, title: "런칭" },
    { date: { y: 2026, m: 12, d: 3 }, title: "첫 발표" },
  ],
};
const en = (b: Record<string, unknown>) =>
  b.chart === "summary"
    ? { ...b, title: "At a glance", items: [{ value: 1, unit: "st", label: "Chart", highlight: true }, { value: 11, unit: "times", label: "In a row", note: "by release" }, { value: 812, unit: "pts", label: "Crown Score" }] }
    : { ...b, title: "Flow", events: [{ date: { y: 2026, m: 12, d: 31 }, title: "Close" }, { date: { y: 2026, m: 11, d: 26 }, title: "Launch" }, { date: { y: 2026, m: 12, d: 3 }, title: "First release" }] };
const body = (l: string, figs: Record<string, unknown>[]) => [{ type: "lead", text: `${l} 리드` }, ...figs, { type: "closer", text: `${l} 끝` }];

const article = (status: "published" | "draft") =>
  toArticleRecord("20261229-n13aaa", {
    status,
    template: "result",
    origin: "event_deadline",
    title: { ko: "제목", en: "Title", es: "Título" },
    subhead: { ko: "", en: "", es: "" },
    body: { ko: body("가", [SUMMARY, TIMELINE]), en: body("a", [en(SUMMARY), en(TIMELINE)]), es: body("b", [en(SUMMARY), en(TIMELINE)]) },
    checkBlocked: false,
    checkWarnings: [],
    proofBlocked: false,
  });

describe("기사 지면 — 요약 카드 · 타임라인", () => {
  it("요약 카드 3칸 · 강조 칸은 하나 · 숫자와 단위", () => {
    const root = html(createElement(ArticleView, { article: article("published"), area: null }));
    const cards = byId(root, "infographic-card");
    expect(cards).toHaveLength(3);
    expect(cards.filter((c) => attr(c, "data-highlight") === "true")).toHaveLength(1);
    expect(text(cards[0])).toContain("1위");
  });
  it("타임라인은 시간 순서 · 마지막 점 하나 · 날짜는 언어마다(한국어 · 영어 · 스페인어)", () => {
    const want = {
      ko: ["2026년 11월 26일", "2026년 12월 3일", "2026년 12월 31일"],
      en: ["November 26, 2026", "December 3, 2026", "December 31, 2026"],
      es: ["26 de noviembre de 2026", "3 de diciembre de 2026", "31 de diciembre de 2026"],
    } as const;
    for (const lang of ["ko", "en", "es"] as const) {
      const root = html(createElement(ArticleView, { article: article("published"), area: null }), lang);
      expect(byId(root, "infographic-event-date").map(text)).toEqual(want[lang]);
      expect(byId(root, "infographic-event").filter((e) => attr(e, "data-last") === "true")).toHaveLength(1);
      if (lang !== "ko") {
        const figs = byId(root, "article-infographic").map(text).join(" ");
        expect(figs, `${lang} 그림에 한국어`).not.toMatch(/[\uAC00-\uD7A3]/);
      }
    }
  });
});

describe("편집기 — AI 그림 두 그릇", () => {
  it("두 그림이 보이고 · 각각 ✕ 하나 · 누르면 고치는 칸(edit-figure)", () => {
    const root = html(createElement(ArticleEditor, { article: article("draft"), limited: false, onSelect: () => {} }));
    const figs = byId(root, "article-infographic").map((f) => attr(f, "data-chart"));
    expect(figs).toEqual(["summary", "timeline"]);
    expect(byId(root, "figure-close")).toHaveLength(2);
    expect(byId(root, "edit-figure")).toHaveLength(2);
  });
});

describe("＋ 고르기 줄 — 문단 · 요약 띠 · 사진", () => {
  it("인포그래픽 단추와 2개 상한 안내가 없다", () => {
    const root = html(createElement(InsertMenu, { kinds: { band: true, photo: true }, onPick: () => {}, onClose: () => {} }));
    expect(find(root, (n) => (attr(n, "data-testid") ?? "").startsWith("insert-") && n.nodeName === "button").map((n) => attr(n, "data-testid"))).toEqual([
      "insert-paragraph",
      "insert-band",
      "insert-photo",
      "insert-close",
    ]);
    expect(byId(root, "insert-figure-limit")).toHaveLength(0);
    expect(text(root)).toBe("문단요약 띠사진닫기");
  });
});

describe("고치기 칸 — 요약 카드 · 타임라인", () => {
  const form = (keep: Record<string, unknown>, lang: "ko" | "en" | "es" = "ko") =>
    html(createElement(FigureForm, { keep: keep as unknown as InfographicBlock, onInsert: () => {}, onClose: () => {} }), lang);
  it("종류 줄 9가지 — 요약 카드 · 타임라인이 끝에(승인 문구)", () => {
    const root = form(SUMMARY);
    const names = find(root, (n) => (attr(n, "data-testid") ?? "").startsWith("figure-chart-")).map(text);
    expect(names).toEqual(["막대", "원", "순위 리본", "기둥", "꺾은선", "도넛", "번호 목록", "요약 카드", "타임라인"]);
    const enNames = find(form(SUMMARY, "en"), (n) => (attr(n, "data-testid") ?? "").startsWith("figure-chart-")).map(text);
    expect(enNames.slice(-2)).toEqual(["Summary cards", "Timeline"]);
    const esNames = find(form(SUMMARY, "es"), (n) => (attr(n, "data-testid") ?? "").startsWith("figure-chart-")).map(text);
    expect(esNames.slice(-2)).toEqual(["Tarjetas resumen", "Línea de tiempo"]);
  });
  it("요약 카드 줄 = 항목 이름 · 숫자 · 단위 · 덧붙이는 글 · 강조 · [넣기] 켜짐", () => {
    const root = form(SUMMARY);
    expect(byId(root, "figure-item")).toHaveLength(3);
    expect(byId(root, "figure-item-unit").map((n) => attr(n, "value"))).toEqual(["위", "회", "점"]);
    expect(byId(root, "figure-item-unit").map((n) => attr(n, "aria-label"))).toEqual(["단위", "단위", "단위"]);
    expect(attr(byId(root, "insert-do")[0], "disabled")).toBeUndefined();
  });
  it("타임라인 줄 = 날짜(2026.12.31) · 항목 제목 · 덧붙이는 글 · 날짜 칸 이름 = 날짜", () => {
    const root = form(TIMELINE);
    expect(byId(root, "figure-item-date").map((n) => attr(n, "value"))).toEqual(["2026.12.31", "2026.11.26", "2026.12.3"]);
    expect(attr(byId(root, "figure-item-date")[0], "aria-label")).toBe("날짜");
    expect(attr(byId(form(TIMELINE, "es"), "figure-item-date")[0], "aria-label")).toBe("Fecha");
    expect(attr(byId(root, "insert-do")[0], "disabled")).toBeUndefined();
  });
});
