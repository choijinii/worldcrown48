#!/usr/bin/env node
// 문서 검사 3가지 — 금지 낱말 · 링크 깨짐 · Stale-Doc 대조 (DOC-PR D-77 · 지시서 §11.2).
// 로컬 파일과 git diff 만 읽는다. 기준(base)은 DOCS_BASE (기본 origin/main) 와의 merge-base.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import {
  addedLines,
  autoProceedChecks,
  extractPaths,
  withoutChangelogRows,
  findForbidden,
  languageChecks,
  missingPaths,
  staleChecks,
  takedownDocChecks,
  termsTakedownChecks,
} from "./check-docs.lib.mjs";

const DOCS = ["CLAUDE.md", "LANGUAGE.md"];
const LEDGER = "outputs/DECISIONS_결정원장_v1.0_2026-09-11.md";
const base = process.env.DOCS_BASE || "origin/main";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const mergeBase = git("merge-base", base, "HEAD").trim();
// merge-base 와 작업 트리를 비교 — 커밋 전에도 같은 결과(로컬 빨강/초록 확인용).
const diff = git("diff", "--unified=0", mergeBase, "--", ...DOCS);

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

process.exit(failed ? 1 : 0);
