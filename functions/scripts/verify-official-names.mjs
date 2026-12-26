#!/usr/bin/env node
/**
 * verify-official-names.mjs — 이름 사전 첫 채우기 검수 + 넣기 (ENTRY-NAME-2 · 대표 2026-12-22).
 *
 *   1) 검수: 발행된 대회 엔트리의 한글 · 영어 짝마다 Brave 웹 검색(한국어 · 1번) → Haiku 가 근거에서 예명 · 본명을 고름 → 판정
 *      (verify-official-names.lib.mjs classifyPair). 검색어에 지금 영어 칸은 넣지 않고, 짝을 쓴 엔트리의 영상 제목에
 *      짝의 이름이 없으면 넣지 않는다(③ · 대표 2026-12-25). 검색 횟수는 이번 달 사용량(name_search_usage)에 함께 센다 — 한도 안에서만.
 *      결과 = <out>.json(판정 · 이름만 — Brave 약관: 검색 글은 저장하지 않는다) + <out>.md(거른 짝 표).
 *   2) 넣기: --write 면 통과한 짝을 official_names 에 넣는다(같은 열쇠면 덮음 · source "seed-verified-2026-12").
 *
 * Usage (functions 폴더에서 · npm run build 뒤):
 *   FIREBASE_ADMIN_SDK_KEY=… BRAVE_SEARCH_API_KEY=… ANTHROPIC_API_KEY=… node scripts/verify-official-names.mjs --out <경로 앞부분> [--write]
 *   FIREBASE_ADMIN_SDK_KEY=… node scripts/verify-official-names.mjs --from <검수 결과.json> --write   (다시 검색하지 않고 넣기)
 */
import { readFileSync, writeFileSync } from "node:fs";
import admin from "firebase-admin";
import Anthropic from "@anthropic-ai/sdk";
import { buildVerifyPrompt, candidatesFrom, classifyPair, dictionaryRowsFrom, parseVerify, verifyQuery } from "./verify-official-names.lib.mjs";
import entryWebSearch from "../lib/core/entryWebSearch.js";
import store from "../lib/core/officialNames/nameLookupStore.js";
import models from "../lib/core/models.js";

const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const OUT = arg("--out");
const WRITE = process.argv.includes("--write");
const BATCH = 20;
const CONCURRENCY = 4;

async function brave(q, key) {
  const u = new URL("https://api.search.brave.com/res/v1/web/search");
  for (const [k, v] of Object.entries({ q, count: "5", search_lang: "ko", country: "KR", safesearch: "strict" })) u.searchParams.set(k, v);
  for (let a = 0; a < 3; a++) {
    const r = await fetch(u, { headers: { Accept: "application/json", "X-Subscription-Token": key }, signal: AbortSignal.timeout(10_000) });
    if (r.ok) return entryWebSearch.parseBraveWeb(await r.json(), 5);
    if (r.status !== 429) return null;
    await new Promise((res) => setTimeout(res, 1500));
  }
  return null;
}

async function main() {
  const sa = JSON.parse(process.env.FIREBASE_ADMIN_SDK_KEY);
  admin.initializeApp({ credential: admin.credential.cert(sa) });
  const db = admin.firestore();
  const FROM = arg("--from");
  if (FROM) {
    const { rows } = JSON.parse(readFileSync(FROM, "utf8"));
    if (!WRITE) return console.log(`넣을 줄 ${rows.length} — --write 로 넣는다.`);
    for (const r of rows) await store.upsertDictionaryRow(db, r, "seed-verified-2026-12");
    return console.log(`WRITE — official_names ${rows.length}줄`);
  }
  if (!OUT) throw new Error("--out 이 필요하다");
  const tournaments = (await db.collection("tournaments").get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  const contestants = (await db.collection("contestants").get()).docs.map((d) => d.data());
  const cands = candidatesFrom(tournaments, contestants);

  const cfg = await store.readNameLookupConfig(db);
  const plan = await store.reserveNameSearches(db, Date.now(), cands.length, cfg);
  if (plan.allowed < cands.length) console.log(`⚠ 이번 달 한도 — ${cands.length}개 중 ${plan.allowed}개만 검색한다.`);
  const key = process.env.BRAVE_SEARCH_API_KEY.trim();
  const snippets = new Array(cands.length).fill(null);
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < plan.allowed) {
        const i = next++;
        try {
          snippets[i] = await brave(verifyQuery(cands[i]), key);
        } catch {
          snippets[i] = null;
        }
      }
    }),
  );

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY.trim() });
  let tin = 0;
  let tout = 0;
  const picks = new Map();
  const idxs = cands.map((_, i) => i).filter((i) => snippets[i]?.length);
  for (let b = 0; b < idxs.length; b += BATCH) {
    const part = idxs.slice(b, b + BATCH);
    const prompt = buildVerifyPrompt(part.map((i) => ({ i: i + 1, ko: cands[i].ko, en: cands[i].en, affiliation: cands[i].affiliation, snippets: snippets[i] })));
    const resp = await anthropic.messages.create({ model: models.HAIKU_MODEL, max_tokens: 4096, messages: [{ role: "user", content: prompt }] });
    tin += resp.usage.input_tokens;
    tout += resp.usage.output_tokens;
    for (const [i, p] of parseVerify(resp.content[0]?.text ?? "")) picks.set(i, p);
  }

  // 영상 제목(유튜브 공개 oEmbed · 키 없음 · 할당량 없음) — 짝을 쓴 엔트리의 영상 속 사람과 맞대 본다(원장 D-170 보탬 2).
  const titleCache = new Map();
  const titleOf = async (v) => {
    if (!titleCache.has(v)) {
      const u = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${v}`)}&format=json`;
      titleCache.set(v, await fetch(u, { signal: AbortSignal.timeout(10_000) }).then((r) => (r.ok ? r.json().then((j) => String(j.title ?? "")) : "")).catch(() => ""));
    }
    return titleCache.get(v);
  };
  const titles = [];
  for (const c of cands) titles.push(await Promise.all((c.videoIds ?? []).map(titleOf)));

  const results = cands.map((cand, i) => ({ cand, ...classifyPair(cand, picks.get(i + 1) ?? null, snippets[i] ?? [], titles[i]) }));
  const rows = dictionaryRowsFrom(results);
  const searchUsd = (plan.allowed * cfg.usdPer1000) / 1000;
  const aiUsd = (tin / 1e6) * 1 + (tout / 1e6) * 5; // Haiku 4.5 = 입력 1달러 · 출력 5달러 / 100만 토큰
  const summary = {
    candidates: cands.length,
    searched: plan.allowed,
    ok: results.filter((r) => r.verdict === "ok").length,
    otherPerson: results.filter((r) => r.verdict === "other-person").length,
    romanized: results.filter((r) => r.verdict === "romanized").length,
    videoMismatch: results.filter((r) => r.verdict === "video-mismatch").length,
    noEvidence: results.filter((r) => r.verdict === "no-evidence").length,
    dictionaryRows: rows.length,
    haikuTokens: { input: tin, output: tout },
    usd: { search: +searchUsd.toFixed(4), ai: +aiUsd.toFixed(4) },
  };
  writeFileSync(`${OUT}.json`, JSON.stringify({ summary, results, rows }, null, 1));
  const LABEL = { "other-person": "① 다른 사람 이름", romanized: "② 소리 나는 대로 · 번역", "video-mismatch": "③ 영상 속 사람과 다름", "no-evidence": "근거 못 찾음" };
  const md = [
    `# 이름 사전 첫 채우기 검수 (${new Date().toISOString().slice(0, 10)})`,
    "",
    `짝 ${summary.candidates}개 · 통과 ${summary.ok} · ① ${summary.otherPerson} · ② ${summary.romanized} · ③ ${summary.videoMismatch} · 근거 못 찾음 ${summary.noEvidence} · 사전에 넣을 줄 ${rows.length}`,
    "",
    "| # | 거른 까닭 | 한글 이름 | 소속 | 지금 영어 칸 | 근거의 예명(영어) | 근거의 본명(영어) |",
    "|---|---|---|---|---|---|---|",
    ...results
      .filter((r) => r.verdict !== "ok")
      .map((r, n) => `| ${n + 1} | ${LABEL[r.verdict]} | ${r.cand.ko} | ${r.cand.affiliation || "—"} | ${r.cand.en} | ${r.official || "—"} | ${r.legalEn || "—"} |`),
  ].join("\n");
  writeFileSync(`${OUT}.md`, md + "\n");
  console.log(JSON.stringify(summary));

  if (WRITE) {
    for (const r of rows) await store.upsertDictionaryRow(db, r, "seed-verified-2026-12");
    console.log(`WRITE — official_names ${rows.length}줄`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
