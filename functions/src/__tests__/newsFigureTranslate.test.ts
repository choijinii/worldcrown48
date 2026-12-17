/**
 * NEWS-7 ② — 그림 · 요약 띠 글자 자동 번역(대표 승인 2026-12-14).
 * 인포그래픽(일곱 모양) · 요약 띠를 넣거나 고쳐 저장하면 글자만 영어 · 스페인어로 옮긴다.
 * 숫자 · 종류 · 강조는 원문 값 그대로 · EN · ES 탭에서 직접 고친 글자는 덮어쓰지 않는다 · 실패하면 한국어 글자 그대로(노랑이 잡는다).
 */
import { describe, expect, it, vi } from "vitest";
import {
  FIGURE_TRANSLATE_DAILY_LIMIT,
  applyFigureText,
  buildFigureTranslatePrompt,
  parseFigureTranslateReply,
  planFigureTranslation,
  runFigureTranslate,
  type FigureTranslateDeps,
} from "../core/newsFigureTranslateCore";
import type { ArticleBlock, LocalizedBlocks } from "../core/translateArticleCore";

const lead = (text: string): ArticleBlock => ({ type: "lead", text });
const bar = (title: string, labels: string[], values = labels.map((_, i) => (i + 1) * 10)): ArticleBlock => ({
  type: "infographic",
  chart: "bar",
  title,
  desc: "12월 14일 발표",
  items: labels.map((label, i) => ({ label, value: values[i], ...(i === 0 ? { highlight: true } : {}) })),
});
const band = (kicker: string, title: string, subtitle: string): ArticleBlock => ({ type: "hero", kicker, title, subtitle });
const three = (ko: ArticleBlock[], en: ArticleBlock[] = ko, es: ArticleBlock[] = ko): LocalizedBlocks => ({ ko, en, es });
const doc = (body: LocalizedBlocks) => ({ status: "draft", body });

describe("planFigureTranslation — 옮길 글자 고르기", () => {
  it("넣은 그대로(영어 · 스페인어 판이 한국어 글자와 같음) — 한글이 든 글자를 모두 옮긴다", () => {
    const fig = bar("구독자 순위", ["서인영", "BTS"]);
    const jobs = planFigureTranslation(undefined, doc(three([lead("리드"), fig])));
    const en = jobs.filter((j) => j.lang === "en").map((j) => j.src);
    expect(en).toEqual(["구독자 순위", "12월 14일 발표", "서인영"]);
    expect(jobs.filter((j) => j.lang === "es")).toHaveLength(3);
  });

  it("한글이 없는 글자(BTS)는 옮기지 않는다 — AI 를 부르지 않는다", () => {
    const fig: ArticleBlock = { type: "infographic", chart: "bar", title: "Top 2", items: [{ label: "BTS", value: 2 }, { label: "IVE", value: 1 }] };
    const jobs = planFigureTranslation(undefined, doc(three([fig])));
    expect(jobs).toEqual([]);
  });

  it("영어 탭에서 직접 고친 글자(한국어와 다름)는 그대로 둔다", () => {
    const ko = [bar("구독자 순위", ["서인영"])];
    const en = [bar("Subscriber ranking (mine)", ["서인영"])];
    const jobs = planFigureTranslation(undefined, doc(three(ko, en, ko)));
    const enSrc = jobs.filter((j) => j.lang === "en").map((j) => j.src);
    expect(enSrc).toEqual(["12월 14일 발표", "서인영"]);
  });

  const auto = { figureAuto: { en: ["Subscriber ranking", "Seo In-young"], es: ["Ranking", "Seo In-young"] } };
  const enRows = (title: string) => [bar(title, ["Seo In-young"])];

  it("한국어 칸을 고쳐 저장 — 서버가 옮겨 적은 영어 · 스페인어 글자면 그 칸만 다시 옮긴다", () => {
    const before = { ...doc(three([bar("구독자 순위", ["서인영"])], enRows("Subscriber ranking"), [bar("Ranking", ["Seo In-young"])])), ...auto };
    const after = { ...doc(three([bar("누적 구독자 순위", ["서인영"])], enRows("Subscriber ranking"), [bar("Ranking", ["Seo In-young"])])), ...auto };
    const jobs = planFigureTranslation(before, after);
    expect(jobs.filter((j) => j.src === "누적 구독자 순위").map((j) => j.lang).sort()).toEqual(["en", "es"]);
    expect(jobs.some((j) => j.src === "서인영")).toBe(false);
  });

  it("영어 탭에서 사람이 고친 글자(서버 목록에 없음)는 한국어를 고쳐도 덮어쓰지 않는다", () => {
    const before = { ...doc(three([bar("구독자 순위", ["서인영"])], enRows("Subscribers (desk)"), [bar("Ranking", ["Seo In-young"])])), ...auto };
    const after = { ...doc(three([bar("누적 구독자 순위", ["서인영"])], enRows("Subscribers (desk)"), [bar("Ranking", ["Seo In-young"])])), ...auto };
    const jobs = planFigureTranslation(before, after).filter((j) => j.src === "누적 구독자 순위");
    expect(jobs.map((j) => j.lang)).toEqual(["es"]);
  });

  it("한국어와 영어가 한 번에 함께 바뀐 쓰기([다시 발행]으로 옮겨진 글)는 다시 옮기지 않는다", () => {
    const before = { ...doc(three([bar("구독자 순위", ["서인영"])], enRows("Old ranking"), [bar("Ranking", ["Seo In-young"])])), figureAuto: { en: ["Subscriber ranking"], es: [] } };
    const after = { ...doc(three([bar("누적 구독자 순위", ["서인영"])], enRows("Subscriber ranking"), [bar("Ranking", ["Seo In-young"])])), figureAuto: { en: ["Subscriber ranking"], es: [] } };
    expect(planFigureTranslation(before, after).filter((j) => j.lang === "en" && j.src === "누적 구독자 순위")).toEqual([]);
  });

  it("한국어가 그대로면 서버 글자도 다시 옮기지 않는다", () => {
    const d = { ...doc(three([bar("구독자 순위", ["서인영"])], enRows("Subscriber ranking"), [bar("Ranking", ["Seo In-young"])])), ...auto };
    expect(planFigureTranslation(d, d).some((j) => j.src === "구독자 순위")).toBe(false);
  });

  it("요약 띠 — 머리 글자 · 제목 · 설명 한 줄", () => {
    const jobs = planFigureTranslation(undefined, doc(three([band("요약", "서인영 100만", "9개월 만에")])));
    expect(jobs.filter((j) => j.lang === "en").map((j) => j.path.join("."))).toEqual(["kicker", "title", "subtitle"]);
  });

  it("꺾은선 가로 칸 · 선 이름 · 번호 목록 글도 옮긴다", () => {
    const line: ArticleBlock = { type: "infographic", chart: "line", title: "흐름", points: ["1주", "2주"], series: [{ label: "선택율", values: [1, 2] }] };
    const list: ArticleBlock = { type: "infographic", chart: "list", title: "정리", items: [{ label: "첫째", text: "설명 글" }, { label: "둘째" }] };
    const paths = planFigureTranslation(undefined, doc(three([line, list])))
      .filter((j) => j.lang === "en")
      .map((j) => `${j.block}:${j.path.join(".")}`);
    expect(paths).toEqual(["0:title", "0:points.0", "0:points.1", "0:series.0.label", "1:title", "1:items.0.label", "1:items.0.text", "1:items.1.label"]);
  });

  it("세 언어 조각 차례가 다르거나 그림 모양이 다르면 그 판은 건드리지 않는다", () => {
    const ko = [bar("구독자", ["가", "나"])];
    expect(planFigureTranslation(undefined, doc(three(ko, [lead("x"), ...ko], ko))).every((j) => j.lang === "es")).toBe(true);
    expect(planFigureTranslation(undefined, doc(three(ko, [bar("구독자", ["가"])], ko))).every((j) => j.lang === "es")).toBe(true);
  });

  it("글 조각(리드 · 문단)은 옮기지 않는다", () => {
    expect(planFigureTranslation(undefined, doc(three([lead("한국어 리드")])))).toEqual([]);
  });
});

describe("프롬프트 · 답 읽기", () => {
  it("프롬프트 — 대상 언어 · 용어집 · 줄 수 · JSON 배열", () => {
    const p = buildFigureTranslatePrompt("en", ["구독자 순위", "선택율"]);
    expect(p).toContain("English");
    expect(p).toContain("Pick rate");
    expect(p).toContain('["구독자 순위","선택율"]');
  });

  it("답 — 같은 수의 글자 배열만 받는다", () => {
    expect(parseFigureTranslateReply('```json\n["Ranking","Pick rate"]\n```', 2)).toEqual(["Ranking", "Pick rate"]);
    expect(parseFigureTranslateReply('["Ranking"]', 2)).toBeNull();
    expect(parseFigureTranslateReply('["Ranking",""]', 2)).toBeNull();
    expect(parseFigureTranslateReply("not json", 1)).toBeNull();
  });
});

describe("applyFigureText — 글자만 바꾼다", () => {
  it("숫자 · 종류 · 강조는 그대로", () => {
    const body = three([bar("구독자", ["서인영", "BTS"], [7, 3])]);
    const jobs = planFigureTranslation(undefined, doc(body)).filter((j) => j.lang === "en");
    const out = applyFigureText(body, "en", jobs, ["Subscribers", "Dec 14", "Seo In-young"]);
    expect(out.en[0]).toEqual({
      type: "infographic",
      chart: "bar",
      title: "Subscribers",
      desc: "Dec 14",
      items: [
        { label: "Seo In-young", value: 7, highlight: true },
        { label: "BTS", value: 3 },
      ],
    });
    expect(out.ko).toBe(body.ko);
    expect(out.es).toBe(body.es);
  });
});

describe("runFigureTranslate — 한 번 저장에 언어마다 한 번", () => {
  const deps = (reply: (p: string) => string, reserve = true): FigureTranslateDeps & { calls: string[] } => {
    const calls: string[] = [];
    return {
      calls,
      reserveCall: vi.fn(async () => reserve),
      createMessage: vi.fn(async (p: string) => {
        calls.push(p);
        return reply(p);
      }),
    };
  };

  it("영어 · 스페인어 각각 한 번 부르고 본문을 돌려준다", async () => {
    const d = deps((p) => (p.includes("English") ? '["Subscribers","Dec 14","Seo In-young"]' : '["Suscriptores","14 dic","Seo In-young"]'));
    const r = await runFigureTranslate(undefined, doc(three([bar("구독자", ["서인영"])])), d);
    expect(d.calls).toHaveLength(2);
    expect((r!.body.en[0] as { title: string }).title).toBe("Subscribers");
    expect((r!.body.es[0] as { title: string }).title).toBe("Suscriptores");
    expect((r!.body.ko[0] as { title: string }).title).toBe("구독자");
    // 서버가 옮겨 적은 글자를 기억한다(다음에 한국어를 고치면 이 글자만 다시 옮긴다)
    expect(r!.figureAuto.en).toEqual(["Subscribers", "Dec 14", "Seo In-young"]);
    expect(r!.figureAuto.es).toEqual(["Suscriptores", "14 dic", "Seo In-young"]);
  });

  it("옮길 것이 없으면 null(부르지 않음)", async () => {
    const d = deps(() => "[]");
    expect(await runFigureTranslate(undefined, doc(three([lead("리드")])), d)).toBeNull();
    expect(d.calls).toHaveLength(0);
  });

  it("한 언어가 실패하면 그 언어는 한국어 그대로 · 다른 언어는 옮긴다", async () => {
    const d = deps((p) => (p.includes("English") ? "oops" : '["Suscriptores","14 dic","Seo In-young"]'));
    const r = await runFigureTranslate(undefined, doc(three([bar("구독자", ["서인영"])])), d);
    expect((r!.body.en[0] as { title: string }).title).toBe("구독자");
    expect((r!.body.es[0] as { title: string }).title).toBe("Suscriptores");
  });

  it("하루 상한에 닿으면 부르지 않고 null", async () => {
    const d = deps(() => "[]", false);
    expect(await runFigureTranslate(undefined, doc(three([bar("구독자", ["서인영"])])), d)).toBeNull();
    expect(d.calls).toHaveLength(0);
  });

  it("AI 가 던지면 null(한국어 그대로 · 노랑이 잡는다)", async () => {
    const d = deps(() => {
      throw new Error("down");
    });
    expect(await runFigureTranslate(undefined, doc(three([bar("구독자", ["서인영"])])), d)).toBeNull();
  });

  it("하루 상한 값", () => {
    expect(FIGURE_TRANSLATE_DAILY_LIMIT).toBe(100);
  });
});
