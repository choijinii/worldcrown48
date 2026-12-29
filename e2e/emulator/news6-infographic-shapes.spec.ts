/**
 * NEWS-6 — 인포그래픽 새 모양 5가지(순위 리본 · 기둥 · 꺾은선 · 도넛 · 번호 목록) (지시서 §9 · §11 · 문구 §6). 1440 · 390.
 * 에뮬레이터 · 바깥 사이트를 부르지 않는다(가짜 AI 127.0.0.1:9313 — 노랑 검사 · [템플릿 다시 적용] · 번역).
 *
 *   ① 다섯 모양 각각: ＋ → 인포그래픽 → 종류 → 입력 → 그 자리 · 미리 보기 · − 로 빠짐 · 종류를 바꿔도 항목이 남음 ·
 *      꺾은선 가로 칸 · 선 더하기 · 비워서 빼기 · 강조 선 · 번호 목록 포함 3개째 꺼짐 → 저장 → 세 언어 같은 자리 · 숫자 그대로 ·
 *      서버 검사 통과(꺾은선 가운데 점은 글에 없어도 됨) · [발행] 켜짐(누르지 않는다)
 *   ② 종류마다: 글에 없는 숫자(번호 목록은 금지 낱말) → 빨강 · [발행] 잠김
 *   ③ [템플릿 다시 적용] 뒤에도 새 모양이 같은 자리에 남는다
 *   ④ 발행된 기사 지면 — 편집기와 같은 자리 · 같은 모양 · 390 에서 폭 안(가로 스크롤 없음 · 기둥 이름 겹침 없음) · 옛 막대 · 원 그대로
 *
 * [발행] · [다시 발행] · [경고 풀기] · [초안 만들기]는 누르지 않는다. 발행 상태는 시험 서버에서 관리자 SDK 로 심는다.
 * `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news6-infographic-shapes.spec.ts` 로만 돈다.
 */
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, expectNoForbiddenWords, fakeArticleTranslation, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const AI_PORT = 9313;
const SHOTS = "test-results-emulator/news6";
mkdirSync(SHOTS, { recursive: true });
let ai: Server;

test.skip(!AI_ON, "노랑 검사 · [템플릿 다시 적용]이 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");

function reply(prompt: string, system: string): string {
  if (prompt.includes("교정 기자") || system.includes("교정 기자")) return JSON.stringify({ items: [] });
  // NEWS-10(원장 D-168) — 번역은 [발행] · [다시 발행] 때 한 번 · 원문 조각 그대로 "EN:" · "ES:" 를 붙여 돌려준다(조각 수 · 종류 같게).
  const t = fakeArticleTranslation(prompt);
  if (t) return t;
  return JSON.stringify({
    title: "다시 쓴 제목",
    subhead: "다시 쓴 부제",
    blocks: [{ type: "lead", text: "팬 812명이 다시 모였습니다." }, { type: "paragraph", text: "2위는 640점, 3위는 590점입니다." }, { type: "closer", text: "무대는 이어집니다." }],
  });
}

test.beforeAll(async () => {
  if (!AI_ON) return;
  ai = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const j = JSON.parse(body || "{}") as { messages?: { content: string }[]; system?: string };
      const prompt = j.messages?.map((m) => m.content).join("\n") ?? "";
      const system = typeof j.system === "string" ? j.system : "";
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [{ type: "text", text: reply(prompt, system) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }));
    });
  });
  await new Promise<void>((r) => ai.listen(AI_PORT, "127.0.0.1", r));
});
test.afterAll(async () => {
  if (ai) await new Promise<void>((r) => ai.close(() => r()));
});
test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

const news = (slug: string) => db().collection("news").doc(slug);
type Block = Record<string, unknown>;
type Body = { ko: Block[]; en: Block[]; es: Block[] };
type Lang = "ko" | "en" | "es";
const seq = (l: Lang): Block[] => [
  { type: "lead", text: { ko: "팬 812명이 모였습니다.", en: "812 fans gathered.", es: "Se reunieron 812 fans." }[l] },
  {
    type: "paragraph",
    text: {
      ko: "1위는 812점, 2위는 640점, 3위는 590점, 4위는 511점, 5위는 468점입니다.",
      en: "First 812, second 640, third 590, fourth 511, fifth 468.",
      es: "Primero 812, segundo 640, tercero 590, cuarto 511, quinto 468.",
    }[l],
  },
  { type: "paragraph", text: { ko: "차이는 172점입니다.", en: "The gap is 172.", es: "La diferencia es 172." }[l] },
  { type: "closer", text: { ko: "무대는 이어집니다.", en: "The stage goes on.", es: "El escenario sigue." }[l] },
];
const BODY: Body = { ko: seq("ko"), en: seq("en"), es: seq("es") };
/** NEWS-13 — AI 가 만든 그림(고치기의 출발점). 숫자는 글에 있는 것. */
const AI_BAR: Block = { type: "infographic", chart: "bar", title: "AI 막대", items: [{ label: "엔트리 A", value: 812, highlight: true }, { label: "엔트리 B", value: 640 }] };
const AI_LIST: Block = { type: "infographic", chart: "list", title: "AI 요점", items: [{ label: "첫 요점" }, { label: "둘째 요점" }, { label: "셋째 요점" }] };

async function seed(slug: string, over: Record<string, unknown> = {}): Promise<void> {
  const text = {
    title: (over.title as object) ?? { ko: "엔트리 A 812점으로 1위", en: "Entry A tops with 812", es: "Entrada A lidera con 812" },
    subhead: (over.subhead as object) ?? { ko: "", en: "", es: "" },
    body: (over.body as Body) ?? BODY,
  };
  const lang = (l: Lang) => ({ title: (text.title as Record<string, string>)[l], subhead: (text.subhead as Record<string, string>)[l], body: text.body[l] });
  await news(slug).set({
    slug,
    status: "draft",
    template: "result",
    origin: "cron_result",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-14 09:00 KST", stats: [{ label: "엔트리", value: "48" }] },
    draftSeed: { kind: "result", data: "근거 데이터: 1위 812 · 2위 640" },
    checkWarnings: [],
    checkBlocked: false,
    proofItems: [],
    proofBlocked: false,
    proofStatus: "done",
    publishedAt: null,
    createdAt: Timestamp.fromMillis(Date.now()),
    ...over,
    ...text,
    checkedText: text,
    proofCheckedText: { ko: lang("ko"), en: lang("en"), es: lang("es") },
  });
}

async function openDesk(page: Page, slug: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("draft-queue-row").first()).toBeVisible({ timeout: 30_000 });
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
}

const types = async (page: Page) => page.getByTestId("editor-paper").getByTestId("edit-block").evaluateAll((els) => els.map((e) => e.getAttribute("data-block-type")));
const blockAt = (page: Page, i: number) => page.getByTestId("editor-paper").getByTestId("edit-block").nth(i);
/** NEWS-13(쪽지 D-182) — ＋ 로는 그림을 넣지 못한다. AI 가 만든 그림(i 자리)을 눌러 고치는 칸을 연다. */
async function openFigure(page: Page, i: number): Promise<Locator> {
  await blockAt(page, i).getByTestId("edit-figure").click();
  const form = page.getByTestId("figure-form");
  await expect(form).toBeVisible();
  return form;
}

type ValueChart = "bar" | "pie" | "ribbon" | "column" | "donut";
const FIVE: [string, string, boolean][] = [
  ["엔트리 A", "812", true],
  ["엔트리 B", "640", false],
  ["엔트리 C", "590", false],
  ["엔트리 D", "511", false],
  ["엔트리 E", "468", false],
];
async function fillValue(form: Locator, chart: ValueChart, title: string, desc: string, rows: [string, string, boolean][]): Promise<void> {
  await form.getByTestId(`figure-chart-${chart}`).click();
  await form.getByTestId("figure-title").fill(title);
  await form.getByTestId("figure-desc").fill(desc);
  for (let i = 0; i < rows.length; i++) {
    if (i >= (await form.getByTestId("figure-item").count())) await form.getByTestId("figure-add-item").click();
    const row = form.getByTestId("figure-item").nth(i);
    await row.getByTestId("figure-item-label").fill(rows[i][0]);
    await row.getByTestId("figure-item-value").fill(rows[i][1]);
    if (rows[i][2]) await row.getByTestId("figure-item-highlight").check();
    else await row.getByTestId("figure-item-highlight").uncheck();
  }
  // 고치는 그림에서 온 남는 줄은 비운다(비운 줄은 빠진다).
  for (let i = rows.length; i < (await form.getByTestId("figure-item").count()); i++) {
    const row = form.getByTestId("figure-item").nth(i);
    await row.getByTestId("figure-item-label").fill("");
    await row.getByTestId("figure-item-value").fill("");
  }
}
type Series = { label: string; values: string[]; hl?: boolean };
const LINE: { points: string[]; series: Series[] } = {
  points: ["1주", "2주", "3주", "4주", "5주"],
  // 가운데 점(520 · 565 · 605 …)은 글에 없다 — 선 끝 마지막 값(640 · 590 · 812)만 글에 있다(§5).
  series: [
    { label: "엔트리 B", values: ["620", "625", "615", "630", "640"] },
    { label: "엔트리 C", values: ["480", "500", "527.5", "520", "590"] },
    { label: "엔트리 A", values: ["520", "565", "605", "640", "812"], hl: true },
  ],
};
async function fillLine(form: Locator, title: string, desc: string, line = LINE): Promise<void> {
  await form.getByTestId("figure-chart-line").click();
  await form.getByTestId("figure-title").fill(title);
  await form.getByTestId("figure-desc").fill(desc);
  while ((await form.getByTestId("figure-point").count()) < line.points.length) await form.getByTestId("figure-add-point").click();
  while ((await form.getByTestId("figure-series").count()) < line.series.length) await form.getByTestId("figure-add-line").click();
  for (let j = 0; j < line.points.length; j++) await form.getByTestId("figure-point").nth(j).fill(line.points[j]);
  for (let i = 0; i < line.series.length; i++) {
    const s = form.getByTestId("figure-series").nth(i);
    await s.getByTestId("figure-series-label").fill(line.series[i].label);
    for (let j = 0; j < line.points.length; j++) await s.getByTestId("figure-series-value").nth(j).fill(line.series[i].values[j]);
    if (line.series[i].hl) await s.getByTestId("figure-series-highlight").check();
  }
}
const LIST: [string, string, boolean][] = [
  ["엔트리 A가 5주 만에 1위에 올랐습니다", "Crown Score 812점", true],
  ["2위와의 차이는 172점입니다", "지난주보다 벌어졌습니다", false],
  ["참여 팬이 한 주 사이 크게 늘었습니다", "대회 마감은 12월 26일입니다", false],
];
async function fillList(form: Locator, title: string, desc: string, rows = LIST): Promise<void> {
  await form.getByTestId("figure-chart-list").click();
  await form.getByTestId("figure-title").fill(title);
  await form.getByTestId("figure-desc").fill(desc);
  for (let i = 0; i < rows.length; i++) {
    if (i >= (await form.getByTestId("figure-item").count())) await form.getByTestId("figure-add-item").click();
    const row = form.getByTestId("figure-item").nth(i);
    await row.getByTestId("figure-item-label").fill(rows[i][0]);
    await row.getByTestId("figure-item-text").fill(rows[i][1]);
    if (rows[i][2]) await row.getByTestId("figure-item-highlight").check();
    else await row.getByTestId("figure-item-highlight").uncheck();
  }
  for (let i = rows.length; i < (await form.getByTestId("figure-item").count()); i++) {
    const row = form.getByTestId("figure-item").nth(i);
    await row.getByTestId("figure-item-label").fill("");
    await row.getByTestId("figure-item-text").fill("");
  }
}

async function saveAndSettle(page: Page, slug: string): Promise<void> {
  await page.getByTestId("save-article").click();
  await expect(page.getByText("저장되었습니다.")).toBeVisible();
  await expect
    .poll(async () => {
      const d = (await news(slug).get()).data()!;
      return JSON.stringify(d.checkedText?.body) === JSON.stringify(d.body);
    }, { timeout: 30_000 })
    .toBe(true);
}

/** 캡처용 — 위에 떠 있는 동의 바 · 메뉴바를 치운다(그림을 가리지 않게 · 기능은 그대로). */
async function hideOverlays(page: Page): Promise<void> {
  await page.addStyleTag({ content: '[aria-label="Cookie consent"], .cb-reserve, header.wc-nav { display: none !important; }' });
}
/** 한 화면 폭 안 — 문서 가로 스크롤 없음 · 그림 칸 안에서 넘치는 것 없음. */
async function expectFits(page: Page, width: number): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const over = await page.getByTestId("article-infographic").evaluateAll((els) =>
    els.filter((e) => e.getBoundingClientRect().width > 0 && e.scrollWidth > e.clientWidth + 1).map((e) => e.getAttribute("data-chart")),
  );
  expect(over).toEqual([]);
}
/** 기둥 아래 이름이 서로 겹치지 않는다. */
async function expectColumnLabelsApart(fig: Locator): Promise<void> {
  const boxes = await fig.locator('[class*="columnLabel"]:not([class*="columnLabels"])').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { l: r.left, r: r.right, w: e.scrollWidth, cw: e.clientWidth };
    }),
  );
  expect(boxes.length).toBeGreaterThan(1);
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].l).toBeGreaterThanOrEqual(boxes[i - 1].r - 0.5);
  for (const b of boxes) expect(b.w).toBeLessThanOrEqual(b.cw + 1);
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 다섯 모양 고치기 · 종류 바꾸기 · 저장 뒤 세 언어 (${vp.name})`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261214-n6a${vp.name.slice(0, 3)}`;
    // NEWS-13(쪽지 D-182) — 그림은 AI 가 만든다: AI 그림 둘(막대 · 번호 목록)이 든 초안에서 시작해 눌러서 고친다.
    const aiBody = (l: Lang): Block[] => {
      const s = seq(l);
      return [s[0], s[1], { ...AI_BAR }, s[2], { ...AI_LIST }, s[3]];
    };
    await seed(slug, { body: { ko: aiBody("ko"), en: aiBody("en"), es: aiBody("es") } });
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    await hideOverlays(page);
    expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "paragraph", "infographic", "closer"]);

    // 종류 줄 — §6 1번 승인 글자(막대 · 원 뒤에 다섯 · NEWS-13 요약 카드 · 타임라인)
    let form = await openFigure(page, 2);
    await expect(form.getByTestId("figure-chart-bar").locator("..").locator("button")).toHaveText(["막대", "원", "순위 리본", "기둥", "꺾은선", "도넛", "번호 목록", "요약 카드", "타임라인"]);

    // 종류를 바꿔도 넣은 항목이 남는다(막대 ↔ 순위 리본 ↔ 기둥 ↔ 도넛 ↔ 원)
    await fillValue(form, "bar", "상위 5개 엔트리 점수", "12월 둘째 주 · Crown Score", FIVE);
    for (const c of ["ribbon", "column", "donut", "pie", "bar"] as const) {
      await form.getByTestId(`figure-chart-${c}`).click();
      await expect(form.getByTestId(`figure-chart-${c}`)).toHaveAttribute("aria-pressed", "true");
      await expect(form.getByTestId("figure-item").nth(0).getByTestId("figure-item-value")).toHaveValue("812");
      await expect(form.getByTestId("figure-item").nth(4).getByTestId("figure-item-label")).toHaveValue("엔트리 E");
      await expect(form.getByTestId("figure-preview").getByTestId("article-infographic")).toHaveAttribute("data-chart", c);
    }
    await page.getByTestId("figure-chart-bar").click();
    await blockAt(page, 2).getByTestId("edit-figure").click(); // 다시 누르면 닫힌다
    await expect(page.getByTestId("figure-form")).toHaveCount(0);

    // 다섯 모양 각각: 그림을 눌러 그 모양으로 고치기 → 같은 자리 · 같은 모양 → 캡처
    const shapes: { chart: string; fill: (f: Locator) => Promise<void>; check: (fig: Locator) => Promise<void> }[] = [
      {
        chart: "ribbon",
        fill: (f) => fillValue(f, "ribbon", "이번 주 차트 1~5위", "12월 둘째 주 · Crown Score", FIVE),
        check: async (fig) => {
          await expect(fig.getByTestId("infographic-ribbon-row")).toHaveCount(5);
          await expect(fig.getByTestId("infographic-ribbon-row").nth(0)).toContainText("01");
          await expect(fig.getByTestId("infographic-ribbon-row").nth(0)).toHaveAttribute("data-highlight", "true");
          await expect(fig.getByTestId("infographic-ribbon-row").nth(1)).toHaveAttribute("data-pct", "78.8");
        },
      },
      {
        chart: "column",
        fill: (f) => fillValue(f, "column", "상위 5개 엔트리 점수", "12월 둘째 주 · Crown Score", FIVE),
        check: async (fig) => {
          await expect(fig.getByTestId("infographic-column")).toHaveCount(5);
          await expect(fig.getByTestId("infographic-column").nth(0)).toHaveAttribute("data-highlight", "true");
          await expectColumnLabelsApart(fig);
        },
      },
      {
        chart: "line",
        fill: async (f) => {
          // 가로 칸 · 선 더하기 · 비워서 빼기 · 강조 선
          await f.getByTestId("figure-chart-line").click();
          await expect(f.getByTestId("figure-add-point")).toHaveText("가로 칸 더하기");
          await expect(f.getByTestId("figure-add-line")).toHaveText("선 더하기");
          await expect(f).toContainText("가로 칸 이름");
          await expect(f.getByTestId("figure-series-label").first()).toHaveAttribute("placeholder", "선 이름");
          await fillLine(f, "5주 동안의 점수 흐름", "11월 둘째 주 ~ 12월 둘째 주");
          await f.getByTestId("figure-add-point").click();
          await f.getByTestId("figure-point").nth(5).fill("6주");
          await f.getByTestId("figure-point").nth(5).fill(""); // 비우면 빠진다
          await expect(f.getByTestId("figure-add-line")).toBeDisabled(); // 3개면 꺼져 있다
          await expect(f.getByTestId("figure-series")).toHaveCount(3);
        },
        check: async (fig) => {
          // 넓은 그림(548) · 좁은 그림(320) 중 화면 폭에 맞는 하나만 보인다
          const w = vp.width < 600 ? "320" : "548";
          const shownW = await fig.getByTestId("infographic-line").evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== "none").map((e) => e.getAttribute("data-width")));
          expect(shownW).toEqual([w]);
          const ends = fig.locator(`[data-testid="infographic-line"][data-width="${w}"] [data-testid="infographic-line-end"]`);
          await expect(ends).toHaveText(["엔트리 B 640", "엔트리 C 590", "엔트리 A 812"]);
          await expect(ends.nth(2)).toHaveAttribute("data-highlight", "true");
        },
      },
      {
        chart: "donut",
        fill: (f) => fillValue(f, "donut", "상위 엔트리 점유율", "12월 둘째 주", [["엔트리 A", "812", true], ["엔트리 B", "640", false], ["엔트리 C", "590", false], ["그 외", "468", false]]),
        check: async (fig) => {
          await expect(fig.getByTestId("infographic-slice")).toHaveCount(4);
          await expect(fig.getByTestId("infographic-donut-center")).toHaveText("32%");
        },
      },
      {
        chart: "list",
        fill: async (f) => {
          await f.getByTestId("figure-chart-list").click();
          await expect(f.getByTestId("figure-item-label").first()).toHaveAttribute("aria-label", "항목 제목");
          await expect(f.getByTestId("figure-item-text").first()).toHaveAttribute("aria-label", "덧붙이는 글");
          await fillList(f, "이번 주 차트 세 줄 요약", "12월 둘째 주");
        },
        check: async (fig) => {
          await expect(fig.getByTestId("infographic-list-item")).toHaveCount(3);
          await expect(fig.getByTestId("infographic-list-item").nth(0)).toContainText("01");
          await expect(fig.getByTestId("infographic-list-item").nth(0)).toHaveAttribute("data-highlight", "true");
        },
      },
    ];
    for (const s of shapes) {
      form = await openFigure(page, 2);
      await s.fill(form);
      await expect(form.getByTestId("figure-preview").getByTestId("article-infographic")).toHaveAttribute("data-chart", s.chart);
      await page.screenshot({ path: `${SHOTS}/form-${s.chart}-${vp.name}.png`, fullPage: true });
      await expect(form.getByTestId("insert-do")).toBeEnabled();
      await form.getByTestId("insert-do").click();
      expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "paragraph", "infographic", "closer"]);
      const fig = blockAt(page, 2).getByTestId("article-infographic");
      await expect(fig).toHaveAttribute("data-chart", s.chart);
      await s.check(fig);
      await fig.screenshot({ path: `${SHOTS}/editor-${s.chart}-${vp.name}.png` });
    }

    // 둘 남기기 — 꺾은선(첫 문단 아래) · 번호 목록(둘째 문단 아래) · ＋ 에는 인포그래픽이 없다(NEWS-13)
    form = await openFigure(page, 2);
    await fillLine(form, "5주 동안의 점수 흐름", "11월 둘째 주 ~ 12월 둘째 주");
    await form.getByTestId("insert-do").click();
    form = await openFigure(page, 4);
    await fillList(form, "이번 주 차트 세 줄 요약", "12월 둘째 주");
    await form.getByTestId("insert-do").click();
    expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "paragraph", "infographic", "closer"]);
    await blockAt(page, 4).getByTestId("para-add").click();
    await expect(page.getByTestId("insert-menu").locator("button")).toHaveText(["문단", "요약 띠", "사진", "닫기"]);
    await blockAt(page, 4).getByTestId("para-add").click();

    // 누르면 고치기 — 꺾은선 입력 칸이 채워져 열리고, 강조 선을 바꾼다
    await blockAt(page, 2).getByTestId("edit-figure").click();
    form = page.getByTestId("figure-form");
    await expect(form.getByTestId("figure-point").nth(4)).toHaveValue("5주");
    await expect(form.getByTestId("figure-series").nth(2).getByTestId("figure-series-highlight")).toBeChecked();
    await expect(form.getByTestId("figure-series").nth(1).getByTestId("figure-series-value").nth(2)).toHaveValue("527.5");
    await form.getByTestId("figure-title").fill("5주 점수 흐름");
    await form.getByTestId("insert-do").click();
    await expect(blockAt(page, 2).getByTestId("article-infographic")).toContainText("5주 점수 흐름");

    // NEWS-10(원장 D-168) — 초안의 영어 판은 고치지 않는다: 발행할 때 한국어 최종본(넣은 그림 포함)으로 번역된다.
    await page.getByTestId("lang-tab-en").click();
    await expect(page.getByTestId("translate-on-publish-note")).toHaveText("발행할 때 한국어 최종본으로 번역됩니다");
    await page.getByTestId("lang-tab-ko").click();
    await page.screenshot({ path: `${SHOTS}/inserted-${vp.name}.png`, fullPage: true });

    await saveAndSettle(page, slug);
    const d = (await news(slug).get()).data()!;
    const b = d.body as Body;
    for (const l of ["ko"] as const) {
      expect(b[l].map((x) => x.type), l).toEqual(["lead", "paragraph", "infographic", "paragraph", "infographic", "closer"]);
      expect(b[l][2]).toMatchObject({
        chart: "line",
        series: [
          { values: [620, 625, 615, 630, 640] },
          { values: [480, 500, 527.5, 520, 590] },
          { values: [520, 565, 605, 640, 812], highlight: true },
        ],
      });
      expect((b[l][2].points as string[]).length).toBe(5);
      expect(b[l][4]).toMatchObject({ chart: "list", items: [{ highlight: true }, {}, {}] });
    }
    expect(b.ko[2]).toMatchObject({ title: "5주 점수 흐름", points: ["1주", "2주", "3주", "4주", "5주"] });
    expect((b.ko[4].items as { label: string }[])[1].label).toBe("2위와의 차이는 172점입니다");
    // 서버 검사 통과 — 꺾은선 가운데 점(520 · 565 …)은 글에 없어도 된다(저장 뒤 검사는 한국어 판 — NEWS-10)
    expect(d.checkWarnings).toEqual([]);
    expect(d.checkBlocked).toBe(false);
    await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
    expect((await news(slug).get()).get("status")).toBe("draft");
    await page.screenshot({ path: `${SHOTS}/saved-${vp.name}.png`, fullPage: true });
    await expectNoForbiddenWords(page);
    await expectNoConsoleErrors(errors);
  });

  test(`④ 발행된 기사 지면 — 다섯 모양 · 옛 막대 · 원 · 편집기와 같은 자리 · 폭 안 (${vp.name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    const f = (l: Lang, b: Block): Block => ({ ...b, title: `${b.title as string}${l === "ko" ? "" : ` (${l})`}` });
    const figs: Record<string, Block> = {
      ribbon: { type: "infographic", chart: "ribbon", title: "이번 주 차트 1~5위", desc: "12월 둘째 주 · Crown Score", items: FIVE.map(([label, v, h]) => ({ label, value: Number(v), ...(h ? { highlight: true } : {}) })) },
      column: { type: "infographic", chart: "column", title: "상위 5개 엔트리 점수", desc: "12월 둘째 주 · Crown Score", items: FIVE.map(([label, v, h]) => ({ label, value: Number(v), ...(h ? { highlight: true } : {}) })) },
      line: {
        type: "infographic",
        chart: "line",
        title: "5주 동안의 점수 흐름",
        desc: "11월 둘째 주 ~ 12월 둘째 주",
        points: LINE.points,
        series: LINE.series.map((s) => ({ label: s.label, values: s.values.map(Number), ...(s.hl ? { highlight: true } : {}) })),
      },
      donut: {
        type: "infographic",
        chart: "donut",
        title: "상위 엔트리 점유율",
        desc: "12월 둘째 주",
        items: [{ label: "엔트리 A", value: 812, highlight: true }, { label: "엔트리 B", value: 640 }, { label: "엔트리 C", value: 590 }, { label: "그 외", value: 468 }],
      },
      list: { type: "infographic", chart: "list", title: "이번 주 차트 세 줄 요약", desc: "12월 둘째 주", items: LIST.map(([label, text, h]) => ({ label, text, ...(h ? { highlight: true } : {}) })) },
      bar: { type: "infographic", chart: "bar", title: "1위와 2위, 3위", desc: "12월 둘째 주 · Crown Score", items: [{ label: "엔트리 A", value: 812, highlight: true }, { label: "엔트리 B", value: 640 }, { label: "엔트리 C", value: 590 }] },
      pie: { type: "infographic", chart: "pie", title: "나뉜 선택", items: [{ label: "엔트리 A", value: 812, highlight: true }, { label: "엔트리 B", value: 640 }, { label: "그 밖", value: 172 }] },
    };
    // 한 기사에 2개까지 — 세 기사로 나눠 일곱 모양을 모두 지면에 그린다
    const pairs: [string, string, string][] = [
      ["ribbon", "column", "r"],
      ["line", "donut", "l"],
      ["list", "bar", "s"],
      ["pie", "pie", "p"],
    ];
    for (const [a, c, code] of pairs) {
      const slug = `20261214-n6${code}${vp.name.slice(0, 3)}`;
      const body = (l: Lang): Block[] => {
        const s = seq(l);
        return a === c ? [s[0], s[1], f(l, figs[a]), s[2], s[3]] : [s[0], s[1], f(l, figs[a]), s[2], f(l, figs[c]), s[3]];
      };
      await seed(slug, { status: "published", publishedAt: Timestamp.fromMillis(Date.now() - 3_600_000), body: { ko: body("ko"), en: body("en"), es: body("es") } });
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`/news/${slug}?lang=ko`);
      await hideOverlays(page);
      const card = page.getByTestId("article-card");
      const shown = card.getByTestId("article-infographic");
      await expect(shown).toHaveCount(a === c ? 1 : 2);
      await expect(shown.nth(0)).toHaveAttribute("data-chart", a);
      if (a !== c) await expect(shown.nth(1)).toHaveAttribute("data-chart", c);
      // 지면 차례 = 편집기 차례: 리드 → 첫 문단 → 그림 → 둘째 문단 → (그림) → 클로저
      const y = async (l: Locator) => (await l.first().boundingBox())!.y;
      const ys = [
        await y(card.getByText("팬 812명이 모였습니다.")),
        await y(card.getByText("1위는 812점, 2위는 640점")),
        await y(shown.nth(0)),
        await y(card.getByText("차이는 172점입니다.")),
        ...(a !== c ? [await y(shown.nth(1))] : []),
        await y(card.getByText("무대는 이어집니다.")),
      ];
      expect(ys).toEqual([...ys].sort((p, q) => p - q));
      await expectFits(page, vp.width);
      if (a === "ribbon") await expectColumnLabelsApart(shown.nth(1));
      for (let i = 0; i < (a === c ? 1 : 2); i++) {
        const chart = i === 0 ? a : c;
        await shown.nth(i).scrollIntoViewIfNeeded();
        await shown.nth(i).screenshot({ path: `${SHOTS}/article-${chart}-${vp.name}.png` });
      }
      await page.screenshot({ path: `${SHOTS}/article-${code}-${vp.name}.png`, fullPage: true });
      // 옛 막대 · 원은 지금 모양 그대로(같은 부품 · 같은 칸)
      if (a === "list") {
        await expect(shown.nth(1).getByTestId("infographic-bar")).toHaveCount(3);
        await expect(shown.nth(1).getByTestId("infographic-bar").nth(1)).toHaveAttribute("data-pct", "78.8");
      }
      if (a === "pie") await expect(shown.nth(0).getByTestId("infographic-pie")).toBeVisible();
      // 편집기에서도 같은 자리 · 같은 모양
      if (vp.name === "1440" && a !== c) {
        const desk = await page.context().newPage();
        await desk.setViewportSize({ width: vp.width, height: vp.height });
        await openDesk(desk, slug);
        expect(await types(desk)).toEqual(["lead", "paragraph", "infographic", "paragraph", "infographic", "closer"]);
        await expect(blockAt(desk, 2).getByTestId("article-infographic")).toHaveAttribute("data-chart", a);
        await expect(blockAt(desk, 4).getByTestId("article-infographic")).toHaveAttribute("data-chart", c);
        await desk.close();
      }
    }
    await expectNoConsoleErrors(errors);
  });
}

for (const kind of ["ribbon", "column", "donut", "line", "list"] as const) {
  test(`② ${kind} — 글에 없는 숫자(번호 목록은 금지 낱말) → 빨강 · [발행] 잠김`, async ({ page }) => {
    test.setTimeout(240_000);
    const slug = `20261214-n6b${kind.slice(0, 3)}`;
    // NEWS-13 — AI 그림을 눌러 글에 없는 숫자로 고친다(＋ 로는 넣지 못한다).
    const withAi = (l: Lang): Block[] => {
      const s = seq(l);
      return [s[0], s[1], { ...AI_BAR }, s[2], s[3]];
    };
    await seed(slug, { body: { ko: withAi("ko"), en: withAi("en"), es: withAi("es") } });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openDesk(page, slug);
    const form = await openFigure(page, 2);
    if (kind === "line") await fillLine(form, "흐름", "", { points: ["1주", "2주"], series: [{ label: "엔트리 A", values: ["812", "777"] }] });
    else if (kind === "list") await fillList(form, "요약", "", [["투표 소식", "", false], ["둘째", "", false]]);
    else await fillValue(form, kind, "없는 숫자", "", [["엔트리 A", "812", false], ["엔트리 Z", "999", false]]);
    await form.getByTestId("insert-do").click();
    await saveAndSettle(page, slug);
    const d = (await news(slug).get()).data()!;
    expect(d.checkBlocked).toBe(true);
    if (kind === "list") expect(d.checkWarnings).toContainEqual({ rule: "forbidden_word", lang: "ko", field: "body.2", match: "투표" });
    else expect(d.checkWarnings).toContainEqual({ rule: "wrong_number", lang: "ko", field: "body.2", match: kind === "line" ? "777" : "999" });
    await expect(page.getByTestId("publish-article")).toBeDisabled();
    await page.screenshot({ path: `${SHOTS}/red-${kind}-1440.png`, fullPage: true });
  });
}

test("③ [템플릿 다시 적용] 뒤에도 새 모양(꺾은선 · 번호 목록)이 같은 자리에 남는다", async ({ page }) => {
  test.setTimeout(240_000);
  const slug = "20261214-n6crea";
  const line: Block = { type: "infographic", chart: "line", title: "흐름", points: ["1주", "2주"], series: [{ label: "엔트리 A", values: [520, 812], highlight: true }] };
  const list: Block = { type: "infographic", chart: "list", title: "요약", items: [{ label: "첫째", text: "812점" }, { label: "둘째" }] };
  const body = (l: Lang): Block[] => {
    const s = seq(l);
    return [s[0], s[1], l === "en" ? { ...line, points: ["W1", "W2"] } : line, s[2], list, s[3]];
  };
  await seed(slug, { body: { ko: body("ko"), en: body("en"), es: body("es") }, templateApplyCount: 0 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDesk(page, slug);
  expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "paragraph", "infographic", "closer"]);
  await page.getByTestId("reapply-template").click();
  await expect(page.getByTestId("reapply-template")).toHaveText("템플릿 다시 적용 1/3", { timeout: 60_000 });
  await expect(page.getByTestId("edit-title")).toHaveValue("다시 쓴 제목");
  // 새 글은 리드 · 문단 · 클로저 셋 — 옛 그림 둘은 같은 글 조각 뒤 자리로(둘째는 클로저 앞)
  expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "infographic", "closer"]);
  const b = (await news(slug).get()).data()!.body as Body;
  expect(b.ko.filter((x) => x.type === "infographic").map((x) => x.chart)).toEqual(["line", "list"]);
  // NEWS-10(원장 D-168) — [템플릿 다시 적용]도 한국어만 쓴다 · 영어 · 스페인어는 [발행] 때 한국어 최종본으로 번역한다.
  expect(b.en).toEqual([]);
  expect(b.es).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/reapply-1440.png`, fullPage: true });
});

test("⑤ 390 — 상한 개수(기둥 · 순위 리본)에서 숫자 · 이름이 칸을 넘거나 겹치지 않는다", async ({ page }) => {
  test.setTimeout(120_000);
  const { itemLimit } = await import("../../lib/news/infographic");
  const n = (c: "column" | "ribbon") => itemLimit(c).max;
  const items = (k: number) => Array.from({ length: k }, (_, i) => ({ label: `엔트리 ${String.fromCharCode(65 + i)}`, value: 812.5 - i * 41, ...(i === 0 ? { highlight: true } : {}) }));
  const fig = (c: "column" | "ribbon"): Block => ({ type: "infographic", chart: c, title: `${c} ${n(c)}개`, items: items(n(c)) });
  const body = (l: Lang): Block[] => {
    const s = seq(l);
    return [s[0], s[1], fig("column"), s[2], fig("ribbon"), s[3]];
  };
  const slug = "20261214-n6dmax";
  await seed(slug, { status: "published", publishedAt: Timestamp.fromMillis(Date.now() - 3_600_000), body: { ko: body("ko"), en: body("en"), es: body("es") } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/news/${slug}?lang=ko`);
  await hideOverlays(page);
  const shown = page.getByTestId("article-card").getByTestId("article-infographic");
  await expect(shown).toHaveCount(2);
  await expectFits(page, 390);
  await expectColumnLabelsApart(shown.nth(0));
  const vals = await shown.nth(0).locator('[class*="columnValue"]').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      const cell = e.parentElement!.getBoundingClientRect();
      return { l: r.left, r: r.right, cl: cell.left, cr: cell.right, t: e.textContent };
    }),
  );
  expect(vals.length).toBe(n("column"));
  for (const v of vals) {
    expect(v.l, `${v.t}`).toBeGreaterThanOrEqual(v.cl - 0.5);
    expect(v.r, `${v.t}`).toBeLessThanOrEqual(v.cr + 0.5);
  }
  for (let i = 1; i < vals.length; i++) expect(vals[i].l).toBeGreaterThanOrEqual(vals[i - 1].r);
  await shown.nth(0).screenshot({ path: `${SHOTS}/max-column-390.png` });
  await shown.nth(1).screenshot({ path: `${SHOTS}/max-ribbon-390.png` });
});
