#!/usr/bin/env node
/**
 * NEWS-12 쓰기 토큰 측정(지시서 §8 · §10) — 시험 근거 데이터 10건을 고치기 전(옛 OUTPUT_SPEC · 막대 · 원만) · 뒤(7모양)
 * 지시문으로 진짜 초안 AI(HAIKU_MODEL)에 한 번씩 보내 쓰기 토큰 · 고른 모양 · 그림 숫자가 글에 있는지(빨강)를 잰다.
 *
 * - 실서비스 데이터베이스를 읽지도 쓰지도 않는다(근거 데이터는 이 파일 안의 가짜 대회 · 가짜 엔트리).
 * - 부름 상한 20번(대표 허락 · 1달러 안쪽). 키는 환경 변수로만 받고 어디에도 찍지 않는다.
 * - 결과 = JSON 파일(키 없음) · 표준 출력엔 표만.
 *
 *   cd functions && npm run build
 *   ANTHROPIC_API_KEY=… node scripts/news12-token-measure.mjs ../outputs/news-12-evidence/token-measure.json
 */
import { writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { HAIKU_MODEL } from "../lib/core/models.js";
import { OUTPUT_SPEC } from "../lib/core/tioKnowledge.js";
import {
  buildOpenPrompt,
  buildResultPrompt,
  buildRunawayPrompt,
  buildStreakPrompt,
  buildWeeklyPrompt,
} from "../lib/core/newsPrompts.js";
import { parseNewsDraftReply } from "../lib/core/newsDraftAssembly.js";
import { checkDraftText } from "../lib/core/newsCheck.js";

const OUT = process.argv[2];
// --after-only = 보강 뒤 다시 재기(대표 2026-12-26 · 고친 뒤 지시문만 10번).
const AFTER_ONLY = process.argv.includes("--after-only");
const key = process.env.ANTHROPIC_API_KEY;
if (!OUT || !key) {
  console.error("사용: ANTHROPIC_API_KEY=… node scripts/news12-token-measure.mjs 결과.json");
  process.exit(1);
}

// 고치기 전(origin/main 51684dd) 지시문 글 그대로.
const OLD_OUTPUT_SPEC = [
  "출력은 JSON 객체 하나로만:",
  '{ "title": string, "subhead": string, "blocks": Block[] }',
  "Block 종류(type):",
  '- lead: { "type":"lead", "text":string }  (리드 훅 — 드롭캡 첫 문단)',
  '- paragraph: { "type":"paragraph", "text":string }  (데이터 문단 · 마지막 paragraph 는 킥)',
  '- infographic: { "type":"infographic", "chart":"bar"|"pie", "title":string, "desc":string, "items":[{ "label":string, "value":number, "highlight":boolean }], "note":string }  (뒷받침 자료 — 그림은 지면이 그린다)',
  '- closer: { "type":"closer", "text":string }  (클로저 한 줄)',
  "순서: 맨 앞 lead 1개 → paragraph(데이터) → infographic 0~2개(데이터 문단 뒤) → 마지막 paragraph(킥) → 맨 끝 closer 1개. 제목 · 부제는 title · subhead 에만 쓴다.",
  "그림 조각 규칙: 그림 조각의 숫자는 이 기사 글(문단)에 쓴 숫자만 담는다 — 글에 없는 숫자를 그림에 넣지 않는다. 비교할 숫자가 둘 이상 없으면 그림 조각을 만들지 않는다. 둘째 그림 조각은 데이터가 많을 때만.",
  "  bar = 크기 비교(항목 8개까지 · 강조할 한 항목만 highlight true) · pie = 합이 전체가 되는 몫(항목 2개 이상). value 는 숫자만(단위 · 기호 없이). desc = 범위 · 발표 시각 한 줄 · note = 그림 아래 설명 한 줄.",
  "규칙: 수치와 고유명사는 원문 데이터 그대로. Block 은 위 네 종류만 쓴다(대표 2026-11-29 — 숫자 칸 · VS 칸 없음). JSON 외 텍스트 금지.",
].join("\n");

// ── 가짜 근거 데이터 10건(기사 종류 5가지 × 2) ─────────────
const L = (rank, name, nameEn, cs, p, w, s, extra = {}) => ({ rank, contestantId: `c${rank}`, name, nameEn, crownScore: cs, placementRate: p, winRate: w, shareRate: s, ...extra });
const TOP = [
  L(1, "블루 플레임", "Blue Flame", 812, 0.71, 0.34, 0.12, { isChampion: true }),
  L(2, "실버 문", "Silver Moon", 744, 0.66, 0.22, 0.1),
  L(3, "레드 웨이브", "Red Wave", 690, 0.61, 0.15, 0.09),
  L(4, "그린 라이트", "Green Light", 655, 0.58, 0.11, 0.08),
  L(5, "화이트 노트", "White Note", 602, 0.52, 0.08, 0.07),
];
const TOP_B = [
  L(1, "하루 스튜디오", "Haru Studio", 905, 0.8, 0.52, 0.18, { isChampion: true }),
  L(2, "민트 캠프", "Mint Camp", 611, 0.55, 0.12, 0.09),
  L(3, "코코 키친", "Coco Kitchen", 588, 0.5, 0.1, 0.08),
];
const stats = (n, deadline) => [
  { label: "CONTESTANTS", value: String(n) },
  { label: "DEADLINE · KST", value: deadline },
];
const SEEDS = [
  { id: "open-1", kind: "open", build: () => buildOpenPrompt({ title: "겨울 컴백 48", category: "K-POP", digest: { asOf: "2026-12-20 12:00 KST", stats: [...stats(48, "01-19"), { label: "LANGUAGES", value: "KO · EN · ES" }], leaders: [] } }) },
  { id: "open-2", kind: "open", build: () => buildOpenPrompt({ title: "요리 크리에이터 48", category: "CREATOR", digest: { asOf: "2026-12-21 12:00 KST", stats: [...stats(48, "01-20"), { label: "LANGUAGES", value: "KO · EN · ES" }], leaders: [] } }) },
  { id: "result-1", kind: "result", build: () => buildResultPrompt({ title: "가을 무대 48", championName: "블루 플레임", championNameEn: "Blue Flame", digest: { asOf: "2026-12-22 09:15 KST", stats: [...stats(48, "12-22"), { label: "CROWN SCORE", value: "812" }], leaders: TOP, runsTotal: 1204 } }) },
  { id: "result-2", kind: "result", build: () => buildResultPrompt({ title: "브이로그 48", championName: "하루 스튜디오", championNameEn: "Haru Studio", digest: { asOf: "2026-12-23 09:15 KST", stats: [...stats(48, "12-23"), { label: "CROWN SCORE", value: "905" }], leaders: TOP_B, runsTotal: 388 } }) },
  { id: "weekly-1", kind: "weekly", build: () => buildWeeklyPrompt({ digest: { asOf: "2026-12-19 12:00 KST", stats: [{ label: "ACTIVE TOURNAMENTS", value: "4" }], leaders: TOP.map((l, i) => ({ ...l, isChampion: false, tournamentTitle: i % 2 ? "가을 무대 48" : "겨울 컴백 48" })) } }) },
  { id: "weekly-2", kind: "weekly", build: () => buildWeeklyPrompt({ digest: { asOf: "2026-12-26 12:00 KST", stats: [{ label: "ACTIVE TOURNAMENTS", value: "3" }], leaders: TOP_B.map((l) => ({ ...l, isChampion: false, tournamentTitle: "브이로그 48" })) } }) },
  { id: "streak-1", kind: "streak", build: () => buildStreakPrompt({ title: "겨울 컴백 48", name: "블루 플레임", count: 14, deadlineMs: Date.parse("2027-01-19T00:00:00+09:00"), digest: { asOf: "2026-12-24 09:15 KST", stats: stats(48, "01-19"), leaders: TOP.map((l) => ({ ...l, isChampion: false })) } }) },
  { id: "streak-2", kind: "streak", build: () => buildStreakPrompt({ title: "브이로그 48", name: "하루 스튜디오", count: 9, deadlineMs: Date.parse("2027-01-10T00:00:00+09:00"), digest: { asOf: "2026-12-24 21:15 KST", stats: stats(48, "01-10"), leaders: TOP_B.map((l) => ({ ...l, isChampion: false })) } }) },
  { id: "runaway-1", kind: "runaway", build: () => buildRunawayPrompt({ title: "브이로그 48", name: "하루 스튜디오", count: 6, gap: 294, threshold: 150, deadlineMs: Date.parse("2027-01-10T00:00:00+09:00"), digest: { asOf: "2026-12-25 09:15 KST", stats: stats(48, "01-10"), leaders: TOP_B.map((l) => ({ ...l, isChampion: false })) } }) },
  { id: "runaway-2", kind: "runaway", build: () => buildRunawayPrompt({ title: "겨울 컴백 48", name: "블루 플레임", count: 4, gap: 168, threshold: 150, deadlineMs: Date.parse("2027-01-19T00:00:00+09:00"), digest: { asOf: "2026-12-25 21:15 KST", stats: stats(48, "01-19"), leaders: [{ ...TOP[0], crownScore: 912, isChampion: false }, ...TOP.slice(1).map((l) => ({ ...l, isChampion: false }))] } }) },
];

// 초안 쓰기 한도 = src/newsShared.ts NEWS_MAX_TOKENS(2048 · 내보내지 않는 값이라 그대로 적는다).
const NEWS_MAX_TOKENS = 2048;
const MAX_CALLS = AFTER_ONLY ? 10 : 20;
const anthropic = new Anthropic({ apiKey: key });
let calls = 0;
async function ask(prompt) {
  if (++calls > MAX_CALLS) throw new Error(`부름 상한 ${MAX_CALLS}번`);
  const r = await anthropic.messages.create({ model: HAIKU_MODEL, max_tokens: NEWS_MAX_TOKENS, messages: [{ role: "user", content: prompt }] });
  const b = r.content[0];
  return { text: b && b.type === "text" ? b.text : "", input: r.usage.input_tokens, output: r.usage.output_tokens, stop: r.stop_reason };
}

function rawCharts(text) {
  try {
    const m = text.match(/\{[\s\S]*\}/);
    const o = JSON.parse(m ? m[0] : text);
    return (o.blocks ?? []).filter((b) => b?.type === "infographic").map((b) => b.chart);
  } catch {
    return ["(JSON 아님)"];
  }
}
function judge(text) {
  try {
    const d = parseNewsDraftReply(text);
    const prose = d.body.filter((b) => b.type === "lead" || b.type === "paragraph" || b.type === "closer").map((b) => b.text).join("");
    const doc = { title: { ko: d.title, en: "", es: "" }, subhead: { ko: d.subhead, en: "", es: "" }, body: { ko: d.body, en: [], es: [] } };
    const red = checkDraftText(doc).filter((w) => w.lang === "ko");
    return {
      kept: d.body.filter((b) => b.type === "infographic").map((b) => b.chart),
      wrongNumbers: red.filter((w) => w.rule === "wrong_number").map((w) => w.match),
      red: red.map((w) => w.rule),
      proseChars: prose.length,
      paragraphs: d.body.filter((b) => b.type === "paragraph").length,
    };
  } catch (e) {
    return { error: String(e) };
  }
}

const rows = [];
for (const s of SEEDS) {
  const after = s.build();
  if (!after.includes(OUTPUT_SPEC)) throw new Error(`${s.id}: 지시문에 새 OUTPUT_SPEC 가 없음`);
  const before = after.replace(OUTPUT_SPEC, OLD_OUTPUT_SPEC);
  const arms = AFTER_ONLY ? [["after", after]] : [["before", before], ["after", after]];
  for (const [arm, prompt] of arms) {
    const r = await ask(prompt);
    rows.push({ id: s.id, kind: s.kind, arm, inputTokens: r.input, outputTokens: r.output, stop: r.stop, rawCharts: rawCharts(r.text), ...judge(r.text), reply: r.text });
    const last = rows[rows.length - 1];
    console.log(`${s.id}\t${arm}\tin ${r.input}\tout ${r.output}\t그림 ${JSON.stringify(last.rawCharts)} → ${JSON.stringify(last.kept ?? [])}\t빨강 ${JSON.stringify(last.red ?? last.error)}\t글 ${last.proseChars ?? "-"}자`);
  }
}
const avg = (arm, k) => {
  const xs = rows.filter((r) => r.arm === arm && typeof r[k] === "number").map((r) => r[k]);
  return xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
};
// Haiku 4.5 요금(2026-12 공식 안내): 읽기 1달러 · 쓰기 5달러 / 100만 토큰.
const usd = rows.reduce((a, r) => a + r.inputTokens / 1e6 + (r.outputTokens * 5) / 1e6, 0);
const summary = {
  model: HAIKU_MODEL,
  calls,
  usd: Number(usd.toFixed(4)),
  before: { avgInput: avg("before", "inputTokens"), avgOutput: avg("before", "outputTokens"), avgProseChars: avg("before", "proseChars") },
  after: { avgInput: avg("after", "inputTokens"), avgOutput: avg("after", "outputTokens"), avgProseChars: avg("after", "proseChars") },
};
console.log(JSON.stringify(summary, null, 2));
writeFileSync(OUT, JSON.stringify({ summary, rows }, null, 2));
