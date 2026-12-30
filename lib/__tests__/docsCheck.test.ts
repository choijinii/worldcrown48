// 문서 검사(scripts/check-docs.lib.mjs) 로직 시험 — 가드가 조용히 고장 나면 초록도 뜻이 없다.
import { describe, expect, it } from "vitest";
import {
  autoProceedBlock,
  autoProceedChecks,
  addedLines,
  extractPaths,
  findForbidden,
  ledgerPrinciple,
  missingPaths,
  languageChecks,
  changedLines,
  claudeMdEditChecks,
  isClaudeMdVersionLine,
  ledgerEditChecks,
  ledgerNumbers,
  numberChecks,
  slipChecks,
  slipName,
  staleChecks,
  takedownDocChecks,
  termsTakedownChecks,
  withoutChangelogRows,
} from "../../scripts/check-docs.lib.mjs";

const PRINCIPLE = "런칭 후 언론사 등록 전까지는, 막지 않는다. 적극 수렴한다.";
const LEDGER = [
  "## D-76 · 무대",
  '- **정의** — **"다른 문장"**',
  "## D-77 · 이미지 엔트리",
  "- **무엇** — 무엇",
  `- **정의** — *원칙 문장*: **"${PRINCIPLE}"** 법적인 문제는…`,
  "## D-83 · 창구",
].join("\n");

const claude = (row6: string, launch: string[]) =>
  ["## 🔒 불변 원칙", `| 6 | 이미지 소싱 | ${row6} |`, "", "## 🚀 런칭 목표일과 런칭 전 순서", ...launch, "## 🚀 MVP"].join("\n");

const GOOD_LAUNCH = [
  "- **런칭 = 2026-12-10(목)** — 원래 목표 10/08과 2026-11-26은 밀림으로 남긴다: 10/08 → 11/26 '49일 밀림'",
  "- **런칭 전 작업 순서**: ARENA-2(✅) → IMAGE-1 PR 1 · 2 · 3 → 크라운 카드",
  "- 그 뒤 카테고리의 날짜는 11/26 런칭 기준",
];

describe("addedLines", () => {
  it("diff 의 + 줄만 파일 이름과 함께 모은다 (+++ 머리·- 줄 제외)", () => {
    const diff = "+++ b/CLAUDE.md\n@@ -1 +1 @@\n-옛 줄\n+새 줄\n+++ b/LANGUAGE.md\n+둘째";
    expect(addedLines(diff)).toEqual([
      { file: "CLAUDE.md", text: "새 줄" },
      { file: "LANGUAGE.md", text: "둘째" },
    ]);
  });
});

describe("findForbidden", () => {
  const f = (text: string) => findForbidden([{ file: "CLAUDE.md", text }]).map((h) => h.word);
  it("금지 낱말을 잡는다", () => {
    expect(f("FIFA 표준")).toEqual(["FIFA"]);
    expect(f("참가자 48명")).toEqual(["참가자"]);
    expect(f("투표 화면")).toEqual(["투표"]);
    expect(f("Vote Now")).toEqual(["Vote"]);
    expect(f("1일 5표")).toEqual(["표(단위)"]);
    expect(f("팀 경로로 채운다")).toEqual(["팀 경로"]);
    expect(f("월드컵 방식")).toEqual(["월드컵"]);
  });
  it("Voter · 표(table) · 예외 구절은 통과", () => {
    expect(f("Voter 흐름 · 도메인 표 · 순서표")).toEqual([]);
    expect(f("이상형 월드컵 방식")).toEqual([]);
    expect(f("코드 밖에서 '팀 경로'라 부르지 않는다")).toEqual([]);
    expect(f("| 팀 경로(코드 이름) | 팀 AI 지시문 |")).toEqual([]);
  });
});

describe("extractPaths · missingPaths", () => {
  it("marketing/ · docs/ · lib/ 경로만, 끝 문장부호와 자리표시는 뺀다", () => {
    const text = "정본 `marketing/a.md` · docs/b/. 그리고 lib/c.ts) 와 lib/… 와 app/d.ts";
    expect(extractPaths(text).sort()).toEqual(["docs/b/", "lib/c.ts", "marketing/a.md"]);
  });
  it("확장자 없는 모듈 경로는 .tsx 등으로 찾고, allowlist 는 건너뛴다", () => {
    const files = new Set(["components/x.tsx", "lib/y.tsx"]);
    const exists = (p: string) => files.has(p);
    expect(missingPaths(["lib/y", "lib/z.ts", "lib/old.ts"], exists, ["lib/old.ts"])).toEqual(["lib/z.ts"]);
  });
});

describe("withoutChangelogRows", () => {
  it("버전 기록 행(| v… · | **v…)은 옛 기록이라 링크 검사에서 뺀다", () => {
    const text = "본문 `lib/a.ts`\n| **v2.1** | 2026-08-08 | 옛 `lib/old.ts` |\n| v1.0 | 옛 lib/older.ts |\n| 표 | lib/b.ts |";
    expect(extractPaths(withoutChangelogRows(text)).sort()).toEqual(["lib/a.ts", "lib/b.ts"]);
  });
});

describe("ledgerPrinciple", () => {
  it("D-77 정의 줄의 굵은 따옴표 안 문장 (다른 D 번호 것은 아님)", () => {
    expect(ledgerPrinciple(LEDGER)).toBe(PRINCIPLE);
  });
});

describe("staleChecks", () => {
  it("모두 맞으면 빈 배열", () => {
    const row6 = `이미지 엔트리 원칙(원장 D-77): ${PRINCIPLE} ~~Level 1 자동허용(CC)~~`;
    expect(staleChecks(claude(row6, GOOD_LAUNCH), LEDGER)).toEqual([]);
  });
  it("옛 문서(main f3170b8 모양)는 ①~⑤ 전부 실패", () => {
    const fails = staleChecks(
      claude("Level 1 자동허용(CC) / Level 2 수동승인(SNS)", [
        "- **런칭 목표일 = 2026-10-08(목)**",
        "- **런칭 전 작업 순서**: ARENA-2 → 크라운 카드",
        "- 그 뒤 카테고리의 날짜는 10/8 런칭 기준",
      ]),
      LEDGER,
    );
    expect(fails.map((s) => s[0])).toEqual(["①", "②", "②", "③", "④", "⑤", "⑤"]);
  });
  it("런칭 절이 11/26 런칭으로 남아 있으면 ② (원장 D-147 — 런칭일 2026-12-10)", () => {
    const row6 = `이미지 엔트리 원칙(원장 D-77): ${PRINCIPLE}`;
    const old = ["- **런칭 = 2026-11-26(목)** — 원래 목표 10/08은 '49일 밀림'으로 남긴다", ...GOOD_LAUNCH.slice(1)];
    expect(staleChecks(claude(row6, old), LEDGER)).toEqual(["② 런칭 절에 '런칭 = 2026-12-10' 없음(원장 D-147)"]);
  });
  it("12/10 만 남기고 11/26 을 지우면 ② (밀림으로 남긴다 — D-10)", () => {
    const row6 = `이미지 엔트리 원칙(원장 D-77): ${PRINCIPLE}`;
    const only = ["- **런칭 = 2026-12-10(목)**", ...GOOD_LAUNCH.slice(1)];
    expect(staleChecks(claude(row6, only), LEDGER)).toEqual(["② 런칭 절에 2026-11-26 없음"]);
  });
  it("원칙 문장이 한 글자라도 다르면 ①", () => {
    const row6 = PRINCIPLE.replace("적극", "즉시");
    expect(staleChecks(claude(row6, GOOD_LAUNCH), LEDGER)).toEqual([
      "① 불변 원칙 6행에 원장 D-77 원칙 문장이 글자 그대로 없음",
    ]);
  });
});

describe("staleChecks ⑥ — D-20 은 D-85로 바뀜 (2026-11-06)", () => {
  const row6 = `이미지 엔트리 원칙(원장 D-77): ${PRINCIPLE}`;
  const withLine = (l: string) => claude(row6, GOOD_LAUNCH) + "\n" + l;
  it("지금 규칙 줄에 D-20 만 있으면 실패", () => {
    expect(staleChecks(withLine("| 클로드 디자인 | **디자인 정본(D-20)** — 값은 여기서만 |"), LEDGER).map((s) => s[0])).toEqual(["⑥"]);
  });
  it("D-85 와 같이 있거나 취소선 · 버전 기록 행 · 버전 머리 줄이면 통과", () => {
    for (const l of [
      "| 클로드 디자인 | ~~디자인 정본(D-20)~~ **D-85로 바뀜** |",
      "값 → 정본 규칙 C(~~D-20~~ → D-85)",
      "| **v2.8** | 2026-10-04 | 디자인 정본 = 클로드 디자인(D-20) |",
      "# v2.8 (2026-10-04): 디자인 정본(D-20)",
    ])
      expect(staleChecks(withLine(l), LEDGER)).toEqual([]);
  });
});

describe("languageChecks — D-86 새 낱말", () => {
  const GOOD = "## 17. 조기 마감 · 숨김 (원장 D-86)\n| 조기 마감 | `tournamentDeadline` |\n| 숨김 | `status: 'hidden'` |\n## 변경 이력";
  it("§17 에 조기 마감 · 숨김 · D-86 · tournamentDeadline · hidden 이 있으면 통과", () => {
    expect(languageChecks(GOOD)).toEqual([]);
  });
  it("없으면 실패", () => {
    expect(languageChecks("## 16. 초안\n## 변경 이력").length).toBeGreaterThan(0);
    expect(languageChecks(GOOD.replace("숨김 |", "감춤 |").replace("숨김 (", "("))).toEqual(["⑦ LANGUAGE.md §17 에 '숨김' 없음"]);
  });
});

describe("takedownDocChecks — IMAGE-1 PR 3 (원장 D-91~D-93 · D-83 바뀜 ↔ CLAUDE.md)", () => {
  const LEDGER_OK = [
    "## D-83 · 창구",
    "- **바뀜 ①** — 무대 출처 글자 옆 \"ⓘ 내리기 요청\" 글자는 만들지 않는다",
    "- **바뀜 ②** — report@ 는 2027-02-26 점검 후",
    "## D-91 · 그림 검색어",
    "## D-92 · 그림 확인 창",
    "## D-93 · 내리기는 대회 종류를 따른다",
  ].join("\n");
  const CLAUDE_OK = "14. **이미지 엔트리(D-77)**: 내리기 스위치(D-93 · 영상 대회는 영상·썸네일)\n| **v2.13** | 2026-11-16 |";
  it("다 있으면 통과", () => {
    expect(takedownDocChecks(CLAUDE_OK, LEDGER_OK)).toEqual([]);
  });
  it("원장에 D-93 이 없으면 · D-83 바뀜이 없으면 · CLAUDE.md #14 에 영상 대회가 없으면 실패", () => {
    expect(takedownDocChecks(CLAUDE_OK, LEDGER_OK.replace("## D-93", "## D-9x"))).toEqual(["⑧ 원장에 D-93 절이 없음"]);
    expect(takedownDocChecks(CLAUDE_OK, LEDGER_OK.replace("2027-02-26", "나중에"))[0]).toMatch(/^⑧ 원장 D-83/);
    expect(takedownDocChecks(CLAUDE_OK.replace("영상 대회", "그림"), LEDGER_OK)[0]).toMatch(/^⑧ CLAUDE.md 대진 흐름 #14/);
    expect(takedownDocChecks(CLAUDE_OK.replace("v2.13", "v2.12"), LEDGER_OK)[0]).toMatch(/v2\.13/);
  });
});

describe("termsTakedownChecks — 이용약관 5.4 가 ko · en · es 세 파일에 · policy@ · 24", () => {
  const sec = (h: string) => `## 5\n${h}\n요청: policy@worldcrown48.com · 24시간\n### 5.5 다음`;
  it("셋 다 있으면 통과", () => {
    expect(termsTakedownChecks({ ko: sec("### 5.4 내리기"), en: sec("### 5.4 Takedown"), es: sec("### 5.4 Retirada") })).toEqual([]);
  });
  it("5.4 가 없거나 policy@ · 24 가 빠지면 실패", () => {
    expect(termsTakedownChecks({ ko: sec("### 5.4 내리기"), en: "## 5\n### 5.5 x", es: sec("### 5.4 R").replace("24", "48") })).toEqual([
      "⑨ content/en/terms.md 에 5.4절이 없음",
      "⑨ content/es/terms.md 5.4절에 '24' 없음",
    ]);
  });
});

describe("autoProceedChecks — 결정 자동 진행 규칙이 세 곳에 글자 그대로 (대표 2026-12-10)", () => {
  const block = [
    "- 결정 자동 진행 규칙(대표 결정 2026-12-10): 가",
    "- 다섯 = ① 돈",
    "- 하나라도 걸리면 모아서 묻는다.",
    '- 대표가 "아니"라고 하면 되돌린다.',
  ].join("\n");
  const wrap = (b: string) => `## 4. 질문과 결정\n- 앞 줄\n${b}\n\n## 5. 다음`;
  const three = (a: string, b: string, c: string) => ({ "CLAUDE.md": a, "session-rules": b, "PROJECT-INSTRUCTIONS": c });

  it("규칙 묶음 = 머리 줄부터 이어지는 '- ' 줄", () => {
    expect(autoProceedBlock(wrap(block))).toBe(block);
    expect(autoProceedBlock("## 4.\n- 앞 줄\n")).toBe("");
  });
  it("세 곳이 같으면 통과", () => {
    expect(autoProceedChecks(three(wrap(block), wrap(block), `# 머리\n\n## 결정 자동 진행 규칙\n\n${block}\n\n---`), [])).toEqual([]);
  });
  it("한 곳에 없으면 그 파일을 짚는다", () => {
    expect(autoProceedChecks(three(wrap(block), "## 4.\n- 앞 줄", wrap(block)), [])).toEqual([
      "⑨ session-rules 에 결정 자동 진행 규칙이 없음",
    ]);
  });
  it("한 글자라도 다르면 그 파일을 짚는다", () => {
    const fails = autoProceedChecks(three(wrap(block), wrap(block), wrap(block.replace("되돌린다", "되돌린다 "))), []);
    expect(fails).toEqual(["⑨ PROJECT-INSTRUCTIONS 의 결정 자동 진행 규칙이 CLAUDE.md 와 글자가 다름"]);
  });
  it("다섯 가지 이름과 보고 한 줄 꼴이 빠지면 실패", () => {
    const fails = autoProceedChecks(three(wrap(block), wrap(block), wrap(block)), ["① 돈", "② 대상"]);
    expect(fails).toEqual(["⑨ 결정 자동 진행 규칙에 '② 대상' 없음"]);
  });
});

// LEDGER-SLIP-1(원장 D-180) — 결정은 쪽지 파일로. ⓐ 이름 · 네 줄 ⓑ 번호 겹침 ⓒ 원장 직접 고침.
const slip = (n: number, extra: Partial<Record<"무엇" | "정의" | "왜" | "아니라고 한 것", string>> = {}) =>
  [
    `## D-${n} · 시험 결정`,
    "",
    "**확정: 2026-12-29 대표**",
    "",
    ...(["무엇", "정의", "왜", "아니라고 한 것"] as const).map((k) => `- **${k}** — ${extra[k] ?? k + " 내용"}`),
  ].join("\n");

describe("slipName — 쪽지 이름 D-번호_짧은-제목_날짜.md", () => {
  it("바른 이름은 번호 · 제목 · 날짜로 나뉜다", () => {
    expect(slipName("D-180_결정은-쪽지-파일로_2026-12-29.md")).toEqual({ num: 180, title: "결정은-쪽지-파일로", date: "2026-12-29" });
  });
  it.each(["D180_제목_2026-12-29.md", "D-180_2026-12-29.md", "D-180_제목_2026-1-29.md", "D-180_제목_2026-12-29.txt", "결정_2026-12-29.md", "D-180_제목_2026-13-40.md"])(
    "틀린 이름 %s 은 null",
    (n) => expect(slipName(n)).toBeNull(),
  );
});

describe("slipChecks — ⓐ 쪽지 이름 · 네 줄 형식", () => {
  it("바른 쪽지는 통과", () => {
    expect(slipChecks([{ name: "D-180_쪽지_2026-12-29.md", text: slip(180) }])).toEqual([]);
  });
  it("이름이 틀리면 실패", () => {
    expect(slipChecks([{ name: "새결정.md", text: slip(180) }]).join()).toContain("이름");
  });
  it("네 줄 가운데 하나라도 없거나 비면 실패", () => {
    const noWhy = slip(180).split("\n").filter((l) => !l.startsWith("- **왜**")).join("\n");
    expect(slipChecks([{ name: "D-180_쪽지_2026-12-29.md", text: noWhy }]).join()).toContain("'왜'");
    expect(slipChecks([{ name: "D-180_쪽지_2026-12-29.md", text: slip(180, { 정의: "" }) }]).join()).toContain("'정의'");
  });
  it("제목 줄 번호가 파일 이름 번호와 다르면 실패", () => {
    expect(slipChecks([{ name: "D-181_쪽지_2026-12-29.md", text: slip(180) }]).join()).toContain("D-181");
  });
});

describe("ledgerNumbers · numberChecks — ⓑ 원장과 쪽지 번호 겹침", () => {
  const ledger = "# D-00 · 기록 방식\n## D-174 · 가\n## D-175 · 나\n### D-176 아님(머리 단계 다름)";
  it("원장의 '## D-번호' 머리만 센다", () => {
    expect(ledgerNumbers(ledger)).toEqual([174, 175]);
  });
  it("새 번호 쪽지는 통과", () => {
    expect(numberChecks(ledger, [{ name: "D-176_가_2026-12-29.md", text: slip(176) }, { name: "D-180_나_2026-12-29.md", text: slip(180) }])).toEqual([]);
  });
  it("원장에 이미 있는 번호면 실패", () => {
    expect(numberChecks(ledger, [{ name: "D-175_겹침_2026-12-29.md", text: slip(175) }]).join()).toContain("D-175");
  });
  it("쪽지끼리 같은 번호면 실패", () => {
    const two = [{ name: "D-180_가_2026-12-29.md", text: slip(180) }, { name: "D-180_나_2026-12-29.md", text: slip(180) }];
    expect(numberChecks(ledger, two).join()).toContain("D-180");
  });
});

describe("ledgerEditChecks — ⓒ 옮겨 적기 PR 이 아니면 원장을 고치지 않는다", () => {
  const LEDGER_PATH = "outputs/DECISIONS_결정원장_v1.0_2026-09-11.md";
  it("원장을 안 고친 PR 은 통과", () => {
    expect(ledgerEditChecks(["CLAUDE.md", "outputs/decisions/D-180_쪽지_2026-12-29.md"], "NEWS-15 · 무엇")).toEqual([]);
  });
  it("원장을 고친 보통 PR 은 실패", () => {
    expect(ledgerEditChecks(["CLAUDE.md", LEDGER_PATH], "NEWS-15 · 무엇 (원장 D-181)").join()).toContain("원장 옮겨 적기");
  });
  it("제목에 '원장 옮겨 적기'가 있으면 통과", () => {
    expect(ledgerEditChecks([LEDGER_PATH], "원장 옮겨 적기 · D-176~D-181")).toEqual([]);
  });
});

describe("isClaudeMdVersionLine — CLAUDE.md 의 버전 줄 · 개정 이력 줄 가리기", () => {
  it.each([
    "# v2.52 (2026-12-30): 원장 D-186 전파",
    "# WorldCrown48 — CLAUDE.md v2.13 (핵심 압축판)",
    "*© 2026 WorldCrown48 | CLAUDE.md v2.51 (2026-12-29) | CONFIDENTIAL*",
    "| **v2.51** | **2026-12-29** | **★ D-180 반영** |",
    "| v2.2 | 2026-07-11 | 대개편 반영 |",
  ])("버전 · 이력 줄: %s", (l) => expect(isClaudeMdVersionLine(l)).toBe(true));
  it.each([
    "- 기능 PR 은 결정 원장을 고치지 않는다.",
    "| 6 | 이미지 소싱 | 원칙 |",
    "| 버전 | 날짜 | 주요 변경 |",
    "> v2.51 에서 바뀐 규칙",
  ])("본문 줄: %s", (l) => expect(isClaudeMdVersionLine(l)).toBe(false));
});

describe("changedLines — diff 의 더한 줄 · 뺀 줄", () => {
  it("+ · - 줄만, 파일 머리는 빼고", () => {
    const diff = ["--- a/CLAUDE.md", "+++ b/CLAUDE.md", "@@ -1 +1 @@", "-옛 줄", "+새 줄", " 그대로"].join("\n");
    expect(changedLines(diff)).toEqual(["옛 줄", "새 줄"]);
  });
});

describe("claudeMdEditChecks — ⓓ 개정 이력 · 버전 줄 ⓔ 본문 (원장 D-186)", () => {
  const ROW = "| **v2.52** | **2026-12-30** | **★ D-186 전파** |";
  const BODY = "- 새 규칙 한 줄";
  it("CLAUDE.md 를 안 고친 PR 은 통과", () => {
    expect(claudeMdEditChecks([], "NEWS-15", "결정 번호: D-187")).toEqual([]);
  });
  it("개정 이력 한 줄 덧붙인 기능 PR 은 실패(ⓓ)", () => {
    const r = claudeMdEditChecks([ROW], "WEEKLY-1 · 주간 차트", "쓴 번호: D-178");
    expect(r.join()).toContain("ⓓ");
  });
  it("본문 예외 표시가 있어도 개정 이력 · 버전 줄은 실패(ⓓ)", () => {
    const r = claudeMdEditChecks([ROW, BODY], "X", "결정 번호: D-186 · CLAUDE.md 본문 고침 — 이유");
    expect(r.join()).toContain("ⓓ");
    expect(r.join()).not.toContain("ⓔ");
  });
  it("본문만 고치고 본문 첫 줄에 표시가 없으면 실패(ⓔ)", () => {
    const r = claudeMdEditChecks([BODY], "X", "결정 번호: D-186\nCLAUDE.md 본문 고침");
    expect(r.join()).toContain("ⓔ");
  });
  it("본문만 고치고 본문 첫 줄에 'CLAUDE.md 본문 고침'이 있으면 통과", () => {
    expect(claudeMdEditChecks([BODY, ""], "X", "결정 번호: D-186 · CLAUDE.md 본문 고침 — 이유\n...")).toEqual([]);
  });
  it("빈 줄만 바뀐 것은 본 고침으로 치지 않는다", () => {
    expect(claudeMdEditChecks(["", "  "], "X", "")).toEqual([]);
  });
  it("제목에 '원장 옮겨 적기'가 있으면 이력 · 본문 모두 통과", () => {
    expect(claudeMdEditChecks([ROW, BODY], "원장 옮겨 적기 · D-176~D-186", "")).toEqual([]);
  });
});
