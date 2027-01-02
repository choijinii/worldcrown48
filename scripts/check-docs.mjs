#!/usr/bin/env node
// 문서 검사 3가지 — 금지 낱말 · 링크 깨짐 · Stale-Doc 대조 (DOC-PR D-77 · 지시서 §11.2).
// 로컬 파일과 git diff 만 읽는다. 기준(base)은 DOCS_BASE (기본 origin/main) 와의 merge-base.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import {
  addedLines,
  autoProceedChecks,
  changedLines,
  claudeMdEditChecks,
  extractPaths,
  withoutChangelogRows,
  findForbidden,
  languageChecks,
  ledgerEditChecks,
  numberChecks,
  SLIP_DIR,
  slipChecks,
  missingPaths,
  staleChecks,
  takedownDocChecks,
  termsTakedownChecks,
} from "./check-docs.lib.mjs";

const DOCS = ["CLAUDE.md", "LANGUAGE.md"];
const LEDGER = "outputs/DECISIONS_결정원장_v1.0_2026-09-11.md";
const base = process.env.DOCS_BASE || "origin/main";

// core.quotePath=false — 한글 파일 이름(원장 · 쪽지)을 "\352\262…" 로 감싸지 않게. 감싸면 ⓒ 가 원장 고침을 못 본다(LEDGER-SLIP-1 에서 실제로 놓침).
const git = (...args) => execFileSync("git", ["-c", "core.quotePath=false", ...args], { encoding: "utf8" });
const mergeBase = git("merge-base", base, "HEAD").trim();
// merge-base 와 작업 트리를 비교 — 커밋 전에도 같은 결과(로컬 빨강/초록 확인용).
// 금지 낱말은 쪽지(outputs/decisions/)의 바뀐 줄도 본다(LEDGER-SLIP-1 · 원장 D-180).
const diff = git("diff", "--unified=0", mergeBase, "--", ...DOCS, SLIP_DIR);

let failed = false;
const report = (title, items) => {
  console.log(`${items.length ? "✗" : "✓"} ${title}${items.length ? ` — ${items.length}건` : ""}`);
  for (const i of items) console.log(`    ${i}`);
  if (items.length) failed = true;
};

report(
  "금지 낱말 (바뀐 줄)",
  findForbidden(addedLines(diff)).map((h) => `${h.file}: "${h.word}" ← ${h.text.trim().slice(0, 80)}`),
);

const allow = JSON.parse(readFileSync("scripts/docs-link-allowlist.json", "utf8"));
const allowPaths = allow.map((a) => a.path);
const broken = [];
for (const f of DOCS) {
  for (const p of missingPaths(extractPaths(withoutChangelogRows(readFileSync(f, "utf8"))), existsSync, allowPaths))
    broken.push(`${f}: ${p}`);
}
report("링크 깨짐 (marketing/ · docs/ · lib/)", broken);

report("Stale-Doc 대조", [
  ...staleChecks(readFileSync("CLAUDE.md", "utf8"), readFileSync(LEDGER, "utf8")),
  ...languageChecks(readFileSync("LANGUAGE.md", "utf8")),
  ...takedownDocChecks(readFileSync("CLAUDE.md", "utf8"), readFileSync(LEDGER, "utf8")),
]);

// IMAGE-1 PR 3 — 정책 문서는 고치지 않고 대조만 한다(지시서 §3).
report(
  "이용약관 5.4 세 언어 (policy@ · 24시간)",
  termsTakedownChecks(Object.fromEntries(["ko", "en", "es"].map((l) => [l, readFileSync(`content/${l}/terms.md`, "utf8")]))),
);

// 결정 자동 진행 규칙(대표 2026-12-10) — 세 곳의 글자가 같은지.
report(
  "결정 자동 진행 규칙 세 곳 (CLAUDE.md · 세션 규칙 · 프로젝트 지침)",
  autoProceedChecks({
    "CLAUDE.md": readFileSync("CLAUDE.md", "utf8"),
    ".claude/session-rules.md": readFileSync(".claude/session-rules.md", "utf8"),
    "outputs/PROJECT-INSTRUCTIONS_wc48_v1.0_2026-11-08.md": readFileSync("outputs/PROJECT-INSTRUCTIONS_wc48_v1.0_2026-11-08.md", "utf8"),
  }),
);

// LEDGER-SLIP-1(원장 D-180) — 결정은 쪽지 파일로. 원장 + 아직 안 옮긴 쪽지 = 결정 원장.
// 쪽지 = outputs/decisions/ 바로 아래 .md(README.md 빼고) · 옮긴 쪽지(_옮김/)는 원장에 들어가 있으므로 보지 않는다.
const slips = existsSync(SLIP_DIR)
  ? readdirSync(SLIP_DIR, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name !== "README.md" && !d.name.startsWith("."))
      .map((d) => ({ name: d.name, text: readFileSync(`${SLIP_DIR}/${d.name}`, "utf8") }))
  : [];
report(`결정 쪽지 ⓐ 이름 · 네 줄 (${slips.length}장)`, slipChecks(slips));
report("결정 쪽지 ⓑ 원장과 번호 겹침", numberChecks(readFileSync(LEDGER, "utf8"), slips));
// ⓒ ⓓ ⓔ PR 에서만 — main 에 들어온 뒤(push)는 옮겨 적기 병합도 원장 · CLAUDE.md 를 고치므로 보지 않는다.
if (process.env.GITHUB_EVENT_NAME === "push") console.log("- 원장 직접 고침 ⓒ · CLAUDE.md 고침 ⓓ ⓔ — main push 라 건너뜀");
else {
  const changed = git("diff", "--name-only", mergeBase).split("\n").filter(Boolean);
  report("원장 직접 고침 ⓒ (옮겨 적기 PR 만 원장을 고친다)", ledgerEditChecks(changed, process.env.PR_TITLE ?? ""));
  // ⓓ · ⓔ CLAUDE.md — 개정 이력 · 버전 줄은 옮겨 적기 PR 만, 본문은 PR 본문 첫 줄 예외 표시(원장 D-186).
  report(
    "CLAUDE.md 고침 ⓓ 이력 · 버전 줄 ⓔ 본문 (옮겨 적기 PR 이 함께 옮긴다)",
    claudeMdEditChecks(
      changedLines(git("diff", "--unified=0", mergeBase, "--", "CLAUDE.md")),
      process.env.PR_TITLE ?? "",
      process.env.PR_BODY ?? "",
    ),
  );
}

process.exit(failed ? 1 : 0);
