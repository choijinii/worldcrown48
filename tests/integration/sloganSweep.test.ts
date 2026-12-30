/**
 * SLOGAN-1 (쪽지 D-185) 통합 — ① MESSAGES 3언어가 다 채워졌는지 ② 팬이 보는 글에 옛 구호 4개가
 * 남아 있지 않은지. 남으면 실패한다.
 *
 * "팬이 보는 글" = 화면 · 메타 · 자동 답 메일 · 공유 카드 글을 만드는 소스: app/ · components/ · lib/ ·
 * functions/src/ · public/ (시험 파일 · 시험 폴더는 뺀다). docs/ · marketing/ · _archive/ · outputs/ 의
 * 옛 기록은 대상이 아니다(지시서 — 그대로 둔다).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { MESSAGES, MARKETING_PENDING } from "@/lib/i18n/messages";

const ROOT = join(__dirname, "..", "..");
const SCAN_DIRS = ["app", "components", "lib", "functions/src", "public"];
const TEXT_EXT = /\.(tsx?|jsx?|mjs|cjs|css|html|json|md|txt|xml|svg)$/;
const SKIP = /(^|\/)(__tests__|node_modules|\.next|lib\/functions-dist)(\/|$)|\.test\.tsx?$/;

/** 지시서가 고른 옛 구호 4개 — 대소문자는 보지 않는다("WHO RULES THE WORLD?" 대문자도 걸린다). */
const OLD_SLOGANS = ["Crown what you love", "Who Rules the World", "48 entries, one crown", "엔트리 48개, 왕관은 하나"];

function walk(dir: string, out: string[]): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    const p = join(dir, name);
    const rel = relative(ROOT, p);
    if (SKIP.test(rel)) continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (TEXT_EXT.test(name)) out.push(p);
  }
}

describe("팬이 보는 글에 옛 구호가 없다", () => {
  const files: string[] = [];
  for (const d of SCAN_DIRS) walk(join(ROOT, d), files);

  it("훑는 파일이 실제로 있다(길이 틀리면 0개로 통과하는 것을 막음)", () => {
    expect(files.length).toBeGreaterThan(200);
    expect(files.some((f) => f.endsWith(join("app", "page.tsx")))).toBe(true);
  });

  it.each(OLD_SLOGANS)("%s — 0곳", (phrase) => {
    const needle = phrase.toLowerCase();
    const hits = files
      .filter((f) => readFileSync(f, "utf8").toLowerCase().includes(needle))
      .map((f) => relative(ROOT, f));
    expect(hits).toEqual([]);
  });

  it.each(OLD_SLOGANS)("MESSAGES 값에도 없다 — %s", (phrase) => {
    const needle = phrase.toLowerCase();
    const hits = Object.entries(MESSAGES)
      .filter(([, v]) => Object.values(v as Record<string, string>).some((s) => s.toLowerCase().includes(needle)))
      .map(([k]) => k);
    expect(hits).toEqual([]);
  });
});

/**
 * 스페인어 칸이 비어 영어로 대신 나가는 옛 키(이번 작업 전부터 · 글자가 영어 상표 말이라 세 언어가 같다).
 * 이 목록 밖에서 빈칸이 새로 생기면 실패한다.
 */
const ES_FALLS_BACK_TO_EN = [
  "launch.featured.pill",
  "launch.featured.contestants",
  "launch.featured.cta",
  "pitch.card.featured",
  "pitch.card.contestants",
];

describe("MESSAGES 3언어가 다 채워졌다", () => {
  const rows = Object.entries(MESSAGES) as [string, Partial<Record<"ko" | "en" | "es", string>>][];

  it("한국어 · 영어는 모든 키에 있다 · 대기 자리 없음", () => {
    for (const [key, v] of rows) {
      expect(v.ko?.trim(), `${key}.ko`).toBeTruthy();
      expect(v.en?.trim(), `${key}.en`).toBeTruthy();
      for (const s of Object.values(v)) expect(s, key).not.toBe(MARKETING_PENDING);
    }
  });

  it("스페인어가 빈 키는 알려진 옛 키뿐이다", () => {
    const noEs = rows.filter(([, v]) => !v.es?.trim()).map(([k]) => k);
    expect(noEs.sort()).toEqual([...ES_FALLS_BACK_TO_EN].sort());
  });

  it("구호 키는 세 언어 모두 채워져 있다", () => {
    const v = MESSAGES["landing.intro.tagline"] as Record<string, string>;
    for (const lang of ["ko", "en", "es"]) expect(v[lang]?.trim(), lang).toBeTruthy();
  });
});
