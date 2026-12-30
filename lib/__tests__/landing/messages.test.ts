/**
 * LANDING-1 §5 — 랜딩 페이지 화면 문구 3언어. **대표 승인본(2026-12-06)을 글자 단위로 고정한다.**
 * 이 표가 흔들리면 승인받지 않은 글자가 화면에 나간 것이다. 고치려면 먼저 대표 승인.
 */
import { describe, expect, it } from "vitest";
import { MARKETING_PENDING, MESSAGES } from "@/lib/i18n/messages";

type Row = { ko: string; en: string; es: string };

const APPROVED: Record<string, Row> = {
  "landing.headline": {
    ko: "이건 고를 수 없다! 48 엔트리 중에 내 최애가 하나",
    en: "Impossible to choose! One of these 48 entries is my favorite",
    es: "¡Imposible elegir! Una de estas 48 entradas es mi favorita",
  },
  "landing.beta.title": { ko: "2차 베타 신청", en: "2nd Beta Sign-up", es: "Inscripción Beta 2" },
  "landing.prereg.title": { ko: "사전 등록", en: "Pre-register", es: "Prerregistro" },
  "landing.beta.lead": {
    ko: "이제 1번밖에 기회가 없는 2차 베타 테스터가 되어 주세요.",
    en: "This is your one and only chance to become a 2nd beta tester.",
    es: "Es tu única oportunidad de ser tester de la Beta 2.",
  },
  "landing.beta.perksLabel": { ko: "테스터 특권", en: "Tester perks", es: "Ventajas de tester" },
  "landing.stepsLabel": { ko: "참여 순서", en: "How it works", es: "Cómo participar" },
  "landing.prereg.perksLabel": { ko: "사전 등록하면", en: "When you pre-register", es: "Al prerregistrarte" },
  "landing.beta.perk1": {
    ko: "전 세계 200개 한정 네이비 크라운 배지",
    en: "The Navy Crown badge — only 200 worldwide",
    es: "La insignia Corona Marino — solo 200 en el mundo",
  },
  "landing.beta.perk2": {
    ko: "팬이 만드는 대회가 열리면 가장 먼저 내 대회 만들기",
    en: "Be first to create your own tournament when fan-made tournaments open",
    es: "Sé de los primeros en crear tu propio torneo cuando se abran los torneos de fans",
  },
  "landing.beta.perk3": {
    ko: "앞으로 선보일 두 가지 기능의 특권",
    en: "Special access to two upcoming features",
    es: "Acceso especial a dos funciones que vienen",
  },
  "landing.beta.step1": { ko: "이메일로 신청하기", en: "Sign up with your email", es: "Inscríbete con tu correo" },
  "landing.beta.step2": {
    ko: "한 판 끝내기 (엔트리 48개에서 결승까지)",
    en: "Finish one run (48 entries to the final)",
    es: "Termina una partida (de 48 entradas a la final)",
  },
  "landing.beta.step3": { ko: "짧은 설문에 답하기", en: "Answer a short survey", es: "Responde una breve encuesta" },
  "landing.prereg.lead": {
    ko: "12월 10일, 월크48이 문을 엽니다. 왕관을 씌울 준비만 하고 오세요.",
    en: "WorldCrown48 opens on December 10. Just come ready to crown.",
    es: "WorldCrown48 abre el 10 de diciembre. Solo ven listo para coronar.",
  },
  "landing.prereg.perk1": {
    ko: "문이 열리는 순간 가장 먼저 알림",
    en: "Be the first to know the moment we open",
    es: "Entérate antes que nadie cuando abramos",
  },
  "landing.prereg.perk2": {
    ko: "새로 열리는 대회 소식을 먼저",
    en: "Get news of new tournaments first",
    es: "Recibe primero las noticias de nuevos torneos",
  },
  "landing.prereg.perk3": {
    ko: "새 기능 소식을 누구보다 먼저",
    en: "Hear about new features before anyone else",
    es: "Conoce las nuevas funciones antes que nadie",
  },
  "landing.prereg.step1": { ko: "이메일 남기기", en: "Leave your email", es: "Deja tu correo" },
  "landing.prereg.step2": {
    ko: "12월 10일 알림 메일 받기",
    en: "Get our email on December 10",
    es: "Recibe nuestro correo el 10 de diciembre",
  },
  "landing.prereg.step3": {
    ko: "마음에 드는 매치로 바로 참가하기",
    en: "Jump straight into the match you like",
    es: "Entra directo al duelo que te guste",
  },
  "landing.deadlineLabel": { ko: "마감", en: "Closes", es: "Cierra" },
  "landing.beta.deadline": { ko: "12월 30일(수)까지", en: "Dec 30 (Wed)", es: "30 dic (mié)" },
  "landing.prereg.deadline": { ko: "12월 9일(수)까지", en: "Dec 9 (Wed)", es: "9 dic (mié)" },
  "landing.emailLabel": { ko: "이메일 주소", en: "Email address", es: "Correo electrónico" },
  "landing.beta.submit": { ko: "2차 베타 신청", en: "2nd Beta Sign-up", es: "Inscripción Beta 2" },
  "landing.prereg.submit": { ko: "사전 등록", en: "Pre-register", es: "Prerregistro" },
  "landing.pick": { ko: "참가하기", en: "Pick Now", es: "Elige ahora" },
  "landing.beta.consent": {
    ko: "이 메일을 이번 베타(입장·연락)에만 쓰는 데 동의합니다.",
    en: "I agree that WorldCrown48 uses my email only for this beta (entry and contact).",
    es: "Acepto que WorldCrown48 use mi correo solo para esta beta (acceso y contacto).",
  },
  // BETA-GATE-2 §4 (대표 승인 2026-12-07) — 2차 베타 칸 안내 글 · 칸 아래 한 줄 · 신청 성공 뒤 안내 · 버튼.
  "landing.beta.emailPlaceholder": {
    ko: "구글 이메일 주소 부탁드립니다",
    en: "Your Google email address, please",
    es: "Tu correo de Google, por favor",
  },
  "landing.beta.emailHint": {
    ko: "로그인할 때 쓰는 계정이에요",
    en: "It's the account you'll sign in with",
    es: "Es la cuenta con la que iniciarás sesión",
  },
  "landing.beta.thanks": {
    ko: "신청해 주셔서 고맙습니다. 베타 테스터의 기록을 남기려면 로그인이 필요해요. 구글 로그인 부탁드립니다.",
    en: "Thank you for applying. To keep your beta tester record, please sign in with Google.",
    es: "Gracias por apuntarte. Para guardar tu registro de beta tester, inicia sesión con Google, por favor.",
  },
  // 같은 메일로 다시 신청한 분 — 로그인 버튼 · 설문 줄은 처음 신청한 분과 같다(대표 승인 2026-12-07).
  "landing.beta.again": {
    ko: "이미 신청하셨어요. 베타 테스터의 기록을 남기려면 로그인이 필요해요. 구글 로그인 부탁드립니다.",
    en: "You've already applied. To keep your beta tester record, please sign in with Google.",
    es: "Ya te apuntaste. Para guardar tu registro de beta tester, inicia sesión con Google, por favor.",
  },
  "landing.beta.signIn": { ko: "구글로 로그인하기", en: "Sign in with Google", es: "Iniciar sesión con Google" },
  // SLOGAN-1 (쪽지 D-185 · 대표 확정 2026-12-29) — 사이트 구호. 정본 = lib/landing/slogan.ts 의 SLOGAN.
  "landing.intro.tagline": {
    ko: "최애를 고르는 아레나! 월드크라운48!",
    en: "Pick your fave! WorldCrown48!",
    es: "¡Elige tu favorito! ¡WorldCrown48!",
  },
  "landing.intro.body1": {
    ko: "누가 더 나은지 겨루는 곳이 아니라, 내가 가장 사랑하는 것을 축하하는 곳.",
    en: "Not a contest of who's better, but a celebration of what you love most.",
    es: "No es una competencia de quién es mejor, sino una celebración de lo que más amas.",
  },
  "landing.intro.body2": {
    ko: "48개의 엔트리에서 단 하나를 골라 왕관을 씌우고, 나만의 크라운 카드로 남기세요.",
    en: "Pick one from 48 entries, crown it, and keep it as your own Crown Card.",
    es: "Elige una entre 48 entradas, corónala y guárdala en tu propia Crown Card.",
  },
  "landing.intro.body3": {
    ko: "전 세계 팬들의 선택이 모이는 곳, 월크48입니다.",
    en: "WorldCrown48 — where fans' choices from around the world come together.",
    es: "WorldCrown48: donde se reúnen las elecciones de fans de todo el mundo.",
  },
  "landing.cinema.head": {
    ko: "지금 상영 중인 매치, 스크린을 누르면 바로 들어갑니다",
    en: "Now showing — tap a screen to jump right in",
    es: "En cartelera: toca una pantalla para entrar",
  },
};

const landingKeys = Object.keys(MESSAGES).filter((k) => k.startsWith("landing."));

describe("landing.* 문구 — 대표 승인본 그대로", () => {
  it.each(Object.entries(APPROVED))("%s", (key, row) => {
    expect(MESSAGES[key as keyof typeof MESSAGES]).toEqual(row);
  });

  it("승인 표에 없는 landing.* 키는 없다 — 문구를 지어내지 않는다", () => {
    expect(landingKeys.sort()).toEqual(Object.keys(APPROVED).sort());
  });

  it("세 언어 모두 채워져 있고 대기 자리(MARKETING_PENDING)가 없다", () => {
    for (const key of landingKeys) {
      const entry = MESSAGES[key as keyof typeof MESSAGES] as Partial<Row>;
      for (const lang of ["ko", "en", "es"] as const) {
        expect(entry[lang]?.trim().length ?? 0, `${key}.${lang}`).toBeGreaterThan(0);
        expect(entry[lang], `${key}.${lang}`).not.toBe(MARKETING_PENDING);
      }
    }
  });
});
