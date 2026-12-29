/**
 * NEWS-12(원장 D-172) 통합 흐름 — AI 초안 답(7모양 각각) → 서버 그물(parseNewsDraftReply) → 저장 뒤 숫자 검사(checkDraftText) →
 * [발행](publishNewsCore) 번역(translateArticleCore) → 세 언어 판. [템플릿 다시 적용] 뒤 그림 규칙(지금 그대로)까지.
 *
 * 번역 AI 는 "지시문에 옮기라고 적힌 칸만 옮기는" 가짜다: 글 조각은 늘 옮기고, 그림 조각은 번역 지시문의 infographic 줄에
 * 이름이 적힌 칸만 옮긴다(적히지 않은 칸은 원문 한국어 그대로 돌려준다 — 진짜 AI 가 그 칸을 모르고 두는 경우).
 * 옮긴다 = 한글 낱말을 지우고 숫자 · 로마자는 남긴다.
 */
import { describe, expect, it } from "vitest";
import { parseNewsDraftReply } from "../core/newsDraftAssembly";
import { checkDraftText } from "../core/newsCheck";
import { publishNewsCore, type PublishCoreDeps, type Text3 } from "../core/newsPublishCore";
import { reapplyTemplateCore, type ReapplyDeps } from "../core/newsReapplyCore";
import { translateArticleCore, type ArticleBlock } from "../core/translateArticleCore";

type Doc = Record<string, unknown>;
const HANGUL = /[\uAC00-\uD7A3]/;
const toEn = (s: string) => s.replace(/[\uAC00-\uD7A3]+/g, "w");

/** 번역 지시문의 infographic 줄에서 옮길 칸 이름을 읽는다. */
function figureFields(prompt: string): Set<string> {
  const line = prompt.split("\n").find((l) => l.startsWith("그림 조각(infographic)은")) ?? "";
  const head = line.split("글자만")[0];
  return new Set(["title", "desc", "note", "items[].label", "items[].text", "points", "series[].label"].filter((f) => head.includes(f)));
}
function obedientTranslate(prompt: string): string {
  const fields = figureFields(prompt);
  const grab = (key: string) => {
    const l = prompt.split("\n").find((x) => x.startsWith(`${key}: `)) ?? "";
    return JSON.parse(l.slice(key.length + 2));
  };
  const t = (on: boolean, v: unknown) => (on && typeof v === "string" ? toEn(v) : v);
  const body = (grab("본문 블록") as Doc[]).map((b) => {
    if (b.type !== "infographic") return { ...b, text: toEn(String(b.text ?? "")) };
    const out: Doc = { ...b, title: t(fields.has("title"), b.title), desc: t(fields.has("desc"), b.desc), note: t(fields.has("note"), b.note) };
    if (Array.isArray(b.points)) out.points = (b.points as string[]).map((p) => t(fields.has("points"), p));
    if (Array.isArray(b.series)) out.series = (b.series as Doc[]).map((s) => ({ ...s, label: t(fields.has("series[].label"), s.label) }));
    if (Array.isArray(b.items))
      out.items = (b.items as Doc[]).map((it) => ({ ...it, label: t(fields.has("items[].label"), it.label), ...(it.text !== undefined ? { text: t(fields.has("items[].text"), it.text) } : {}) }));
    return out;
  });
  return JSON.stringify({ title: toEn(grab("제목")), subhead: toEn(grab("부제")), body });
}

const ITEMS = [
  { label: "가수 가", value: 812, highlight: true },
  { label: "가수 나", value: 640 },
];
const SEVEN: Doc[] = [
  { type: "infographic", chart: "bar", title: "점수 비교", desc: "12월 둘째 주", note: "Crown Score 기준", items: ITEMS },
  { type: "infographic", chart: "column", title: "점수 기둥", desc: "12월 둘째 주", items: ITEMS },
  { type: "infographic", chart: "ribbon", title: "순위 리본", items: ITEMS },
  { type: "infographic", chart: "pie", title: "몫", items: [{ label: "가수 가", value: 60 }, { label: "가수 나", value: 40 }] },
  { type: "infographic", chart: "donut", title: "몫 도넛", items: [{ label: "가수 가", value: 60 }, { label: "가수 나", value: 40 }] },
  { type: "infographic", chart: "line", title: "흐름", desc: "발표마다", points: ["첫 발표", "둘째 발표"], series: [{ label: "가수 가", values: [640, 812], highlight: true }] },
  { type: "infographic", chart: "list", title: "이번 주 요점", items: [{ label: "첫 요점", text: "팬이 오래 머문 무대" }, { label: "둘째 요점", text: "새 노래" }, { label: "셋째 요점" }] },
];
const aiReply = (fig: Doc) =>
  JSON.stringify({
    title: "가수 가 812점으로 첫째",
    subhead: "가수 나 640점",
    blocks: [
      { type: "lead", text: "팬 812점의 무대가 이어졌습니다." },
      { type: "paragraph", text: "가수 가는 812점, 가수 나는 640점입니다. 몫은 60%와 40%입니다." },
      fig,
      { type: "paragraph", text: "흐름은 이어집니다." },
      { type: "closer", text: "다음 발표를 기다립니다." },
    ],
  });

const textsOf = (blocks: ArticleBlock[]): string[] =>
  blocks.flatMap((b) => {
    const r = b as unknown as Doc;
    if (b.type !== "infographic") return [String(r.text ?? "")];
    return [
      String(r.title ?? ""),
      String(r.desc ?? ""),
      String(r.note ?? ""),
      ...((r.points as string[] | undefined) ?? []),
      ...((r.series as Doc[] | undefined) ?? []).map((s) => String(s.label)),
      ...((r.items as Doc[] | undefined) ?? []).flatMap((it) => [String(it.label), String(it.text ?? "")]),
    ];
  });
const numbersOf = (b: ArticleBlock | undefined): unknown => {
  const r = b as unknown as Doc;
  return { chart: r.chart, items: ((r.items as Doc[]) ?? []).map((it) => it.value ?? null), series: ((r.series as Doc[]) ?? []).map((s) => s.values) };
};

function publishDeps(article: Doc) {
  const commits: { patch: Doc; publish: boolean }[] = [];
  const deps: PublishCoreDeps & { getArticle: () => Promise<Doc>; commit: (s: string, r: Doc, p: Doc, publish: boolean) => Promise<boolean> } = {
    aiOn: true,
    translate: async (input) => {
      const failed: string[] = [];
      const t = await translateArticleCore(
        { title: input.title, subhead: input.subhead, body: input.body as ArticleBlock[], sourceLang: "ko", names: input.names, previous: input.previous },
        { createMessage: async (p) => obedientTranslate(p), onFallback: (l) => failed.push(l) },
      );
      return failed.length ? null : (t as unknown as Text3);
    },
    missingPhotoIds: async () => new Set(),
    getArticle: async () => article,
    commit: async (_s, _r, patch, publish) => {
      commits.push({ patch, publish });
      return true;
    },
  };
  return { deps, commits };
}

describe("NEWS-12 흐름 — AI 초안 그림 7모양 → 숫자 검사 → 발행 번역", () => {
  for (const fig of SEVEN) {
    it(`${fig.chart}: 그물을 지나고 · 빨강 0 · 발행 뒤 영어 · 스페인어 판에 한글 없음 · 숫자는 원문`, async () => {
      const parsed = parseNewsDraftReply(aiReply(fig));
      const figBlock = parsed.body.find((b) => b.type === "infographic");
      expect((figBlock as unknown as Doc)?.chart).toBe(fig.chart);

      const ko = { title: { ko: parsed.title, en: "", es: "" }, subhead: { ko: parsed.subhead, en: "", es: "" }, body: { ko: parsed.body, en: [], es: [] } };
      expect(checkDraftText(ko).filter((w) => w.rule === "wrong_number")).toEqual([]);

      const f = publishDeps({ status: "draft", ...ko, draftSeed: { kind: "result", data: "x", names: [] } });
      expect(await publishNewsCore("20261225-aaaaaa", f.deps)).toEqual({ outcome: "published" });
      const body = f.commits[0].patch.body as Record<"ko" | "en" | "es", ArticleBlock[]>;
      for (const l of ["en", "es"] as const) {
        const hangul = textsOf(body[l]).filter((s) => HANGUL.test(s));
        expect(hangul, `${l} 판에 남은 한국어`).toEqual([]);
        expect(numbersOf(body[l].find((b) => b.type === "infographic"))).toEqual(numbersOf(figBlock));
      }
    });
  }

  it("글에 없는 숫자가 든 그림이 저장돼 있으면(편집기에서 고친 그림) 저장 뒤 검사가 빨강(wrong_number)", () => {
    const parsed = parseNewsDraftReply(aiReply(SEVEN[1]));
    const body = parsed.body.map((b) => (b.type === "infographic" ? ({ ...SEVEN[1], items: [{ label: "가수 가", value: 999 }, { label: "가수 나", value: 640 }] } as unknown as ArticleBlock) : b));
    const ko = { title: { ko: parsed.title, en: "", es: "" }, subhead: { ko: parsed.subhead, en: "", es: "" }, body: { ko: body, en: [], es: [] } };
    expect(checkDraftText(ko).filter((w) => w.rule === "wrong_number").map((w) => w.match)).toContain("999");
  });
  it("NEWS-13 — AI 답의 글에 없는 숫자는 거름이 뺀다(기둥 999 → 항목 1개 → 그림 없음 · 빨강 없음)", () => {
    const parsed = parseNewsDraftReply(aiReply({ ...SEVEN[1], items: [{ label: "가수 가", value: 999 }, { label: "가수 나", value: 640 }] }));
    expect(parsed.body.some((b) => b.type === "infographic")).toBe(false);
  });
});

describe("NEWS-12 흐름 — [템플릿 다시 적용] 뒤 그림 규칙은 지금 그대로", () => {
  const article = (over: Doc): Doc => ({
    slug: "20261225-bbbbbb",
    template: "result",
    origin: "event_deadline",
    status: "draft",
    title: { ko: "옛 제목", en: "", es: "" },
    subhead: { ko: "", en: "", es: "" },
    evidence: { asOf: "x", stats: [] },
    draftSeed: { kind: "result", data: "근거 데이터: 1위 812", names: [] },
    ...over,
  });
  async function reapply(a: Doc): Promise<ArticleBlock[]> {
    let patch: Doc = {};
    const d: ReapplyDeps = {
      getArticle: async () => a,
      createMessage: async () => aiReply(SEVEN[5]),
      loadPolicyLines: async () => [],
      update: async (_s, p) => {
        patch = p;
      },
      logError: () => {},
    };
    await reapplyTemplateCore(String(a.slug), d);
    return (patch.body as { ko: ArticleBlock[] }).ko;
  }
  const charts = (b: ArticleBlock[]) => b.filter((x) => x.type === "infographic").map((x) => (x as unknown as Doc).chart);

  it("지금 초안에 그림이 없으면 AI 의 새 7모양 그림(꺾은선)을 받는다", async () => {
    expect(charts(await reapply(article({ body: { ko: [{ type: "lead", text: "옛 훅 812" }, { type: "closer", text: "끝" }], en: [], es: [] } })))).toEqual(["line"]);
  });
  it("지금 초안에 그림이 있으면 그것을 남기고 AI 의 새 그림은 버린다", async () => {
    const desk = { ...SEVEN[0], title: "대표가 넣은 그림" };
    const out = await reapply(article({ body: { ko: [{ type: "lead", text: "옛 훅 812 640" }, desk, { type: "closer", text: "끝" }], en: [], es: [] } }));
    expect(charts(out)).toEqual(["bar"]);
  });
  it("외신은 AI 그림을 언제나 버린다", async () => {
    const out = await reapply(article({ template: "column", origin: "cron_press", body: { ko: [{ type: "lead", text: "옛 훅" }, { type: "closer", text: "끝" }], en: [], es: [] } }));
    expect(charts(out)).toEqual([]);
  });
});
