/**
 * BETA-GATE-3 (대표 2026-12-10) — [설문 참여하기] 동작 고르기 · 큰 안내 창 문구 3언어(승인본 글자 그대로) ·
 * 큰 창이 저절로 뜨지 않는다 · 구글 로그인 창에 메일 미리 고르기.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { maskEmail, surveyAction } from "@/lib/beta/surveyGate";
import { BETA2_CLOSE_AT_DEFAULT_MS } from "@/lib/landing/phase";
import { googleCustomParams } from "@/lib/authStore";
import { MARKETING_PENDING, MESSAGES, resolveMessage } from "@/lib/i18n/messages";

const ROOT = path.join(__dirname, "..", "..", "..");
const read = (f: string) => readFileSync(path.join(ROOT, f), "utf8");

function sources(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" || e.name === "__generated__" ? [] : sources(rel);
    return /\.(ts|tsx)$/.test(e.name) ? [rel] : [];
  });
}

describe("surveyAction — 누른 사람에 따라 갈린다 (지시서 §3-1 표)", () => {
  it("로그인 + 베타 신청 있음 → 설문을 바로 연다(창 없음)", () => {
    expect(surveyAction({ signedIn: true, applied: true })).toBe("open");
  });
  it("로그인 + 베타 신청 없음 → 큰 안내 창 ②", () => {
    expect(surveyAction({ signedIn: true, applied: false })).toBe("ask-join");
  });
  it("로그인 안 함 → 큰 안내 창 ① — 메일 칸에 적어 신청만 한 사람도 로그인 전이면 ①", () => {
    expect(surveyAction({ signedIn: false, applied: false })).toBe("ask-sign-in");
    expect(surveyAction({ signedIn: false, applied: true })).toBe("ask-sign-in");
  });

  describe("완주 화면 — 2차 베타 모집 마감(BETA2_CLOSE_AT) 전후", () => {
    const CLOSE = BETA2_CLOSE_AT_DEFAULT_MS;
    const cases = [
      { signedIn: true, applied: true, before: "open" },
      { signedIn: true, applied: false, before: "ask-join" },
      { signedIn: false, applied: false, before: "ask-sign-in" },
    ] as const;
    it.each(cases)("로그인 $signedIn · 신청 $applied — 마감 전 $before · 마감 뒤 hidden", ({ signedIn, applied, before }) => {
      const at = (nowMs: number) => surveyAction({ signedIn, applied, place: "run", closeAtMs: CLOSE, nowMs });
      expect(at(CLOSE - 1)).toBe(before);
      expect(at(CLOSE)).toBe(before);
      expect(at(CLOSE + 1)).toBe("hidden");
    });
    it("다른 자리는 마감 시각으로 숨기지 않는다 — 그 화면(랜딩 박스)이 스스로 닫는다", () => {
      expect(surveyAction({ signedIn: true, applied: true, closeAtMs: CLOSE, nowMs: CLOSE + 1 })).toBe("open");
    });
  });
});

describe("maskEmail — 창 ②의 계정 안내", () => {
  it("앞 두 글자만 남긴다", () => {
    expect(maskEmail("abcdef@gmail.com")).toBe("ab***@gmail.com");
  });
  it("짧은 주소는 한 글자만 · 모양이 틀리면 전부 가린다", () => {
    expect(maskEmail("ab@gmail.com")).toBe("a***@gmail.com");
    expect(maskEmail("a@gmail.com")).toBe("a***@gmail.com");
    expect(maskEmail("")).toBe("***");
    expect(maskEmail("no-at-sign")).toBe("***");
  });
});

describe("큰 안내 창 문구 — 대표 승인본(설계 그림 §3 표 + 같은 날 고친 '로그인 이유' 끝 두 문장) 글자 그대로 · 3언어", () => {
  const APPROVED = {
    "betaGate.title": {
      ko: "2차 베타 테스터가 되어 주세요",
      en: "Become a 2nd beta tester",
      es: "Hazte beta tester de la 2.ª fase",
    },
    "betaGate.intro": {
      ko: "월크48을 가장 먼저 써 보고, 솔직한 의견을 들려주시는 팬이에요. 12월 20일까지 모집합니다.",
      en: "Beta testers are the first fans to try WorldCrown48 and tell us honestly what they think. Open until December 20.",
      es: "Los beta testers son los primeros fans en probar WorldCrown48 y contarnos con sinceridad qué opinan. Abierto hasta el 20 de diciembre.",
    },
    "betaGate.whyLabel": {
      ko: "왜 로그인이 필요한가요",
      en: "Why do I need to sign in?",
      es: "¿Por qué tengo que iniciar sesión?",
    },
    "betaGate.why": {
      ko: "설문 답과 내가 한 판이 같은 사람의 기록으로 이어져야 배지를 드릴 수 있어요. 그래서 구글 계정으로 로그인을 부탁드려요. 로그인 전에 하신 판도 내 기록으로 옮겨져요. 이 계정으로 이미 한 대회는 기존 기록이 남아요.",
      en: "Your survey answers and the brackets you play need to belong to the same person so we can give you the badge. That's why we ask you to sign in with Google. Brackets you played before signing in move to your account. For a tournament you've already played on this account, your existing record stays.",
      es: "Tus respuestas y las partidas que juegues deben ser de la misma persona para poder darte la insignia. Por eso te pedimos iniciar sesión con Google. Las partidas que jugaste antes de iniciar sesión pasan a tu cuenta. Si ya jugaste ese torneo con esta cuenta, se mantiene tu registro anterior.",
    },
    "betaGate.stepsLabel": { ko: "순서", en: "How it works", es: "Cómo funciona" },
    "betaGate.step1": { ko: "구글로 로그인", en: "Sign in with Google", es: "Inicia sesión con Google" },
    "betaGate.step2": {
      ko: "베타 신청은 자동으로",
      en: "You're signed up for the beta automatically",
      es: "Te apuntamos a la beta automáticamente",
    },
    "betaGate.step3": { ko: "설문 열기", en: "Open the survey", es: "Abre la encuesta" },
    "betaGate.signInCta": {
      ko: "구글로 로그인하고 설문 시작하기",
      en: "Sign in with Google and start the survey",
      es: "Inicia sesión con Google y empieza la encuesta",
    },
    "betaGate.accountLabel": { ko: "신청할 계정", en: "Account to sign up with", es: "Cuenta con la que te apuntas" },
    "betaGate.account": {
      ko: "지금 로그인한 계정({메일})으로 신청돼요.",
      en: "You'll be signed up with the account you're using ({email}).",
      es: "Te apuntaremos con la cuenta que estás usando ({email}).",
    },
    "betaGate.joinCta": {
      ko: "베타 테스터로 설문 시작하기",
      en: "Start the survey as a beta tester",
      es: "Empieza la encuesta como beta tester",
    },
    "betaGate.skip": { ko: "그냥 둘러볼게요", en: "Just browsing for now", es: "Solo estoy mirando" },
  } as const;

  it.each(Object.entries(APPROVED))("%s", (key, row) => {
    expect(MESSAGES[key as keyof typeof MESSAGES]).toEqual(row);
  });

  it("승인 표에 없는 betaGate.* 키는 없다 · 대기 자리가 없다", () => {
    const keys = Object.keys(MESSAGES).filter((k) => k.startsWith("betaGate."));
    expect(keys.sort()).toEqual(Object.keys(APPROVED).sort());
    for (const key of keys) {
      for (const text of Object.values(MESSAGES[key as keyof typeof MESSAGES])) expect(text).not.toBe(MARKETING_PENDING);
    }
  });

  it("계정 안내의 자리 표시는 세 언어 모두 가린 메일로 채워진다", () => {
    const vars = { 메일: "ab***@gmail.com", email: "ab***@gmail.com" };
    expect(resolveMessage("ko", "betaGate.account", vars)).toBe("지금 로그인한 계정(ab***@gmail.com)으로 신청돼요.");
    expect(resolveMessage("en", "betaGate.account", vars)).toBe(
      "You'll be signed up with the account you're using (ab***@gmail.com).",
    );
    expect(resolveMessage("es", "betaGate.account", vars)).toBe(
      "Te apuntaremos con la cuenta que estás usando (ab***@gmail.com).",
    );
  });

  it("테스터 특권 세 줄은 랜딩 2차 베타 박스의 키를 그대로 쓴다 — 새 키를 만들지 않는다", () => {
    const modal = read("components/beta/SurveyGateModal.tsx");
    for (const key of ["landing.beta.perksLabel", "landing.beta.perk1", "landing.beta.perk2", "landing.beta.perk3"]) {
      expect(modal).toContain(`t("${key}")`);
    }
  });
});

describe("큰 안내 창은 저절로 뜨지 않는다", () => {
  it("창을 여는 곳은 설문 링크의 누름과, 로그인을 다녀온 뒤 창 자신뿐이다", () => {
    const openers = ["app", "components", "lib"]
      .flatMap(sources)
      .filter((f) => /\bopenModal\(\)/.test(read(f)))
      .sort();
    expect(openers).toEqual(
      [path.join("components", "beta", "SurveyGateModal.tsx"), path.join("components", "beta", "SurveyLink.tsx")].sort(),
    );
    // 설문 링크는 누름 안에서만 연다.
    const link = read("components/beta/SurveyLink.tsx");
    expect(link.match(/openModal\(\)/g)).toHaveLength(1);
    expect(link).toMatch(/const onClick = [\s\S]*?openModal\(\);\s*\};/);
    // 창 자신은 "설문을 시작하려던 중" 표지가 있을 때만 연다.
    const modal = read("components/beta/SurveyGateModal.tsx");
    expect(modal.match(/openModal\(\)/g)).toHaveLength(1);
    expect(modal).toMatch(/PENDING_SURVEY_KEY\) !== "1"\) return;[\s\S]*?openModal\(\)/);
  });

  it("창은 최상위 틀에 한 번만 놓인다 — 로그인 뒤 페이지가 바뀌어도 남는다", () => {
    const users = ["app", "components"].flatMap(sources).filter((f) => read(f).includes("<SurveyGateModal"));
    expect(users).toEqual([path.join("app", "layout.tsx")]);
  });

  it("[참가하기] · 매치 입장 길은 이 창을 모른다", () => {
    for (const dir of ["components/arena", "components/landing/LandingPage.tsx", "app/arena"]) {
      const files = dir.endsWith(".tsx") ? [dir] : sources(dir);
      for (const f of files) expect(read(f), f).not.toMatch(/surveyGateStore|SurveyGateModal/);
    }
  });
});

describe("구글 로그인 창에 메일 미리 고르기 (지시서 §3-3)", () => {
  it("loginHint 를 login_hint 로 넘긴다 — 빈 값이면 넣지 않는다", () => {
    expect(googleCustomParams({ loginHint: "fan@example.com" })).toEqual({ login_hint: "fan@example.com" });
    expect(googleCustomParams({ loginHint: "  " })).toEqual({});
    expect(googleCustomParams({ selectAccount: true, loginHint: "fan@example.com" })).toEqual({
      prompt: "select_account",
      login_hint: "fan@example.com",
    });
  });

  it("베타 신청 직후 버튼 두 길(그 자리 로그인 · /beta) 모두 적은 메일을 넘긴다", () => {
    expect(read("components/landing/Beta2Form.tsx")).toContain('signInWithGoogle("other", { loginHint: email })');
    expect(read("components/beta/BetaGate.tsx")).toContain('signInWithGoogle("beta", { loginHint: appliedHint() ?? undefined })');
  });
});

// ── 신청은 했지만 로그인 전 — 설문 링크 두 곳을 숨긴다 (대표 2026-12-10 눈검사) ─────────────────────────
describe("hideSurveyUntilSignIn — 랜딩 2차 베타 박스", () => {
  it("신청을 마쳤고 로그인 전일 때만 숨긴다", async () => {
    const { hideSurveyUntilSignIn } = await import("@/lib/beta/surveyGate");
    expect(hideSurveyUntilSignIn({ applied: true, signedIn: false })).toBe(true);
    expect(hideSurveyUntilSignIn({ applied: true, signedIn: true })).toBe(false); // 로그인이 끝나면 다시 보인다
    expect(hideSurveyUntilSignIn({ applied: false, signedIn: false })).toBe(false); // 신청 전의 박스는 그대로
    expect(hideSurveyUntilSignIn({ applied: false, signedIn: true })).toBe(false);
  });

  it("박스의 단추와 신청 뒤 설문 줄이 같은 판정 하나를 쓴다 · 새 문구 키를 만들지 않았다", async () => {
    const { readFileSync } = await import("node:fs");
    const box = readFileSync("components/landing/SignupBoxes.tsx", "utf8");
    const form = readFileSync("components/landing/Beta2Form.tsx", "utf8");
    expect(box).toContain("hideSurveyUntilSignIn(");
    expect(form).toContain("hideSurveyUntilSignIn(");
    // 숨길 뿐 — 문구는 있던 키 그대로(안내 문장 · 버튼 · 설문 줄).
    for (const key of ["landing.beta.thanks", "landing.beta.again", "landing.beta.signIn", "beta2.survey.cta", "beta2.survey.note"]) {
      expect(form).toContain(key);
    }
  });

  it("참여 순서 3번 — 신청 뒤 로그인 전에는 링크가 아니라 글자 · 같은 판정 · 같은 문구 키", async () => {
    const { readFileSync } = await import("node:fs");
    const box = readFileSync("components/landing/SignupBoxes.tsx", "utf8");
    // 판정은 박스에서 한 번 — 단추와 3번 줄이 같은 값 하나를 받는다.
    expect(box.match(/hideSurveyUntilSignIn\(/g)?.length).toBe(1);
    expect(box.match(/step3AsText=\{hideSurvey\}/g)?.length).toBe(2); // 런칭 전 박스 · 런칭 뒤 박스
    expect(box.match(/<SurveyButton hidden=\{hideSurvey\} \/>/g)?.length).toBe(2);
    // 글자일 때의 자리 이름 — 링크(beta2-survey-step)와 따로 센다.
    expect(box).toContain('data-testid="beta2-survey-step-text"');
    expect(box).toContain('data-testid="beta2-survey-step"');
    // 새 문구 키 없음 — 3번 줄은 링크일 때도 글자일 때도 step3 하나.
    expect(box.match(/k\("step3"\)/g)?.length).toBe(3); // 링크 · 글자 · 사전 등록 박스
    expect(box).not.toMatch(/k\("step3[^"]/); // step3 뒤에 다른 이름을 붙인 새 키가 없다
  });
});
