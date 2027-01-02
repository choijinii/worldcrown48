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

/* ── LEDGER-SLIP-1(원장 D-180) — 결정은 쪽지 파일로 ─────────────────────────
 * 쪽지 = outputs/decisions/ 안의 D-번호_짧은-제목_날짜.md 하나 · 네 줄(무엇 · 정의 · 왜 · 아니라고 한 것).
 * 원장 + 아직 안 옮긴 쪽지 = 결정 원장. 원장 파일은 "원장 옮겨 적기" PR 만 고친다. */
export const LEDGER_PATH = "outputs/DECISIONS_결정원장_v1.0_2026-09-11.md";
export const SLIP_DIR = "outputs/decisions";
export const SLIP_MOVED = "_옮김";
export const TRANSFER_MARK = "원장 옮겨 적기";
const FOUR = ["무엇", "정의", "왜", "아니라고 한 것"];

/** "D-180_짧은-제목_2026-12-29.md" → { num, title, date } · 틀리면 null. */
export function slipName(name) {
  const m = /^D-(\d+)_(.+)_(\d{4})-(\d{2})-(\d{2})\.md$/.exec(name);
  if (!m) return null;
  const [, n, title, y, mo, d] = m;
  if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return null;
  return { num: Number(n), title, date: `${y}-${mo}-${d}` };
}

/** ⓐ 쪽지마다 이름 · 제목 줄 번호 · 네 줄. slips = [{ name, text }] (README.md 는 넣지 않는다). */
export function slipChecks(slips) {
  const fails = [];
  for (const { name, text } of slips) {
    const p = slipName(name);
    if (!p) {
      fails.push(`ⓐ 쪽지 이름이 'D-번호_짧은-제목_날짜.md' 가 아님: ${name}`);
      continue;
    }
    const head = text.split("\n").find((l) => l.startsWith("## D-")) ?? "";
    if (!new RegExp(`^## D-${p.num}(?!\\d)`).test(head)) fails.push(`ⓐ ${name}: 제목 줄이 '## D-${p.num} …' 로 시작하지 않음`);
    for (const k of FOUR) {
      const line = text.split("\n").find((l) => l.startsWith(`- **${k}**`));
      const body = line?.slice(`- **${k}**`.length).replace(/^[\s—:-]+/, "").trim();
      if (!body) fails.push(`ⓐ ${name}: '${k}' 줄이 없거나 비었음`);
    }
  }
  return fails;
}

/** 원장 본문의 결정 번호('## D-번호' 머리만). */
export function ledgerNumbers(ledger) {
  return [...ledger.matchAll(/^## D-(\d+)(?!\d)/gm)].map((m) => Number(m[1]));
}

/** ⓑ 쪽지 번호가 원장 번호와 겹치거나 쪽지끼리 겹치면 실패. */
export function numberChecks(ledger, slips) {
  const fails = [];
  const inLedger = new Set(ledgerNumbers(ledger));
  const seen = new Map();
  for (const { name } of slips) {
    const p = slipName(name);
    if (!p) continue;
    if (inLedger.has(p.num)) fails.push(`ⓑ D-${p.num} 이 원장에 이미 있음: ${name}`);
    if (seen.has(p.num)) fails.push(`ⓑ D-${p.num} 쪽지가 둘: ${seen.get(p.num)} · ${name}`);
    else seen.set(p.num, name);
  }
  return fails;
}

/** ⓒ PR 이 원장 파일을 고쳤는데 제목에 '원장 옮겨 적기'가 없으면 실패. */
export function ledgerEditChecks(changedFiles, prTitle = "") {
  if (!changedFiles.includes(LEDGER_PATH)) return [];
  if (prTitle.includes(TRANSFER_MARK)) return [];
  return [`ⓒ 원장 파일을 고쳤음 — 새 결정은 ${SLIP_DIR}/ 쪽지로 적는다(원장은 제목에 '${TRANSFER_MARK}'가 있는 PR 만 고친다)`];
}

// ── CLAUDE.md 개정 이력 · 버전 줄 (원장 D-186 · 2026-12-30) ──────────────────────
// 기능 PR 은 CLAUDE.md 의 개정 이력 · 버전 줄을 고치지 않는다(여러 PR 이 같은 자리에 한 줄씩 덧붙여 충돌).
// 결정은 쪽지에만 적고, CLAUDE.md 에 옮기는 일은 "원장 옮겨 적기" PR 이 함께 한다.
// 본문 규칙을 꼭 바꿔야 하는 PR 만 예외 — PR 본문 첫 줄에 CLAUDE_BODY_MARK 를 적는다(그때도 버전 · 이력 줄은 안 고침).
export const CLAUDE_BODY_MARK = "CLAUDE.md 본문 고침";

/** 버전 줄(머리 `# v2.xx (` · 제목 `# WorldCrown48 — CLAUDE.md v` · 꼬리 `*© … CLAUDE.md v`) 또는 개정 이력 표의 행(`| v2.xx |` · `| **v2.xx** |`). */
export function isClaudeMdVersionLine(line) {
  return (
    /^# v\d+\.\d+ \(/.test(line) ||
    /^# WorldCrown48 — CLAUDE\.md v\d/.test(line) ||
    /^\*© .*CLAUDE\.md v\d/.test(line) ||
    /^\|\s*\**v\d+\.\d+\**\s*\|/.test(line)
  );
}

/** unified diff 에서 더한 줄 · 뺀 줄의 글(파일 머리 +++ · --- 는 뺀다). */
export function changedLines(diff) {
  return diff
    .split("\n")
    .filter((l) => (l.startsWith("+") && !l.startsWith("+++ ")) || (l.startsWith("-") && !l.startsWith("--- ")))
    .map((l) => l.slice(1));
}

/** ⓓ 버전 · 이력 줄은 옮겨 적기 PR 만 · ⓔ 본문 줄은 옮겨 적기 PR 또는 PR 본문 첫 줄에 CLAUDE_BODY_MARK. */
export function claudeMdEditChecks(lines, prTitle = "", prBody = "") {
  if (prTitle.includes(TRANSFER_MARK)) return [];
  const real = lines.filter((l) => l.trim() !== "");
  const version = real.filter(isClaudeMdVersionLine);
  const body = real.filter((l) => !isClaudeMdVersionLine(l));
  const out = [];
  for (const l of version)
    out.push(`ⓓ CLAUDE.md 개정 이력 · 버전 줄을 고쳤음 — '${TRANSFER_MARK}' PR 이 쪽지와 함께 옮긴다: ${l.trim().slice(0, 70)}`);
  const firstLine = (prBody ?? "").split("\n")[0];
  if (body.length && !firstLine.includes(CLAUDE_BODY_MARK))
    out.push(
      `ⓔ CLAUDE.md 본문을 ${body.length}줄 고쳤음 — 결정은 쪽지에만 적는다. 본문 규칙을 꼭 바꿔야 하면 PR 본문 첫 줄에 '${CLAUDE_BODY_MARK}'을 적는다`,
    );
  return out;
}
