/**
 * verify-official-names.lib.mjs — 이름 사전 첫 채우기 검수 (ENTRY-NAME-2 · 원장 D-170 보탬 · 대표 2026-12-22).
 *
 * 규칙(대표): 본명과 예명은 둘 다 맞는 이름이다. 지금 영어 칸이 근거에 나오는 그 사람의 본명이나 예명 중 하나와 맞으면
 * 그대로 사전에 넣는다. 거르는 것은 ① 다른 사람의 이름 ② 공식 표기가 따로 있는데 소리 나는 대로 적거나 번역한 이름,
 * 그리고 근거를 못 찾은 짝 — 이 셋만 표로 보고한다.
 */
import { planDictionaryRows } from "./seed-official-names.lib.mjs";

const HANGUL = /[가-힣]/;
const norm = (s) => String(s ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const same = (a, b) => norm(a) !== "" && norm(a) === norm(b);

/** 검수 후보 = 사전 계획의 짝 + 엇갈린 짝을 영어마다 따로. 짝마다 그 이름을 쓴 엔트리의 영상 번호(videoIds)를 싣는다. */
export function candidatesFrom(tournaments, contestants) {
  const { rows, conflicts } = planDictionaryRows(tournaments, contestants);
  const published = new Set(tournaments.filter((t) => t.status && t.status !== "draft").map((t) => t.id));
  const videos = new Map();
  for (const c of contestants) {
    const v = c.media?.embed?.videoId;
    if (!published.has(c.tournamentId) || typeof v !== "string" || !v) continue;
    const key = `${norm(c.name)}|${norm(c.affiliation)}|${norm(c.nameI18n?.en)}`;
    videos.set(key, [...new Set([...(videos.get(key) ?? []), v])]);
  }
  const withVideos = (c) => ({ ...c, videoIds: videos.get(`${norm(c.ko)}|${norm(c.affiliation)}|${norm(c.en)}`) ?? [] });
  return [...rows, ...conflicts.flatMap((c) => c.ens.map((en) => ({ ko: c.ko, en, affiliation: c.affiliation })))].map(withVideos);
}

/**
 * 검수 검색어 = 소속 + 한글 이름 + "프로필 English name". 지금 영어 칸은 넣지 않는다 — 넣으면 그 영어가 나오는 다른 사람 글도
 * 근거로 잡혀 틀린 짝이 통과했다(2026-12-22 지원 = Jiwon · 영상은 지우 · 대표 2026-12-25). "English name" 은 한국어 글만 와서
 * 영어 표기가 근거에 없던 문제(2026-12-22 실측 117/327)를 지금 영어 칸 없이 줄이려는 것.
 */
export function verifyQuery(c) {
  const aff = String(c.affiliation ?? "").trim();
  return `${aff && !same(aff, c.ko) ? `${aff} ` : ""}${c.ko} 프로필 English name`;
}

/**
 * 이름 하나가 영상 제목에 있는가 — functions/src/core/officialNames/webPick.ts `nameInText` 와 같은 규칙(이 스크립트는 빌드 없이
 * 시험하므로 옮겨 적음 · 같은 경우를 시험이 둘 다 본다). 짧은 이름(한 글자 · 로마자 세 글자 이하)은 낱말 하나로 따로 있을 때만.
 */
export function nameInTitle(title, name) {
  const n = norm(name);
  if (n === "") return false;
  if ([...n].length === 1 || /^[a-z0-9]{1,3}$/.test(n)) return String(title ?? "").split(/[\s\-‐-―_]+/u).map(norm).includes(n);
  return norm(title).includes(n);
}

export function buildVerifyPrompt(items) {
  const blocks = items.map((it) => {
    const head = `${it.i}. 한글 이름: ${it.ko}${it.affiliation ? ` (소속: ${it.affiliation})` : ""} · 지금 영어 칸: ${it.en}`;
    return [head, ...it.snippets.map((s) => `   - ${s.title} :: ${s.description}`)].join("\n");
  });
  return [
    "아래는 엔트리 이름 짝(한글 이름 · 지금 영어 칸)마다 웹 검색 결과다. 검색 결과만 근거로 답하라. 기억으로 채우지 않는다.",
    "",
    "항목마다:",
    "- ko · en = 그 한글 이름이 가리키는 사람(또는 그룹)의 공식 활동명(예명) 한국어 · 영어 표기. 검색 결과에 글자 그대로 나온 것만.",
    "- legalKo · legalEn = 그 사람의 본명이 검색 결과에 나오면 그 표기. 없으면 빈 문자열.",
    '- enOwner = 지금 영어 칸이 검색 결과에서 누구의 이름인지: "same"(이 사람의 예명이나 본명) · "other"(검색 결과에 나오는 다른 사람의 이름) · "unknown"(어느 쪽도 아님 — 소리 나는 대로 적었거나 번역한 이름 등).',
    "- 대소문자 · 띄어쓰기 · 기호는 검색 결과 그대로. 번호(i)는 목록 번호 그대로.",
    "",
    ...blocks,
    "",
    '반환은 JSON 객체 하나: { "names": [ { "i": number, "ko": string, "en": string, "legalKo": string, "legalEn": string, "enOwner": "same"|"other"|"unknown" } ] }',
    "JSON 외 텍스트 금지.",
  ].join("\n");
}

export function parseVerify(text) {
  const out = new Map();
  let rows;
  try {
    const m = String(text).match(/\{[\s\S]*\}/);
    rows = JSON.parse(m ? m[0] : text)?.names;
  } catch {
    return out;
  }
  if (!Array.isArray(rows)) return out;
  const t = (v) => (typeof v === "string" ? v.trim() : "");
  for (const r of rows) {
    if (!Number.isInteger(r?.i) || out.has(r.i)) continue;
    out.set(r.i, { ko: t(r.ko), en: t(r.en), legalKo: t(r.legalKo), legalEn: t(r.legalEn), enOwner: ["same", "other"].includes(r.enOwner) ? r.enOwner : "unknown" });
  }
  return out;
}

/**
 * 짝 하나 판정. 근거 = 검색 글(제목 + 설명). 고른 이름은 글에 글자 그대로 있어야 쓴다.
 * ok = 우리 한글 이름이 그 사람(예명 · 본명 · 들어 있음)이고, 영어 칸이 예명 · 본명 중 하나이고, 영상 제목(titles · 있으면)에 짝의 이름이 있다.
 */
export function classifyPair(cand, pick, snippets, titles = []) {
  const text = norm(snippets.map((s) => `${s.title} ${s.description}`).join(" "));
  const inText = (n) => norm(n) !== "" && text.includes(norm(n));
  if (!pick || !HANGUL.test(pick.ko) || HANGUL.test(pick.en) || !inText(pick.ko) || !inText(pick.en)) {
    return { verdict: "no-evidence", official: "" };
  }
  const legalKo = pick.legalKo && inText(pick.legalKo) ? pick.legalKo : "";
  const legalEn = pick.legalEn && inText(pick.legalEn) ? pick.legalEn : "";
  const kos = [pick.ko, legalKo].filter(Boolean);
  const samePerson = kos.some((k) => same(k, cand.ko) || norm(cand.ko).includes(norm(k)));
  if (!samePerson) return { verdict: "no-evidence", official: pick.en, found: { ko: pick.ko, en: pick.en } };
  const ens = [pick.en, legalEn].filter(Boolean);
  if (ens.some((e) => same(e, cand.en))) {
    // 영상 제목 먼저(원장 D-170 보탬 2) — 그 짝을 쓴 엔트리의 영상 제목에 짝의 이름이 없으면 넣지 않는다(그룹 무대 영상도).
    const ts = titles.filter((t) => norm(t) !== "");
    const names = [cand.ko, cand.en, pick.ko, pick.en, legalKo, legalEn].filter(Boolean); // 본명 · 예명 둘 다 맞는 이름
    if (ts.length && !ts.some((t) => names.some((n) => nameInTitle(t, n)))) return { verdict: "video-mismatch", official: pick.en, legalEn };
    return { verdict: "ok", official: pick.en, legalEn };
  }
  if (pick.enOwner === "other") return { verdict: "other-person", official: pick.en, legalEn };
  return { verdict: "romanized", official: pick.en, legalEn };
}

/** 사전에 넣을 줄 — 통과만. 같은 한글 이름 + 소속에 통과가 둘이면 예명(official)과 같은 쪽, 없으면 먼저 것. */
export function dictionaryRowsFrom(results) {
  const byKey = new Map();
  for (const r of results) {
    if (r.verdict !== "ok") continue;
    const key = `${norm(r.cand.ko)}|${norm(r.cand.affiliation)}`;
    const cur = byKey.get(key);
    if (!cur || (!same(cur.cand.en, r.official) && same(r.cand.en, r.official))) byKey.set(key, r);
  }
  return [...byKey.values()].map((r) => ({ ko: r.cand.ko, en: r.cand.en, affiliation: r.cand.affiliation }));
}
