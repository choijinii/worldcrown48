/**
 * NEWS-1 · 5층 생성 뒤 검사 (결정 G) — 경고만 남기고 발행을 막지 않는다.
 * 검사 1 금지 낱말(3언어 · 대표 승인 목록 2026-11-27) · 검사 2 사실과 다른 숫자 · 검사 3 허용 목록 밖 퍼센트.
 */
import { describe, expect, it } from "vitest";
import { checkDraftText, findForbidden, findRateClaims, findRateNames, findWrongNumbers } from "../core/newsCheck";
import type { ArticleBlock } from "../_news/articleDoc";

const words = (lang: "ko" | "en" | "es", s: string) => findForbidden(lang, s);

describe("검사 1 금지 낱말", () => {
  it.each([
    ["ko", "팬들의 투표가 몰렸다", "투표"],
    ["ko", "48개 팀의 애정 전쟁 시작", "전쟁"],
    ["ko", "참가자 48명이 모였다", "참가자"],
    ["ko", "단 1표 차이", "표"],
    ["ko", "표를 던졌다", "표"],
    ["ko", "첫 경기부터 뜨겁다", "경기"],
    ["ko", "월드컵처럼 뜨겁다", "월드컵"],
    ["ko", "왕좌를 노린다", "왕좌"],
    ["en", "Fans cast their votes", "votes"],
    ["en", "48 candidates on one stage", "candidates"],
    ["en", "the battle begins", "battle"],
    ["en", "a fan war", "war"],
    ["en", "Official ranking", "Official"],
    ["en", "like the World Cup", "World Cup"],
    ["es", "los votos de los fans", "votos"],
    ["es", "48 candidatos", "candidatos"],
    ["es", "una guerra de cariño", "guerra"],
    ["es", "la batalla final", "batalla"],
    ["es", "como el Mundial", "Mundial"],
  ] as const)("%s 「%s」 → %s", (lang, s, hit) => {
    expect(words(lang, s)).toContain(hit);
  });

  it.each([
    ["ko", "대표 그룹이 신곡을 발표하며 표시된 순위"],
    ["ko", "이상형 월드컵 방식으로 고른다"],
    ["ko", "ROUND OF 48의 Match 24개에서 팬의 선택이 이어졌다"],
    ["ko", "경기도 출신 아티스트"],
    ["en", "the official music video"],
    ["en", "fans keep choosing"],
    ["en", "a warm welcome"],
    ["es", "el video oficial"],
    ["es", "los fans eligen"],
  ] as const)("%s 「%s」 → 안 걸림", (lang, s) => {
    expect(words(lang, s)).toEqual([]);
  });
});

describe("검사 2 사실과 다른 숫자", () => {
  it.each([
    "첫 라운드는 48개 팀이 16경기로 나뉘어",
    "16강에 오른 팀",
    "8강 진출",
    "ROUND OF 16 begins",
    "the QUARTERFINAL round",
    "SEMIFINAL",
    "참가 엔트리 48명",
    "48 entries split into 16 matches",
    "ROUND OF 48의 Match 16개",
  ])("「%s」 → 잡힘", (s) => {
    expect(findWrongNumbers(s).length).toBeGreaterThan(0);
  });

  it.each([
    "ROUND OF 48의 Match 24개",
    "ROUND OF 24(Match 12개)를 지나",
    "48 entries meet in 24 Matches",
    "엔트리 48개가 한 무대에",
    "ROUND OF 6의 Match 3개",
    "THE FINAL에서 셋 중 하나",
  ])("「%s」 → 통과", (s) => {
    expect(findWrongNumbers(s)).toEqual([]);
  });
});

describe("검사 3 순위와 연결된 비정본 이름(대표 2026-11-28 · 옛 퍼센트 검사를 대신함)", () => {
  it.each([
    ["ko", "점유율 64.2%로 1위", "점유율"],
    ["ko", "선택 비율이 가장 높았다", "선택 비율"],
    ["ko", "승률 15%", "승률"],
    ["ko", "1등 비율 31.0%", "1등 비율"],
    ["ko", "점유률 71.8%", "점유률"],
    ["ko", "선택률 64.2%로 1위", "선택률"],
    ["ko", "우승률 31.0%", "우승률"],
    ["ko", "순위점수률 77%", "순위점수률"],
    ["en", "a vote rate of 60%", "vote rate"],
    ["es", "una tasa de votos del 60 %", "tasa de votos"],
  ] as const)("(가) %s 「%s」 → rate_name %s", (lang, s, hit) => {
    expect(findRateNames(lang, s)).toContain(hit);
  });

  it.each([
    ["ko", "순위를 결정한 화제율 30%", "화제율"],
    ["ko", "조회율이 Crown Score를 끌어올렸다", "조회율"],
    ["en", "an engagement rate that decided the ranking", "engagement rate"],
    ["es", "la tasa de audiencia que determinó la clasificación", "tasa de audiencia"],
  ] as const)("(나) %s 「%s」 → rate_claim %s", (lang, s, hit) => {
    expect(findRateClaims(lang, s)).toContain(hit);
  });

  it.each([
    ["ko", "인도 크리에이터의 멤버십 수익은 전년 동기 대비 25% 넘게 늘었다."],
    ["ko", "집계에서 이용자의 85%는 해외 팬으로 나타났다."],
    ["ko", "선택율 64.2% · 우승율 31.0% · 순위점수율 77.0%로 1위를 지켰다."],
    ["ko", "순위점수율이 순위를 끌어올렸다."],
    ["en", "revenue rose more than 25% year on year"],
    ["es", "el 85 % de los usuarios eran fans del extranjero"],
    // RATE-1 결정 L — 영어 · 스페인어 정본 이름(여러 낱말)은 통과 · 보통 낱말 picks · elecciones 도 통과
    ["en", "A Pick rate of 64.2% and a Champion rate of 31.0% kept them No. 1."],
    ["en", "Their Placement score rate of 77% pushed the Crown Score to 812."],
    ["en", "Crown Score is rated out of 1,000 — shaped entirely by fans' picks."],
    ["en", "Fans' picks decided the ranking."],
    ["es", "Una Tasa de elección del 64,2 % y una Tasa de campeón del 31,0 % lo mantuvieron n.º 1."],
    ["es", "La Tasa de puntuación por posición del 77 % impulsó la clasificación."],
    ["es", "Crown Score va de 0 a 1000 y lo deciden las elecciones de los fans."],
  ] as const)("순위와 관계없는 퍼센트 · 정본 이름은 통과 — %s 「%s」", (lang, s) => {
    expect(findRateNames(lang, s)).toEqual([]);
    expect(findRateClaims(lang, s)).toEqual([]);
  });

  // RATE-1 결정 L(대표 2026-11-28) — 옛 화면 낱말 · 11/27 안은 정본이 아니다. 비율 자리(퍼센트 옆)에서만 잡는다.
  it.each([
    ["en", "Reach 40%", "Reach"],
    ["en", "Wins of 31.0%", "Wins"],
    ["en", "64.2% Picks", "Picks"],
    ["en", "a Share of 64.2%", "Share"],
    ["en", "a win rate of 31%", "win rate"],
    ["en", "a share rate of 64%", "share rate"],
    ["es", "Alcance 40 %", "Alcance"],
    ["es", "Victorias del 31,0 %", "Victorias"],
    ["es", "64,2 % de Elecciones", "Elecciones"],
    ["es", "una Cuota del 64,2 %", "Cuota"],
    ["es", "una tasa de victorias del 31 %", "tasa de victorias"],
  ] as const)("(가) 결정 L 비정본 %s 「%s」 → rate_name %s", (lang, s, hit) => {
    expect(findRateNames(lang, s)).toContain(hit);
  });
});

it("숫자 칸 라벨이 비정본 이름 그대로면 rate_name(en · es)", () => {
  const w = checkDraftText({
    title: { ko: "", en: "", es: "" },
    subhead: { ko: "", en: "", es: "" },
    body: {
      ko: [],
      en: [{ type: "stats", items: [{ n: "64.2%", l: "PICKS" }, { n: "64.2%", l: "Pick rate" }] }],
      es: [{ type: "stats", items: [{ n: "64,2 %", l: "Cuota" }, { n: "64,2 %", l: "Tasa de elección" }] }],
    },
  } as never);
  expect(w.filter((x) => x.rule === "rate_name").map((x) => `${x.lang}:${x.match}`)).toEqual(["en:PICKS", "es:Cuota"]);
});

describe("checkDraftText — 제목 · 부제 · 본문 3언어", () => {
  const body = (text: string): ArticleBlock[] => [
    { type: "lead", text },
    { type: "stats", items: [{ n: "48", l: "엔트리" }] },
    { type: "closer", text: "끝" },
  ];
  it("합격선 — 「16경기」 · 「애정 전쟁」 · 「투표」 셋 다 잡힘(자리 · 언어 포함)", () => {
    const w = checkDraftText({
      title: { ko: "48개 팀의 애정 전쟁 시작", en: "Love war", es: "Guerra" },
      subhead: { ko: "팬들의 투표", en: "", es: "" },
      body: { ko: body("첫 라운드는 48개 팀이 16경기로 나뉘어"), en: body("fans"), es: body("fans") },
    });
    expect(w).toEqual(
      expect.arrayContaining([
        { rule: "forbidden_word", lang: "ko", field: "title", match: "전쟁" },
        { rule: "forbidden_word", lang: "ko", field: "subhead", match: "투표" },
        { rule: "wrong_number", lang: "ko", field: "body.0", match: expect.stringContaining("16") },
        { rule: "forbidden_word", lang: "en", field: "title", match: "war" },
        { rule: "forbidden_word", lang: "es", field: "title", match: "Guerra" },
      ]),
    );
  });
  it("맞는 글은 경고 0", () => {
    const ok = body("ROUND OF 48의 Match 24개, 팬의 선택이 시작됐다.");
    expect(
      checkDraftText({ title: { ko: "설렘의 첫날", en: "First day", es: "Primer día" }, subhead: { ko: "", en: "", es: "" }, body: { ko: ok, en: ok, es: ok } }),
    ).toEqual([]);
  });
  it("matchups · hero · stats 라벨도 본다", () => {
    const w = checkDraftText({
      title: { ko: "제목", en: "t", es: "t" },
      subhead: { ko: "", en: "", es: "" },
      body: {
        ko: [
          { type: "hero", kicker: "배틀", title: "t", subtitle: "s" },
          { type: "matchups", pairs: [], note: "앙숙의 만남" },
        ],
        en: [],
        es: [],
      },
    });
    expect(w.map((x) => [x.field, x.match])).toEqual([
      ["body.0", "배틀"],
      ["body.1", "앙숙"],
    ]);
  });
});

describe("checkDraftText — 퍼센트 경고 없음 · 비정본 이름 경고(대표 2026-11-28)", () => {
  const one = (ko: string) => ({ title: { ko: "제목", en: "t", es: "t" }, subhead: { ko: "", en: "", es: "" }, body: { ko: [{ type: "lead" as const, text: ko }], en: [], es: [] } });
  it("외신 인용 퍼센트는 경고 0", () => {
    // 번역 판이 빈 시험 글이라 세 판 맞대기(lang_mismatch · NEWS-3)는 빼고 본다
    expect(checkDraftText(one("수익은 전년보다 25% 넘게 늘었고, 이용자의 85%는 해외 팬이었다.")).filter((w) => w.rule !== "lang_mismatch")).toEqual([]);
  });
  it("점유율 → rate_name · 순위를 결정한 화제율 → rate_claim", () => {
    expect(checkDraftText(one("점유율 64.2%. 순위를 결정한 화제율 30%.")).filter((w) => w.rule !== "lang_mismatch")).toEqual([
      { rule: "rate_name", lang: "ko", field: "body.0", match: "점유율" },
      { rule: "rate_claim", lang: "ko", field: "body.0", match: "화제율" },
    ]);
  });
});

it("비정본 철자가 순위 문장에 있어도 경고는 rate_name 하나(rate_claim 으로 겹치지 않음)", () => {
  expect(findRateClaims("ko", "선택률이 순위를 결정했다.")).toEqual([]);
  expect(findRateNames("ko", "선택률이 순위를 결정했다.")).toEqual(["선택률"]);
});

// RATE-1 PR A 7번(덧붙임 2026-11-28 21:20) — 바깥 출처에서 인용한 숫자는 출처가 있으면 쓴다(외신 킥 v0.2 결정 5 · D-108).
it("외신 인용 숫자(조회수 · 판매량 · 바깥 차트 순위 · 퍼센트)가 든 초안 — 경고 0", () => {
  const w = checkDraftText({
    title: { ko: "빌보드 핫 100 3위", en: "No. 3 on the Billboard Hot 100", es: "Puesto 3 en el Billboard Hot 100" },
    subhead: { ko: "뮤직비디오 조회수 1억 2천만 회", en: "120 million music video views", es: "120 millones de reproducciones" },
    body: {
      ko: [
        { type: "paragraph", text: "빌보드에 따르면 이 곡은 핫 100에서 3위에 올랐고, 첫 주 판매량은 41만 장이었다." },
        { type: "paragraph", text: "유튜브 집계로 뮤직비디오 조회수는 24시간 만에 1억 2천만 회를 넘었고, 시청자의 62%가 해외였다." },
      ],
      en: [{ type: "paragraph", text: "According to Billboard, the song hit No. 3 on the Hot 100, with first-week sales of 410,000 copies and 62% of views from overseas." }],
      es: [{ type: "paragraph", text: "Según Billboard, la canción llegó al puesto 3 del Hot 100, con 410.000 copias vendidas y el 62 % de las vistas desde el extranjero." }],
    },
  } as never);
  expect(w).toEqual([]);
});

// ── NEWS-3 · 결정 N(대표 2026-11-29) — 승패 낱말은 빨강 ──────────────────────────────
import { findWinLoss } from "../core/newsCheck";
import { WIN_LOSS_WORDS } from "../core/winLossWords";

describe("검사 4 승패 낱말(win_loss · 결정 N)", () => {
  it("목록은 한 곳(상수) — 지시서 낱말을 모두 담는다", () => {
    expect(WIN_LOSS_WORDS.ko).toEqual(["이겼다", "졌다", "꺾었다", "패배", "패했다", "탈락", "고배", "완패", "압승", "굴욕"]);
    expect(WIN_LOSS_WORDS.en).toEqual(["beat", "defeated", "lost to", "eliminated", "knocked out"]);
    expect(WIN_LOSS_WORDS.es).toEqual(["venció", "derrotó", "perdió ante", "eliminado"]);
  });
  it.each([
    ["ko", "방탄소년단이 세븐틴을 꺾었다", "꺾었다"],
    ["ko", "결승에서 이겼다", "이겼다"],
    ["ko", "그 팀이 졌다.", "졌다"],
    ["ko", "아쉬운 패배", "패배"],
    ["ko", "48강에서 탈락한 엔트리", "탈락"],
    ["ko", "고배를 마셨다", "고배"],
    ["ko", "압승을 거뒀다", "압승"],
    ["en", "BTS beat SEVENTEEN in the final", "beat"],
    ["en", "they were defeated", "defeated"],
    ["en", "IVE lost to aespa", "lost to"],
    ["en", "eliminated in the first round", "eliminated"],
    ["es", "BTS venció a SEVENTEEN", "venció"],
    ["es", "fue eliminado en la primera ronda", "eliminado"],
    ["es", "perdió ante aespa", "perdió ante"],
  ] as const)("%s 「%s」 → %s", (lang, s, hit) => {
    expect(findWinLoss(lang, s)).toContain(hit);
  });
  it.each([
    ["ko", "팬들의 관심이 한층 높아졌다."],
    ["ko", "무대가 만들어졌다."],
    ["ko", "꿈을 가졌다."],
    ["en", "a catchy beat and a bright chorus"],
    ["en", "the beats per minute rose"],
    ["es", "una victoria del cariño de los fans"],
  ] as const)("안 걸림 — %s 「%s」", (lang, s) => {
    expect(findWinLoss(lang, s)).toEqual([]);
  });
  it("checkDraftText 가 win_loss 로 적는다", () => {
    const w = checkDraftText({
      title: { ko: "세븐틴을 꺾었다", en: "t", es: "t" },
      subhead: { ko: "", en: "", es: "" },
      body: { ko: [], en: [], es: [] },
    });
    expect(w).toEqual([{ rule: "win_loss", lang: "ko", field: "title", match: "꺾었다" }]);
  });
});

/** NEWS-4 PR 4a — 그림 숫자 = 글 숫자(원장 D-137). 그림 조각의 숫자가 그 언어 기사 글에 없으면 빨강(틀린 숫자). */
describe("그림 숫자 = 글 숫자", () => {
  const doc = (ko: ArticleBlock[]) => ({
    title: { ko: "제목", en: "", es: "" },
    subhead: { ko: "", en: "", es: "" },
    body: { ko, en: [], es: [] },
  });
  const fig = (values: number[]): ArticleBlock => ({
    type: "infographic",
    chart: "bar",
    title: "선두의 Crown Score",
    items: values.map((value, i) => ({ label: `엔트리 ${i + 1}`, value })),
  });
  const figureWarnings = (ko: ArticleBlock[]) => checkDraftText(doc(ko)).filter((w) => w.rule === "wrong_number" && w.field === "body.1");

  it("글에 있는 숫자만 담은 그림은 걸리지 않는다", () => {
    expect(figureWarnings([{ type: "lead", text: "1위는 Crown Score 812, 2위는 640.5를 기록했다." }, fig([812, 640.5])])).toEqual([]);
  });
  it("글에 없는 숫자가 그림에 있으면 그 숫자를 적어 경고한다", () => {
    expect(figureWarnings([{ type: "lead", text: "1위는 Crown Score 812를 기록했다." }, fig([812, 640])])).toEqual([
      { rule: "wrong_number", lang: "ko", field: "body.1", match: "640" },
    ]);
  });
  it("글의 1,204 와 그림의 1204 는 같은 수다", () => {
    expect(figureWarnings([{ type: "lead", text: "참여 1,204번이 모였다." }, fig([1204, 1204])])).toEqual([]);
  });
  it("그림 자기 글자(제목 · 항목 이름)에 든 숫자는 글 숫자로 치지 않는다", () => {
    const f: ArticleBlock = { type: "infographic", chart: "bar", title: "640점의 벽", items: [{ label: "A", value: 640 }] };
    expect(figureWarnings([{ type: "lead", text: "숫자 없는 글" }, f])).toHaveLength(1);
  });
  it("그림 글자의 금지 낱말도 본다", () => {
    const f: ArticleBlock = { type: "infographic", chart: "bar", title: "투표 현황", items: [{ label: "A", value: 1 }] };
    const w = checkDraftText(doc([{ type: "lead", text: "1" }, f]));
    expect(w).toContainEqual({ rule: "forbidden_word", lang: "ko", field: "body.1", match: "투표" });
  });
});

// ── NEWS-5 — 대표가 넣은 요약 띠(hero)의 글자도 빨강 검사를 지난다 ─────────────────
describe("NEWS-5 — 요약 띠 글자 검사", () => {
  const band = (kicker: string, title = "제목", subtitle = "설명"): ArticleBlock => ({ type: "hero", kicker, title, subtitle });
  const docOf = (ko: ArticleBlock[]) => ({ title: { ko: "t", en: "", es: "" }, subhead: { ko: "", en: "", es: "" }, body: { ko, en: [], es: [] } });
  it("머리 글자 · 제목 · 설명 한 줄의 금지 낱말이 빨강으로 잡힌다(그 자리 body.N)", () => {
    const w = checkDraftText(docOf([band("FIFA"), { type: "lead", text: "팬들이 골랐습니다." }]));
    expect(w).toContainEqual({ rule: "forbidden_word", lang: "ko", field: "body.0", match: "FIFA" });
    const w2 = checkDraftText(docOf([band("CHART", "투표 결과"), { type: "lead", text: "x" }]));
    expect(w2.some((x) => x.field === "body.0" && x.match === "투표")).toBe(true);
    const w3 = checkDraftText(docOf([band("CHART", "제목", "16강 진출"), { type: "lead", text: "x" }]));
    expect(w3.some((x) => x.rule === "wrong_number" && x.field === "body.0")).toBe(true);
  });
});

// ── NEWS-6 — 새 모양 다섯 가지도 발행 전 검사가 읽는다(검사 없이 지나가면 불합격 · 지시서 §5) ──────────
describe("NEWS-6 — 새 모양 검사", () => {
  const lead = (text: string): ArticleBlock => ({ type: "lead", text });
  const docOf = (ko: ArticleBlock[], en: ArticleBlock[] = [], es: ArticleBlock[] = []) => ({
    title: { ko: "제목", en: en.length ? "Title" : "", es: es.length ? "Título" : "" },
    subhead: { ko: "", en: "", es: "" },
    body: { ko, en, es },
  });
  const value = (chart: "ribbon" | "column" | "donut", values: number[]): ArticleBlock =>
    ({ type: "infographic", chart, title: "점수", items: values.map((v, i) => ({ label: `엔트리 ${i + 1}`, value: v })) }) as ArticleBlock;
  const line = (last: number[], mid = 555, label = "1주"): ArticleBlock =>
    ({
      type: "infographic",
      chart: "line",
      title: "흐름",
      points: [label, "2주", "3주"],
      series: last.map((v, i) => ({ label: `엔트리 ${i + 1}`, values: [500, mid, v] })),
    }) as ArticleBlock;
  const list = (items: { label: string; text?: string }[]): ArticleBlock => ({ type: "infographic", chart: "list", title: "요약", items }) as ArticleBlock;
  const red = (d: ReturnType<typeof docOf>) => checkDraftText(d).filter((w) => w.field === "body.1");

  for (const chart of ["ribbon", "column", "donut"] as const) {
    it(`${chart} — 글에 없는 그림 숫자는 빨강(wrong_number · 그 자리) · 글에 있으면 통과`, () => {
      expect(red(docOf([lead("1위 812, 2위 640입니다."), value(chart, [812, 640])]))).toEqual([]);
      expect(red(docOf([lead("1위 812입니다."), value(chart, [812, 999])]))).toEqual([
        { rule: "wrong_number", lang: "ko", field: "body.1", match: "999" },
      ]);
    });
    it(`${chart} — 그림 글자의 금지 낱말도 빨강`, () => {
      const b = { ...(value(chart, [812, 640]) as object), title: "투표 결과" } as ArticleBlock;
      expect(red(docOf([lead("812 640"), b])).some((w) => w.rule === "forbidden_word" && w.match === "투표")).toBe(true);
    });
  }

  it("꺾은선 — 선 끝 마지막 값만 글에 있으면 통과(가운데 점 555 는 글에 없어도 됨)", () => {
    expect(red(docOf([lead("A 812점, B 640점입니다."), line([812, 640])]))).toEqual([]);
  });
  it("꺾은선 — 마지막 값이 글에 없으면 빨강", () => {
    expect(red(docOf([lead("A 812점입니다."), line([812, 777])]))).toEqual([{ rule: "wrong_number", lang: "ko", field: "body.1", match: "777" }]);
  });
  it("꺾은선 — 세 언어 판의 점 숫자가 다르면 빨강(lang_mismatch) · 같으면 통과", () => {
    const ko = [lead("A 812점입니다."), line([812])];
    const same = [lead("A has 812."), line([812])];
    expect(checkDraftText(docOf(ko, same, same)).filter((w) => w.rule === "lang_mismatch")).toEqual([]);
    const off = [lead("A has 812."), line([812], 556)];
    const w = checkDraftText(docOf(ko, off, same)).filter((x) => x.rule === "lang_mismatch");
    expect(w).toContainEqual({ rule: "lang_mismatch", lang: "en", field: "article", match: "555" });
  });
  it("꺾은선 — 가로 칸 · 선 이름의 금지 낱말도 빨강", () => {
    expect(red(docOf([lead("812"), line([812], 555, "16강")])).some((w) => w.rule === "wrong_number" && w.match.includes("16강"))).toBe(true);
  });
  it("번호 목록 — 제목 · 덧붙이는 글은 본문 글과 같은 검사(금지 낱말 · 틀린 숫자)", () => {
    const w = red(docOf([lead("x"), list([{ label: "FIFA 소식", text: "투표가 늘었습니다" }, { label: "둘째" }])]));
    expect(w).toContainEqual({ rule: "forbidden_word", lang: "ko", field: "body.1", match: "FIFA" });
    expect(w.some((x) => x.rule === "forbidden_word" && x.match === "투표")).toBe(true);
  });
  it("번호 목록 — 숫자 칸이 없어 그림 숫자 검사는 없다 · 목록 글의 숫자는 다른 그림 숫자의 근거 글로 센다", () => {
    const d = docOf([lead("x"), list([{ label: "1위는 812점", text: "2위는 640점" }, { label: "둘" }]), value("column", [812, 640])]);
    expect(checkDraftText(d).filter((w) => w.rule === "wrong_number")).toEqual([]);
  });
  it("번호 목록 — 세 언어 판 글 숫자 맞대기에 들어간다", () => {
    const ko = [lead("x"), list([{ label: "차이는 172점", text: "" }, { label: "둘" }])];
    const en = [lead("x"), list([{ label: "Gap is 170", text: "" }, { label: "two" }])];
    expect(checkDraftText(docOf(ko, en)).filter((w) => w.rule === "lang_mismatch").map((w) => w.match)).toContain("172");
  });
});
