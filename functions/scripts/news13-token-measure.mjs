#!/usr/bin/env node
/**
 * NEWS-13 진짜 AI 측정(설계 §5) — NEWS-12 측정과 같은 시험 근거 데이터 10건을 NEWS-13 지시문(9모양)으로 진짜 초안 AI
 * (HAIKU_MODEL)에 한 번씩 보내 쓰기 토큰 · 고른 모양 · 거름 뒤 남은 모양 · 그림 숫자가 글에 있는지(빨강)를 잰다.
 * NEWS-12 병합본 값은 다시 부르지 않고 그때 결과 파일(news12-merged-baseline.json)과 맞댄다.
 *
 * - 실서비스 데이터베이스를 읽지도 쓰지도 않는다(근거 데이터는 이 파일 안의 가짜 대회 · 가짜 엔트리).
 * - 부름 상한 10번(대표 허락 · 약 0.12달러). 키는 환경 변수로만 받고 어디에도 찍지 않는다.
 * - 결과 = JSON 파일(키 없음) · 표준 출력엔 표만.
 *
 *   cd functions && npm run build
 *   ANTHROPIC_API_KEY=… node scripts/news13-token-measure.mjs ../outputs/news-13-evidence/token-measure.json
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
const key = process.env.ANTHROPIC_API_KEY;
if (!OUT || !key) {
  console.error("사용: ANTHROPIC_API_KEY=… node scripts/news13-token-measure.mjs 결과.json");
  process.exit(1);
}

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
const MAX_CALLS = 10;
const anthropic = new Anthropic({ apiKey: key });
let calls = 0;
async function ask(prompt) {
  if (++calls > MAX_CALLS) throw new Error(`부름 상한 ${MAX_CALLS}번`);
  const r = await anthropic.messages.create({ model: HAIKU_MODEL, max_tokens: NEWS_MAX_TOKENS, messages: [{ role: "user", content: prompt }] });
  const b = r.content[0];
  return { text: b && b.type === "text" ? b.text : "", input: r.usage.input_tokens, output: r.usage.output_tokens, stop: r.stop_reason };
}

function rawFigures(text) {
  try {
    const m = text.match(/\{[\s\S]*\}/);
    const o = JSON.parse(m ? m[0] : text);
    return (o.blocks ?? []).filter((b) => b?.type === "infographic");
  } catch {
    return null;
  }
}
const size = (b) => (Array.isArray(b.items) ? b.items.length : Array.isArray(b.events) ? b.events.length : Array.isArray(b.series) ? b.points?.length ?? 0 : 0);
function judge(text) {
  try {
    const d = parseNewsDraftReply(text);
    const prose = d.body.filter((b) => b.type === "lead" || b.type === "paragraph" || b.type === "closer").map((b) => b.text).join("");
    const doc = { title: { ko: d.title, en: "", es: "" }, subhead: { ko: d.subhead, en: "", es: "" }, body: { ko: d.body, en: [], es: [] } };
    const red = checkDraftText(doc).filter((w) => w.lang === "ko");
    return {
      kept: d.body.filter((b) => b.type === "infographic").map((b) => b.chart),
      keptSized: d.body.filter((b) => b.type === "infographic").map((b) => `${b.chart}:${size(b)}`),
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
  const prompt = s.build();
  if (!prompt.includes(OUTPUT_SPEC)) throw new Error(`${s.id}: 지시문에 NEWS-13 OUTPUT_SPEC 가 없음`);
  const arm = "after";
  const r = await ask(prompt);
  const raw = rawFigures(r.text);
  const j = judge(r.text);
  rows.push({ id: s.id, kind: s.kind, arm, inputTokens: r.input, outputTokens: r.output, stop: r.stop, rawCharts: raw ? raw.map((b) => `${b.chart}:${size(b)}`) : ["(JSON 아님)"], ...j, reply: r.text });
  const last = rows[rows.length - 1];
  console.log(`${s.id}\tin ${r.input}\tout ${r.output}\t그림 ${JSON.stringify(last.rawCharts)} → ${JSON.stringify(last.keptSized ?? [])}\t빨강 ${JSON.stringify(last.red ?? last.error)}\t글 ${last.proseChars ?? "-"}자`);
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
  after: { avgInput: avg("after", "inputTokens"), avgOutput: avg("after", "outputTokens"), avgProseChars: avg("after", "proseChars") },
};
console.log(JSON.stringify(summary, null, 2));
writeFileSync(OUT, JSON.stringify({ summary, rows }, null, 2));
