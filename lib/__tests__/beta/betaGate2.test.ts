/**
 * BETA-GATE-2 §3-4 · §4 — 설문 주소(한 곳) · 완주 화면 설문 단추를 보일지 · 설문 문구 3언어(대표 승인 2026-12-07 글자 그대로).
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BETA2_SURVEY_URL, showRunSurvey } from "@/lib/beta/survey";
import { BETA2_CLOSE_AT_DEFAULT_MS } from "@/lib/landing/phase";
import { MARKETING_PENDING, MESSAGES } from "@/lib/i18n/messages";

const ROOT = path.join(__dirname, "..", "..", "..");

function sources(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" || e.name === "__generated__" ? [] : sources(rel);
    return /\.(ts|tsx)$/.test(e.name) ? [rel] : [];
  });
}

describe("2차 베타 설문 주소", () => {
  it("지시서의 주소 그대로", () => {
    expect(BETA2_SURVEY_URL).toBe(
      "https://docs.google.com/forms/d/e/1FAIpQLScvzvNQ5VIhqPOca6kWbJ5V4hzyvduyHNXxHFMgVG2ntv_giA/viewform",
    );
  });

  it("설문 주소는 lib/beta/survey.ts 한 곳에서만 나온다 — 화면 코드에 다른 구글 설문 주소가 없다", () => {
    const withForms = ["app", "components", "lib"]
      .flatMap(sources)
      .filter((f) => readFileSync(path.join(ROOT, f), "utf8").includes("docs.google.com/forms"));
    expect(withForms).toEqual([path.join("lib", "beta", "survey.ts")]);
  });

  it("네 곳(랜딩 박스 · 신청 성공 뒤 · 완주 화면 · /beta)이 모두 그 상수를 가져다 쓴다", () => {
    const users = [
      "components/landing/SignupBoxes.tsx",
      "components/landing/Beta2Form.tsx",
      "components/beta/RunSurveyLink.tsx",
      "app/beta/page.tsx",
    ];
    for (const f of users) {
      const src = readFileSync(path.join(ROOT, f), "utf8");
      expect(src, f).toMatch(/SurveyLink|BETA2_SURVEY_URL/);
    }
    // 새 창으로 여는 곳은 한 부품 — 주소 · target · rel 이 거기서만 정해진다.
    const link = readFileSync(path.join(ROOT, "components/beta/SurveyLink.tsx"), "utf8");
    expect(link).toContain("href={BETA2_SURVEY_URL}");
    expect(link).toContain('target="_blank"');
    expect(link).toContain('rel="noopener noreferrer"');
  });
});

describe("showRunSurvey — 완주 화면의 [설문 참여하기]는 2차 베타 모집이 끝나기 전까지만", () => {
  const CLOSE = BETA2_CLOSE_AT_DEFAULT_MS; // 2026-12-30 23:59:59 KST

  it("마감 전 · 마감 순간까지는 보인다", () => {
    expect(showRunSurvey(CLOSE, Date.parse("2026-12-07T12:00:00+09:00"))).toBe(true);
    // 옛 마감(12/20) 다음 날에도 보인다 — 마감이 12/30 으로 늘었다(원장 D-169).
    expect(showRunSurvey(CLOSE, Date.parse("2026-12-21T00:00:00+09:00"))).toBe(true);
    expect(showRunSurvey(CLOSE, CLOSE)).toBe(true);
  });

  it("마감이 지나면 사라진다", () => {
    expect(showRunSurvey(CLOSE, CLOSE + 1)).toBe(false);
    expect(showRunSurvey(CLOSE, Date.parse("2026-12-31T00:00:00+09:00"))).toBe(false);
  });
});

describe("설문 문구 — 대표 승인본 그대로 · 3언어", () => {
  const APPROVED = {
    "beta2.survey.cta": { ko: "설문 참여하기", en: "Take the survey", es: "Responder la encuesta" },
    "beta2.survey.note": {
      ko: "여러 판 하시고 답해 주셔도 되고, 지금 답하셔도 돼요",
      en: "Answer now, or after you play a few brackets",
      es: "Responde ahora o después de jugar varias veces",
    },
  } as const;

  it.each(Object.entries(APPROVED))("%s", (key, row) => {
    expect(MESSAGES[key as keyof typeof MESSAGES]).toEqual(row);
  });

  it("승인 표에 없는 beta2.* 키는 없다 · 대기 자리가 없다", () => {
    const keys = Object.keys(MESSAGES).filter((k) => k.startsWith("beta2."));
    expect(keys.sort()).toEqual(Object.keys(APPROVED).sort());
    for (const key of keys) {
      for (const text of Object.values(MESSAGES[key as keyof typeof MESSAGES])) expect(text).not.toBe(MARKETING_PENDING);
    }
  });
});
