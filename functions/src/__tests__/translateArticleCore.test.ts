/**
 * ND-1 §3 #5 — translateArticleCore: Option A 복제 (언어별 개별 호출 + 실패 언어만
 * 원문 fallback + logError). AC 8.
 *
 * Same resilience contract as translateTournamentMetaCore, extended to the block
 * body: ONE call per target language, each returning the full article (title +
 * subhead + body). A per-language failure/parse-error/structural-mismatch falls
 * that WHOLE language back to the source AND logs — a working language is never
 * lost to a sibling's failure (the prod es-slot regression this pattern guards).
 */
import { describe, expect, it, vi } from "vitest";
import {
  translateArticleCore,
  buildArticleTranslatePrompt,
  UNIT_RULE,
  type ArticleBlock,
} from "../core/translateArticleCore";
import {
  TRANSLATION_GLOSSARY,
  UNTRANSLATABLE_PROPER_NOUNS,
} from "../core/displayTerms";

function targetOf(prompt: string): string {
  return ["ko", "en", "es"].find((l) => prompt.includes(`(${l})`)) ?? "??";
}

const sourceBody: ArticleBlock[] = [
  { type: "lead", text: "리드 문장" },
  { type: "stats", items: [{ n: "48", l: "CONTESTANTS" }] },
  { type: "closer", text: "클로저" },
];

// A faithful fake: returns the SAME structure with text fields translated per lang,
// stats.n + matchup proper nouns preserved.
function fakeFor(prompt: string): string {
  const l = targetOf(prompt);
  const body: ArticleBlock[] = [
    { type: "lead", text: `lead-${l}` },
    { type: "stats", items: [{ n: "48", l: `CONTESTANTS-${l}` }] },
    { type: "closer", text: `closer-${l}` },
  ];
  return JSON.stringify({ title: `T-${l}`, subhead: `S-${l}`, body });
}

const base = {
  title: "여름 차트",
  subhead: "48곡이 한 무대에",
  body: sourceBody,
  sourceLang: "ko" as const,
};

/**
 * 번역 층 용어집 (2026-08-08 대표 결정 B). newsPrompts를 고쳐도 여기가 비어 있으면
 * 지칭이 번역 과정에서 흐른다 — 실측: ko "팬"이 es 에서 "aficionados"로 번역됐다.
 * 표시 용어는 소스 언어에서만 정해지는 게 아니라 번역문에서도 고정돼야 한다.
 */
describe("buildArticleTranslatePrompt — 용어집 박제", () => {
  const body: ArticleBlock[] = [{ type: "lead", text: "팬들의 선택" }];
  const input = { title: "제목", subhead: "부제", body, sourceLang: "ko" as const };

  for (const target of ["en", "es"] as const) {
    // NEWS-12(원장 D-172) — AI 가 꺾은선 · 번호 목록을 만들기 시작하면 이 칸들이 지면에 한국어로 남는다.
    it(`${target} 프롬프트 — 그림 조각의 꺾은선 가로 칸 · 선 이름 · 번호 목록 글도 옮길 글자 · 숫자 칸은 원문`, () => {
      const line = buildArticleTranslatePrompt(input, target).split("\n").find((l) => l.startsWith("그림 조각(infographic)은")) ?? "";
      for (const f of ["title", "desc", "note", "items[].label", "items[].text", "points", "series[].label"]) expect(line).toContain(f);
      expect(line).toContain("series[].values");
      expect(line.split("글자만")[1]).toContain("items[].value");
    });

    it(`${target} 프롬프트가 용어집을 담는다`, () => {
      const p = buildArticleTranslatePrompt(input, target);
      expect(p).toContain(TRANSLATION_GLOSSARY);
    });

    it(`${target} 프롬프트가 번역 불가 고유명사를 전부 나열한다`, () => {
      const p = buildArticleTranslatePrompt(input, target);
      for (const noun of UNTRANSLATABLE_PROPER_NOUNS) expect(p).toContain(noun);
    });
  }

  it("지칭을 fan(s)으로 고정하고 대체어를 반례로 금지한다", () => {
    const p = buildArticleTranslatePrompt(input, "es");
    expect(p).toContain('"팬"');
    expect(p).toContain("fan(s)");
    // 실측된 오역들 — 반례로 박아두지 않으면 모델이 자연스러운 쪽으로 흐른다.
    expect(p).toContain("aficionado");
    expect(p).toContain("votante");
    expect(p).toContain("voter");
  });

  it("원문에 Voter가 있어도 번역문에 쓰지 않도록 지시한다", () => {
    const p = buildArticleTranslatePrompt(input, "en");
    expect(p).toContain('"Voter"');
  });

  it("기존 계약(구조 유지·수치/고유명사 원문)을 깨지 않는다", () => {
    const p = buildArticleTranslatePrompt(input, "es");
    expect(p).toContain("블록 구조(type·순서·개수)를 그대로 유지");
    expect(p).toContain("수치(stats.n)와 고유명사(matchups group/title)는 원문 데이터 그대로");
    expect(p).toContain("JSON 외 텍스트 금지");
  });
});

describe("translateArticleCore (Option A — per-language, block-aware)", () => {
  it("keeps source in the source slot, fills both other languages", async () => {
    const r = await translateArticleCore(base, {
      createMessage: vi.fn(async (p: string) => fakeFor(p)),
    });
    expect(r.title.ko).toBe("여름 차트");
    expect(r.title.en).toBe("T-en");
    expect(r.title.es).toBe("T-es");
    expect(r.subhead.es).toBe("S-es");
    expect(r.body.ko).toEqual(sourceBody); // untouched original
    expect((r.body.en[0] as { text: string }).text).toBe("lead-en");
    expect((r.body.es[2] as { text: string }).text).toBe("closer-es");
  });

  it("makes exactly one call per TARGET (2 for ko source), never for source", async () => {
    const createMessage = vi.fn(async (p: string) => fakeFor(p));
    await translateArticleCore(base, { createMessage });
    expect(createMessage).toHaveBeenCalledTimes(2);
    expect(createMessage.mock.calls.map((c) => targetOf(c[0])).sort()).toEqual([
      "en",
      "es",
    ]);
  });

  it("es call rejects → es WHOLE article falls back to source (logged), en intact", async () => {
    const createMessage = vi.fn(async (p: string) => {
      if (targetOf(p) === "es") throw new Error("timeout");
      return fakeFor(p);
    });
    const logError = vi.fn();
    const r = await translateArticleCore(base, { createMessage, logError });
    expect(r.title.en).toBe("T-en");
    expect(r.title.es).toBe("여름 차트"); // source fallback
    expect(r.body.es).toEqual(sourceBody);
    expect(logError).toHaveBeenCalled();
  });

  it("es reply unparseable → fallback + log, en intact", async () => {
    const createMessage = vi.fn(async (p: string) =>
      targetOf(p) === "es" ? "no json here" : fakeFor(p),
    );
    const logError = vi.fn();
    const r = await translateArticleCore(base, { createMessage, logError });
    expect(r.title.en).toBe("T-en");
    expect(r.title.es).toBe("여름 차트");
    expect(logError).toHaveBeenCalled();
  });

  it("structural mismatch (block count differs) → fallback + log", async () => {
    const createMessage = vi.fn(async (p: string) => {
      if (targetOf(p) === "es") {
        return JSON.stringify({
          title: "T-es",
          subhead: "S-es",
          body: [{ type: "lead", text: "only one" }], // wrong length
        });
      }
      return fakeFor(p);
    });
    const logError = vi.fn();
    const r = await translateArticleCore(base, { createMessage, logError });
    expect(r.body.es).toEqual(sourceBody); // rejected → source
    expect(r.body.en).toHaveLength(3);
    expect(logError).toHaveBeenCalled();
  });

  it("block type reordering (type mismatch at index) → fallback + log", async () => {
    const createMessage = vi.fn(async (p: string) => {
      if (targetOf(p) === "en") {
        return JSON.stringify({
          title: "T-en",
          subhead: "S-en",
          body: [
            { type: "closer", text: "swapped" }, // index 0 should be lead
            { type: "stats", items: [{ n: "48", l: "C" }] },
            { type: "lead", text: "x" },
          ],
        });
      }
      return fakeFor(p);
    });
    const logError = vi.fn();
    const r = await translateArticleCore(base, { createMessage, logError });
    expect(r.body.en).toEqual(sourceBody);
    expect(logError).toHaveBeenCalled();
  });

  it("empty title in reply → fallback + log", async () => {
    const createMessage = vi.fn(async (p: string) =>
      targetOf(p) === "es"
        ? JSON.stringify({ title: "", subhead: "S", body: sourceBody })
        : fakeFor(p),
    );
    const logError = vi.fn();
    const r = await translateArticleCore(base, { createMessage, logError });
    expect(r.title.es).toBe("여름 차트");
    expect(logError).toHaveBeenCalled();
  });

  it("throws on empty source title (contract guard)", async () => {
    await expect(
      translateArticleCore(
        { ...base, title: "  " },
        { createMessage: vi.fn(async () => "") },
      ),
    ).rejects.toThrow();
  });
});

// NAME-I18N-1 (원장 D-61) — en·es 번역문이 엔트리 이름을 공식 철자로 쓰게 이름 표를 넘긴다.
describe("buildArticleTranslatePrompt — 엔트리 이름 표기", () => {
  const body: ArticleBlock[] = [{ type: "lead", text: "뉴진스가 정상에" }];
  const names = [{ ko: "뉴진스", en: "NewJeans" }];

  it.each(["en", "es"] as const)("%s 번역에 이름 표가 실린다", (target) => {
    const p = buildArticleTranslatePrompt({ title: "t", subhead: "s", body, sourceLang: "ko", names }, target);
    expect(p).toContain("뉴진스 → NewJeans");
  });

  it("이름 표가 없으면 프롬프트가 지금과 같다", () => {
    const input = { title: "t", subhead: "s", body, sourceLang: "ko" as const };
    expect(buildArticleTranslatePrompt({ ...input, names: [] }, "en")).toBe(buildArticleTranslatePrompt(input, "en"));
  });

  it("ko 로 옮길 때는 싣지 않는다(한글이 정본)", () => {
    const p = buildArticleTranslatePrompt({ title: "t", subhead: "s", body, sourceLang: "en", names }, "ko");
    expect(p).not.toContain("→ NewJeans");
  });

  it("translateArticleCore 는 이름 표를 각 언어 호출에 넘긴다", async () => {
    const seen: string[] = [];
    await translateArticleCore(
      { title: "t", subhead: "s", body: sourceBody, sourceLang: "ko", names },
      {
        createMessage: async (p: string) => {
          seen.push(p);
          return fakeFor(p);
        },
      },
    );
    expect(seen).toHaveLength(2);
    for (const p of seen) expect(p).toContain("뉴진스 → NewJeans");
  });
});

/** NEWS-4 PR 4a — 그림 조각: 글자(제목 · 설명 · 항목 이름 · 아래 설명)만 옮기고 숫자 · 종류 · 강조 · 기준값은 원문 그대로. */
describe("translateArticleCore — 그림 조각", () => {
  const body: ArticleBlock[] = [
    { type: "lead", text: "리드" },
    { type: "infographic", chart: "bar", title: "선두", desc: "12월 10일 발표", note: "Crown Score 기준", max: 1000, items: [{ label: "가수 A", value: 812, highlight: true }, { label: "가수 B", value: 640 }] },
    { type: "closer", text: "클로저" },
  ];
  it("번역 답이 숫자를 바꿔도 원문 숫자가 남고 글자만 옮겨진다", async () => {
    const createMessage = vi.fn(async (prompt: string) => {
      const l = targetOf(prompt);
      return JSON.stringify({
        title: `T-${l}`,
        subhead: `S-${l}`,
        body: [
          { type: "lead", text: `lead-${l}` },
          { type: "infographic", chart: "pie", title: `Leaders-${l}`, desc: `desc-${l}`, note: `note-${l}`, max: 5, items: [{ label: `A-${l}`, value: 999 }, { label: `B-${l}`, value: 1 }] },
          { type: "closer", text: `closer-${l}` },
        ],
      });
    });
    const out = await translateArticleCore({ title: "제목", subhead: "부제", body, sourceLang: "ko" }, { createMessage });
    expect(out.body.en[1]).toEqual({
      type: "infographic",
      chart: "bar",
      title: "Leaders-en",
      desc: "desc-en",
      note: "note-en",
      max: 1000,
      items: [{ label: "A-en", value: 812, highlight: true }, { label: "B-en", value: 640 }],
    });
    expect(out.body.ko[1]).toEqual(body[1]);
  });
  it("번역 지시문이 그림 숫자를 그대로 두라고 말한다", () => {
    expect(buildArticleTranslatePrompt({ title: "제목", subhead: "", body, sourceLang: "ko" }, "en")).toContain("items[].value");
  });
});

/** NEWS-6 — 새 모양이 번역 길에 들어와도 깨지지 않는다: 글자만 옮기고 숫자 · 종류 · 강조는 원문 그대로. */
describe("translateArticleCore — NEWS-6 새 모양", () => {
  const line = { type: "infographic", chart: "line", title: "흐름", points: ["1주", "2주"], series: [{ label: "가수 A", values: [500, 812], highlight: true }] } as ArticleBlock;
  const list = { type: "infographic", chart: "list", title: "요약", items: [{ label: "1위", text: "812점", highlight: true }, { label: "둘째" }] } as ArticleBlock;
  const body: ArticleBlock[] = [{ type: "lead", text: "리드" }, line, list, { type: "closer", text: "클로저" }];
  it("가로 칸 · 선 이름 · 목록 글을 옮기고 숫자는 남긴다 · 답이 비면 원문", async () => {
    const createMessage = vi.fn(async (prompt: string) => {
      const l = targetOf(prompt);
      return JSON.stringify({
        title: `T-${l}`,
        subhead: `S-${l}`,
        body: [
          { type: "lead", text: `lead-${l}` },
          { type: "infographic", chart: "bar", title: `Flow-${l}`, points: [`W1-${l}`], series: [{ label: `A-${l}`, values: [1, 1] }] },
          { type: "infographic", chart: "list", title: `Sum-${l}`, items: [{ label: `First-${l}`, text: `812 pts-${l}` }] },
          { type: "closer", text: `closer-${l}` },
        ],
      });
    });
    const out = await translateArticleCore({ title: "제목", subhead: "부제", body, sourceLang: "ko" }, { createMessage });
    expect(out.body.en[1]).toEqual({ ...line, title: "Flow-en", points: ["W1-en", "2주"], series: [{ label: "A-en", values: [500, 812], highlight: true }] });
    expect(out.body.en[2]).toEqual({ ...list, title: "Sum-en", items: [{ label: "First-en", text: "812 pts-en", highlight: true }, { label: "둘째" }] });
  });
});

/**
 * 2026-12-19 실측 — 20261210-d138a6 를 다시 번역하자 리센느 → Lisenne · Lisne, 원이 → Wonyi, 채널 이름
 * '안녕하세요원이입니다잘부탁드립니다' → "Hola, soy Wonyi" 로 망가졌다. 이름은 공식 영문 표기(이름 표 · 직전 판)를 쓰고,
 * 소리 나는 대로 옮기거나 뜻으로 풀지 않는다.
 */
describe("buildArticleTranslatePrompt — 고유명사 규칙 · 공식 영문 이름 · 직전 판", () => {
  const body: ArticleBlock[] = [{ type: "lead", text: "리센느 원이의 채널 '안녕하세요원이입니다잘부탁드립니다'가 1위에 올랐습니다." }];
  const names = [
    { ko: "리센느", en: "RESCENE" },
    { ko: "원이", en: "Won-i" },
  ];
  const previous = {
    en: {
      title: "'안녕하세요원이입니다잘부탁드립니다' Named Top Korean YouTube Creator of 2026",
      subhead: "YouTube ranked RESCENE member Won-i's personal channel first",
      body: [{ type: "lead", text: "The channel belongs to Won-i, a member of RESCENE." }] as ArticleBlock[],
    },
  };

  it.each(["en", "es"] as const)("%s — 리센느 → RESCENE · 원이 → Won-i 가 이름 표에 실린다", (target) => {
    const p = buildArticleTranslatePrompt({ title: "t", subhead: "s", body, sourceLang: "ko", names }, target);
    expect(p).toContain("리센느 → RESCENE");
    expect(p).toContain("원이 → Won-i");
  });

  it.each(["en", "es"] as const)("%s — 고유명사를 소리 나는 대로 옮기거나 뜻으로 풀지 않는다는 줄이 언제나 실린다", (target) => {
    const p = buildArticleTranslatePrompt({ title: "t", subhead: "s", body, sourceLang: "ko" }, target);
    expect(p).toContain("고유명사를 소리 나는 대로 옮기거나 뜻으로 풀지 않는다");
  });

  it("ko 로 옮길 때는 고유명사 줄 · 직전 판을 싣지 않는다", () => {
    const p = buildArticleTranslatePrompt({ title: "t", subhead: "s", body, sourceLang: "en", names, previous }, "ko");
    expect(p).not.toContain("고유명사를 소리 나는 대로");
    expect(p).not.toContain("직전 판");
  });

  it.each(["en", "es"] as const)("%s — 직전 영어 판이 이름 철자 참고로 실린다(스페인어 판이 없으면 영어 판)", (target) => {
    const p = buildArticleTranslatePrompt({ title: "t", subhead: "s", body, sourceLang: "ko", previous }, target);
    expect(p).toContain("직전 판");
    expect(p).toContain("The channel belongs to Won-i, a member of RESCENE.");
  });

  it("스페인어 직전 판이 있으면 스페인어 번역에는 그 판이 실린다", () => {
    const es = { title: "T-es", subhead: "S-es", body: [{ type: "lead", text: "El canal de Won-i (RESCENE)." }] as ArticleBlock[] };
    const p = buildArticleTranslatePrompt({ title: "t", subhead: "s", body, sourceLang: "ko", previous: { ...previous, es } }, "es");
    expect(p).toContain("El canal de Won-i (RESCENE).");
    expect(p).not.toContain("The channel belongs to Won-i");
  });

  it("직전 판의 사진 조각 · 숫자 칸은 싣지 않는다(글자만)", () => {
    const prev = { en: { title: "T", subhead: "S", body: [{ type: "photo", photo: { photoId: "p9", url: "https://x/secret.jpg", credit: "c" } }, { type: "lead", text: "Lead." }] as unknown as ArticleBlock[] } };
    const p = buildArticleTranslatePrompt({ title: "t", subhead: "s", body, sourceLang: "ko", previous: prev }, "en");
    expect(p).toContain("Lead.");
    expect(p).not.toContain("secret.jpg");
  });
});

// ── TIOZ-CHECK-1(2026-12-22) — 대회 공식 이름(스페인어 칸) · 횟수와 기간 단위 ──────────────────────
describe("buildArticleTranslatePrompt — TIOZ-CHECK-1", () => {
  const body = [{ type: "lead" as const, text: "본문" }];
  const names = [{ ko: "러브 옵션", en: "Love Options", es: "Opciones de amor" }, { ko: "뉴진스", en: "NewJeans" }];
  const p = (target: "en" | "es" | "ko", sourceLang: "ko" | "en" = "ko") =>
    buildArticleTranslatePrompt({ title: "t", subhead: "s", body, sourceLang, names }, target);
  it("스페인어 판은 스페인어 공식 이름을 쓴다 · 없으면 영어 공식 이름", () => {
    expect(p("es")).toContain("  - 러브 옵션 → Opciones de amor");
    expect(p("es")).toContain("  - 뉴진스 → NewJeans");
    expect(p("en")).toContain("  - 러브 옵션 → Love Options");
  });
  it("영어 · 스페인어 지시문에 횟수와 기간 단위 줄 · 한국어로 옮길 때는 없다", () => {
    expect(p("en")).toContain(UNIT_RULE);
    expect(p("es")).toContain(UNIT_RULE);
    expect(UNIT_RULE).toBe("횟수와 기간의 단위를 바꾸지 않는다(발표 14회는 14주가 아니다)");
    expect(p("ko", "en")).not.toContain(UNIT_RULE);
    // 진짜 AI 측정(2026-12-22) — 위 한 줄만으로는 제목 "14회 연속"이 "14 semanas" 로 나왔다(6번 중 5번). 횟수 낱말을 함께 적는다.
    expect(p("es")).toContain("숫자 — 횟수와 기간의 단위를 바꾸지 않는다(발표 14회는 14주가 아니다). '회 · 번'은 횟수로 옮긴다(times · veces) — 원문에 없는 주 · 달 · 일로 바꾸지 않는다.");
  });
});
