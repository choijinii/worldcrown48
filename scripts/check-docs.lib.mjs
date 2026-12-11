// 문서 검사 3가지의 순수 함수 (DOC-PR D-77 · 지시서 §11.2).
// 파일·git 을 읽는 일은 check-docs.mjs 가 하고, 여기는 글자만 본다 — 단위 시험이 쉽도록.

/** 바뀐 줄(diff 추가 줄)에 나오면 안 되는 낱말. */
export const FORBIDDEN = [
  { word: "FIFA", re: /FIFA/ },
  { word: "참가자", re: /참가자/ },
  { word: "투표", re: /투표/ },
  { word: "Vote", re: /\bVote\b/ },
  { word: "표(단위)", re: /\d\s*표/ },
  { word: "팀 경로", re: /팀 경로/ },
  { word: "월드컵", re: /월드컵/ },
];

/** 금지 낱말을 쓰되 '쓰지 말라'고 적는 자리 — 검사 전에 지운다. */
export const FORBIDDEN_EXCEPTIONS = [
  "이상형 월드컵", // 서비스 방식 설명
  "'팀 경로'라 부르지 않는다", // 원장 D-75 정의
  "팀 경로(코드 이름)", // 금지 표의 금지 칸
];

/** unified diff 에서 추가된 줄만 { file, text } 로. */
export function addedLines(diff) {
  const out = [];
  let file = null;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      file = line.replace(/^\+\+\+ (b\/)?/, "");
      continue;
    }
    if (line.startsWith("+") && file) out.push({ file, text: line.slice(1) });
  }
  return out;
}

export function findForbidden(lines) {
  const hits = [];
  for (const { file, text } of lines) {
    let t = text;
    for (const ex of FORBIDDEN_EXCEPTIONS) t = t.split(ex).join("");
    for (const f of FORBIDDEN) if (f.re.test(t)) hits.push({ file, word: f.word, text });
  }
  return hits;
}

const PATH_RE = /(?:^|[^A-Za-z0-9_./-])((?:marketing|docs|lib)\/[^\s`'")\]|*,，]+)/g;

/** 문서 속 `marketing/` · `docs/` · `lib/` 상대 경로. 끝의 문장부호는 뗀다. */
export function extractPaths(text) {
  const set = new Set();
  for (const m of text.matchAll(PATH_RE)) {
    let p = m[1].replace(/[.:;·]+$/, "");
    if (p.includes("…")) continue; // "lib/…" 같은 자리표시
    set.add(p);
  }
  return [...set];
}

/** 버전 기록 행(| v2.1 | … · | **v2.9** | …)은 옛 기록 — 그때의 경로를 그대로 둔다. 링크 검사 전에 뺀다. */
export function withoutChangelogRows(text) {
  return text
    .split("\n")
    .filter((l) => !/^\|\s*\**v\d/.test(l))
    .join("\n");
}

const MODULE_EXT = ["", ".ts", ".tsx", ".mjs", ".js", ".md"];

/** exists(path) → boolean 을 받아, 확장자 없는 모듈 경로까지 찾아본 뒤 없는 것만. */
export function missingPaths(paths, exists, allowlist = []) {
  return paths.filter((p) => !allowlist.includes(p) && !MODULE_EXT.some((e) => exists(p + e)));
}

/** 원장 D-77 정의 줄의 원칙 문장(굵은 따옴표 안). */
export function ledgerPrinciple(ledger) {
  const start = ledger.indexOf("## D-77 ");
  if (start < 0) return null;
  const next = ledger.indexOf("\n## D-", start + 1);
  const block = ledger.slice(start, next < 0 ? undefined : next);
  const def = block.split("\n").find((l) => l.startsWith("- **정의**"));
  const m = def && def.match(/\*\*"([^"]+)"\*\*/);
  return m ? m[1] : null;
}

function section(md, headingStart) {
  const i = md.indexOf(headingStart);
  if (i < 0) return "";
  const j = md.indexOf("\n## ", i + 1);
  return md.slice(i, j < 0 ? undefined : j);
}

/** Stale-Doc 대조. 실패한 항목의 설명 목록(빈 배열 = 통과). */
export function staleChecks(claude, ledger) {
  const fails = [];
  const principle = ledgerPrinciple(ledger);
  const row6 = claude.split("\n").find((l) => l.startsWith("| 6 |")) ?? "";
  if (!principle) fails.push("① 원장 D-77 정의 줄에서 원칙 문장을 찾지 못함");
  else if (!row6.includes(principle)) fails.push("① 불변 원칙 6행에 원장 D-77 원칙 문장이 글자 그대로 없음");

  const launch = section(claude, "## 🚀 런칭 목표일");
  if (!launch.includes("2026-11-26")) fails.push("② 런칭 절에 2026-11-26 없음");
  // 원장 D-147 — 런칭일은 2026-12-10. 11/26 은 지우지 않고 밀림으로 남긴다(위 줄이 지킨다).
  if (!launch.includes("런칭 = 2026-12-10")) fails.push("② 런칭 절에 '런칭 = 2026-12-10' 없음(원장 D-147)");

  const order = launch.split("\n").find((l) => l.includes("런칭 전 작업 순서")) ?? "";
  if (!order.includes("IMAGE-1 PR 1 · 2 · 3")) fails.push("③ 런칭 전 순서 줄에 'IMAGE-1 PR 1 · 2 · 3' 없음");

  if (row6.replace(/~~[^~]*~~/g, "").includes("Level 1 자동허용"))
    fails.push("④ 불변 원칙 6행에 'Level 1 자동허용'이 취소선 밖에 남아 있음");

  for (const l of launch.split("\n"))
    if (/10[\/-]0?8(?!\d)/.test(l) && !l.includes("49일 밀림"))
      fails.push(`⑤ 런칭 절에 10/08(10/8)이 '49일 밀림' 문맥 밖에 남음: ${l.trim().slice(0, 60)}`);

  // ⑥ D-20(디자인 정본)은 D-85로 바뀜 — 옛 기록(버전 머리 줄 · 버전 기록 행 · 취소선) 밖에서 D-20 만 홀로 남지 않게.
  for (const l of withoutChangelogRows(claude).split("\n")) {
    if (/^#\s*v\d/.test(l)) continue;
    const live = l.replace(/~~[^~]*~~/g, "");
    if (/D-20(?!\d)/.test(live) && !l.includes("D-85"))
      fails.push(`⑥ D-20 이 'D-85로 바뀜' 없이 지금 규칙으로 남음: ${l.trim().slice(0, 60)}`);
  }
  return fails;
}

/** LANGUAGE.md — 원장 D-86 새 낱말(조기 마감 · 숨김)이 §17 에 있는지. */
export function languageChecks(language) {
  const sec = section(language, "## 17.");
  if (!sec) return ["⑦ LANGUAGE.md §17(조기 마감 · 숨김) 절이 없음"];
  return ["조기 마감", "숨김", "D-86", "tournamentDeadline", "hidden"]
    .filter((w) => !sec.includes(w))
    .map((w) => `⑦ LANGUAGE.md §17 에 '${w}' 없음`);
}

/**
 * IMAGE-1 PR 3 — 원장 D-91 · D-92 · D-93 · D-83 바뀜 두 줄 ↔ CLAUDE.md(대진 흐름 #14 · v2.13).
 * 결정이 원장에만 있고 진입점 문서에 안 실리면 다음 세션이 낡은 규칙을 믿는다(Stale-Doc Guard).
 */
export function takedownDocChecks(claude, ledger) {
  const fails = [];
  for (const id of ["D-91", "D-92", "D-93"])
    if (!new RegExp(`^## ${id} `, "m").test(ledger)) fails.push(`⑧ 원장에 ${id} 절이 없음`);
  const d83 = section(ledger, "## D-83 ");
  if (!(d83.includes("바뀜") && d83.includes("ⓘ") && d83.includes("2027-02-26")))
    fails.push("⑧ 원장 D-83 에 '바뀜' 두 줄(ⓘ 안 만듦 · report@ 2027-02-26 점검)이 없음");
  const row14 = claude.split("\n").find((l) => l.startsWith("14. ")) ?? "";
  if (!(row14.includes("내리기 스위치") && row14.includes("영상 대회")))
    fails.push("⑧ CLAUDE.md 대진 흐름 #14 의 내리기 스위치 설명에 '영상 대회'가 없음");
  if (!claude.includes("v2.13")) fails.push("⑧ CLAUDE.md 개정 이력에 v2.13 이 없음");
  return fails;
}

/** 이용약관 5.4(권리자의 내리기 요청)가 세 언어 파일에 모두 있고 창구 policy@ · 24시간이 들어 있는지(D-83). */
export function termsTakedownChecks(texts) {
  const fails = [];
  for (const lang of ["ko", "en", "es"]) {
    const md = texts[lang] ?? "";
    const i = md.indexOf("### 5.4");
    if (i < 0) {
      fails.push(`⑨ content/${lang}/terms.md 에 5.4절이 없음`);
      continue;
    }
    const j = md.indexOf("\n### ", i + 1);
    const sec = md.slice(i, j < 0 ? undefined : j);
    for (const w of ["policy@worldcrown48.com", "24"])
      if (!sec.includes(w)) fails.push(`⑨ content/${lang}/terms.md 5.4절에 '${w}' 없음`);
  }
  return fails;
}

/** 결정 자동 진행 규칙(대표 2026-12-10) — 머리 줄부터 이어지는 "- " 줄 묶음. 없으면 빈 글. */
export const AUTO_PROCEED_HEAD = "- 결정 자동 진행 규칙(";
export const AUTO_PROCEED_MUST = ["자동 진행: ○○를 △△로 했습니다(근거: …)", "① 돈", "② 대상", "③ 얼굴", "④ 밖으로 나감", "⑤ 되돌리기 어려움", "모아서 묻는다", "되돌린다"];

export function autoProceedBlock(text) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.startsWith(AUTO_PROCEED_HEAD));
  if (start < 0) return "";
  let end = start;
  while (end < lines.length && lines[end].startsWith("- ")) end++;
  return lines.slice(start, end).join("\n");
}

/**
 * ⑨ 같은 규칙 글이 세 곳(CLAUDE.md · 세션 규칙 파일 · 프로젝트 지침 파일)에 글자 그대로 있는지.
 * files = { 이름: 글 } — 첫 이름이 기준.
 */
export function autoProceedChecks(files, must = AUTO_PROCEED_MUST) {
  const fails = [];
  const names = Object.keys(files);
  const blocks = names.map((n) => autoProceedBlock(files[n]));
  names.forEach((n, i) => {
    if (!blocks[i]) fails.push(`⑨ ${n} 에 결정 자동 진행 규칙이 없음`);
    else if (blocks[0] && blocks[i] !== blocks[0]) fails.push(`⑨ ${n} 의 결정 자동 진행 규칙이 ${names[0]} 와 글자가 다름`);
  });
  if (blocks[0]) for (const w of must) if (!blocks[0].includes(w)) fails.push(`⑨ 결정 자동 진행 규칙에 '${w}' 없음`);
  return fails;
}
