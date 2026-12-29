/**
 * NEWS-13(쪽지 D-183) 통합 흐름 — AI 초안 답(요약 카드 · 타임라인) → 서버 거름(parseNewsDraftReply · 보탬 ① 모양별 빼기 ·
 * 보탬 ② 날짜 모양) → 저장 뒤 숫자 검사(checkDraftText — 타임라인 날짜는 한국어 판만) → [발행] 번역 → 세 언어 판.
 * 번역 AI 는 news12 흐름 시험과 같은 "지시문에 적힌 칸만 옮기는" 가짜다.
 */
import { describe, expect, it } from "vitest";
import { netAiFigures, parseNewsDraftReply } from "../core/newsDraftAssembly";
import { checkDraftText } from "../core/newsCheck";
import { parsePressReply } from "../core/pressReply";
import { publishNewsCore, type PublishCoreDeps, type Text3 } from "../core/newsPublishCore";
import { buildArticleTranslatePrompt, translateArticleCore, type ArticleBlock } from "../core/translateArticleCore";

type Doc = Record<string, unknown>;
const HANGUL = /[\uAC00-\uD7A3]/;
const toEn = (s: string) => s.replace(/[\uAC00-\uD7A3]+/g, "w");
const FIELDS = ["title", "desc", "note", "items[].label", "items[].text", "items[].unit", "items[].note", "events[].title", "events[].note", "points", "series[].label"];

function figureFields(prompt: string): Set<string> {
  const line = prompt.split("\n").find((l) => l.startsWith("그림 조각(infographic)은")) ?? "";
  const head = line.split("글자만")[0];
  return new Set(FIELDS.filter((f) => head.includes(f)));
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
    if (Array.isArray(b.items))
      out.items = (b.items as Doc[]).map((it) => ({
        ...it,
        label: t(fields.has("items[].label"), it.label),
        ...(it.unit !== undefined ? { unit: t(fields.has("items[].unit"), it.unit) } : {}),
        ...(it.note !== undefined ? { note: t(fields.has("items[].note"), it.note) } : {}),
      }));
    if (Array.isArray(b.events))
      out.events = (b.events as Doc[]).map((e) => ({
        ...e,
        title: t(fields.has("events[].title"), e.title),
        ...(e.note !== undefined ? { note: t(fields.has("events[].note"), e.note) } : {}),
      }));
    return out;
  });
  // 영어 · 스페인어 글은 날짜를 월 이름으로 쓴다(12월 3일 → December 3) — 거짓 빨강이 없어야 한다.
  const months = (s: string) => s.replace(/(\d+)월 (\d+)일/g, "December $2").replace(/(\d+)월/g, "December");
  return JSON.stringify({ title: toEn(months(grab("제목"))), subhead: toEn(months(grab("부제"))), body: body.map((b) => (typeof b.text === "string" ? { ...b, text: b.text } : b)) });
}

const SUMMARY: Doc = {
  type: "infographic",
  chart: "summary",
  title: "한눈에 보기",
  items: [
    { value: 1, unit: "위", label: "이번 주 차트", highlight: true },
    { value: 11, unit: "회", label: "연속 발표", note: "발표 기준" },
    { value: 812, unit: "점", label: "Crown Score" },
  ],
};
const TIMELINE: Doc = {
  type: "infographic",
  chart: "timeline",
  title: "대회 흐름",
  events: [
    { date: { y: 2026, m: 12, d: 31 }, title: "마감" },
    { date: { y: 2026, m: 11, d: 26 }, title: "런칭" },
    { date: { y: 2026, m: 12, d: 3 }, title: "첫 발표", note: "첫 주" },
  ],
};
const reply = (fig: Doc, para = "가수 가는 이번 주 차트 1위, 11회 연속 발표에서 812점입니다. 2026년 11월 26일 런칭, 12월 3일 첫 발표, 12월 31일 마감입니다.") =>
  JSON.stringify({
    title: "가수 가 812점으로 첫째",
    subhead: "가수 나 640점",
    blocks: [
      { type: "lead", text: "팬 812점의 무대가 이어졌습니다." },
      { type: "paragraph", text: para },
      fig,
      { type: "paragraph", text: "흐름은 이어집니다." },
      { type: "closer", text: "다음 발표를 기다립니다." },
    ],
  });

function publishDeps(article: Doc) {
  const commits: { patch: Doc; publish: boolean }[] = [];
  const deps: PublishCoreDeps = {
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
    commit: async (_s: string, _r: Doc, patch: Doc, publish: boolean) => {
      commits.push({ patch, publish });
      return true;
    },
  } as unknown as PublishCoreDeps;
  return { deps, commits };
}
const wordsOf = (b: Doc): string[] => [
  String(b.title ?? ""),
  ...((b.items as Doc[] | undefined) ?? []).flatMap((it) => [String(it.label), String(it.unit ?? ""), String(it.note ?? "")]),
  ...((b.events as Doc[] | undefined) ?? []).flatMap((e) => [String(e.title), String(e.note ?? "")]),
];
const dataOf = (b: Doc | undefined) => ({
  items: ((b?.items as Doc[]) ?? []).map((it) => [it.value, it.highlight ?? false]),
  events: ((b?.events as Doc[]) ?? []).map((e) => e.date),
});

describe("NEWS-13 흐름 — 요약 카드 · 타임라인", () => {
  for (const fig of [SUMMARY, TIMELINE]) {
    it(`${fig.chart}: 거름을 지나고 · 빨강 0 · 발행 뒤 영어 · 스페인어 판에 한글 없음 · 숫자 · 날짜는 원문`, async () => {
      const parsed = parseNewsDraftReply(reply(fig));
      const figBlock = parsed.body.find((b) => b.type === "infographic") as unknown as Doc;
      expect(figBlock?.chart).toBe(fig.chart);
      const ko = { title: { ko: parsed.title, en: "", es: "" }, subhead: { ko: parsed.subhead, en: "", es: "" }, body: { ko: parsed.body, en: [], es: [] } };
      expect(checkDraftText(ko).filter((w) => w.rule === "wrong_number")).toEqual([]);

      const f = publishDeps({ status: "draft", ...ko, draftSeed: { kind: "result", data: "x", names: [] } });
      expect(await publishNewsCore("20261229-aaaaaa", f.deps)).toEqual({ outcome: "published" });
      const patch = f.commits[0].patch as { body: Record<"ko" | "en" | "es", ArticleBlock[]>; title: Record<string, string>; subhead: Record<string, string> };
      for (const l of ["en", "es"] as const) {
        const b = patch.body[l].find((x) => x.type === "infographic") as unknown as Doc;
        expect(wordsOf(b).filter((s) => HANGUL.test(s)), `${l} 판에 남은 한국어`).toEqual([]);
        expect(dataOf(b)).toEqual(dataOf(figBlock));
        // 영어 · 스페인어 판은 월 이름이라 타임라인 날짜로 빨강이 나지 않는다(한국어 판만 맞댐).
        const three = { title: patch.title, subhead: patch.subhead, body: patch.body } as unknown as Parameters<typeof checkDraftText>[0];
        expect(checkDraftText(three).filter((w) => w.rule === "wrong_number" && w.lang === l)).toEqual([]);
      }
    });
  }

  it("타임라인은 거름이 시간 순서로 맞춘다", () => {
    const b = parseNewsDraftReply(reply(TIMELINE)).body.find((x) => x.type === "infographic") as unknown as Doc;
    expect((b.events as Doc[]).map((e) => e.title)).toEqual(["런칭", "첫 발표", "마감"]);
  });

  it("타임라인 날짜가 한국어 글에 없으면 그 사건만 빠지고 · 3개 미만이면 그림이 빠진다", () => {
    const four = { ...TIMELINE, events: [...(TIMELINE.events as Doc[]), { date: { y: 2027, m: 1, d: 9 }, title: "다음 대회" }] };
    const b = parseNewsDraftReply(reply(four)).body.find((x) => x.type === "infographic") as unknown as Doc;
    expect((b.events as Doc[]).map((e) => e.title)).toEqual(["런칭", "첫 발표", "마감"]);
    const body = parseNewsDraftReply(reply(TIMELINE, "가수 가는 812점입니다. 2026년 11월 26일 런칭입니다.")).body;
    expect(body.some((x) => x.type === "infographic")).toBe(false);
  });

  it("보탬 ② — 날짜 모양이 섞인 타임라인은 거름이 넣지 않는다", () => {
    const mixed = { ...TIMELINE, events: (TIMELINE.events as Doc[]).map((e, i) => (i === 0 ? { ...e, date: { m: 12, d: 31 } } : e)) };
    expect(parseNewsDraftReply(reply(mixed)).body.some((x) => x.type === "infographic")).toBe(false);
  });

  it("요약 카드 숫자가 글에 없으면 그 카드만 빠진다", () => {
    const b = parseNewsDraftReply(reply({ ...SUMMARY, items: [...(SUMMARY.items as Doc[]), { value: 5, unit: "년", label: "만의 기록" }] })).body.find(
      (x) => x.type === "infographic",
    ) as unknown as Doc;
    expect((b.items as Doc[]).map((it) => it.value)).toEqual([1, 11, 812]);
  });

  it("보탬 ① — 순위 리본 4 · 5위 점수가 글에 없으면 그 항목만 빠지고 빨강이 없다(NEWS-12 남은 빨강)", () => {
    const ribbon = {
      type: "infographic",
      chart: "ribbon",
      title: "순위",
      items: [
        { label: "가수 가", value: 812 },
        { label: "가수 나", value: 640 },
        { label: "가수 다", value: 655 },
        { label: "가수 라", value: 602 },
      ],
    };
    const parsed = parseNewsDraftReply(reply(ribbon, "가수 가는 812점, 가수 나는 640점입니다."));
    const b = parsed.body.find((x) => x.type === "infographic") as unknown as Doc;
    expect((b.items as Doc[]).map((it) => it.value)).toEqual([812, 640]);
    const ko = { title: { ko: parsed.title, en: "", es: "" }, subhead: { ko: parsed.subhead, en: "", es: "" }, body: { ko: parsed.body, en: [], es: [] } };
    expect(checkDraftText(ko).filter((w) => w.rule === "wrong_number")).toEqual([]);
  });

  it("보탬 ① — 원 · 도넛 · 꺾은선은 하나라도 글에 없으면 통째로 빠진다", () => {
    const pie = { type: "infographic", chart: "pie", title: "몫", items: [{ label: "가", value: 60 }, { label: "나", value: 30 }, { label: "다", value: 10 }] };
    const para = "몫은 60%와 30%입니다.";
    expect(parseNewsDraftReply(reply(pie, para)).body.some((x) => x.type === "infographic")).toBe(false);
    expect(parseNewsDraftReply(reply({ ...pie, chart: "donut" }, para)).body.some((x) => x.type === "infographic")).toBe(false);
    const line = { type: "infographic", chart: "line", title: "흐름", points: ["1", "2"], series: [{ label: "가", values: [600, 812] }, { label: "나", values: [500, 777] }] };
    expect(parseNewsDraftReply(reply(line, "가는 812점입니다.")).body.some((x) => x.type === "infographic")).toBe(false);
  });

  it("거름은 제목 · 부제의 숫자도 글로 센다(발행 전 검사와 같은 범위)", () => {
    const out = netAiFigures(
      [{ type: "paragraph", text: "가수 가 812점" } as ArticleBlock, { ...SUMMARY, items: [{ value: 812, unit: "점", label: "a" }, { value: 640, unit: "점", label: "b" }] } as unknown as ArticleBlock],
      { title: "", subhead: "가수 나 640점" },
    );
    expect(out.some((x) => x.type === "infographic")).toBe(true);
  });

  it("외신도 같은 거름 — 요약 카드 글에 없는 카드는 빠진다", () => {
    const press = parsePressReply(
      JSON.stringify({
        ko: {
          title: "외신 종합",
          subhead: "",
          blocks: [
            { type: "lead", text: "가수 가가 1위를 했습니다." },
            { type: "paragraph", text: "11회 연속입니다." },
            { ...SUMMARY },
            { type: "closer", text: "끝." },
          ],
        },
        sources: [],
        photoKeyword: "x",
        names: [],
      }),
    );
    const b = press.body.ko.find((x) => x.type === "infographic") as unknown as Doc;
    expect((b.items as Doc[]).map((it) => it.value)).toEqual([1, 11]);
  });

  it("번역 지시문 — 새 글자를 옮기라고 적고 · 숫자 · 날짜는 원문 · 카드 숫자는 숫자 글자로", () => {
    const p = buildArticleTranslatePrompt({ title: "t", subhead: "", body: [SUMMARY as unknown as ArticleBlock], sourceLang: "ko" }, "en");
    const line = p.split("\n").find((l) => l.startsWith("그림 조각(infographic)은")) ?? "";
    for (const f of ["items[].unit", "items[].note", "events[].title", "events[].note"]) expect(line).toContain(f);
    expect(line).toContain("events[].date");
    expect(p).toContain("숫자 글자로");
  });
});
