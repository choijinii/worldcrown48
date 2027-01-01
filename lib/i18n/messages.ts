/**
 * messages — single source of truth for static UI copy (A1-i18n).
 *
 * Key rule: `domain.component.key` (I18N_POLICY §3). Every entry has ko + en;
 * `es` is optional and falls back to en (handoff P2/P6 — es content lands
 * incrementally). Proper nouns (WorldCrown48, Tournament, Contestant, Crown,
 * AI-Report, …) stay verbatim in EVERY language (LANGUAGE.md §10 / §5).
 *
 * Pure module — no React — so `resolveMessage` unit-tests in node-env vitest.
 * `useT` (useT.ts) is the thin React shell, verified by Playwright.
 */
import type { Lang } from "@/lib/cookieConsent";

interface Entry {
  ko: string;
  en: string;
  es?: string;
}

/**
 * 마케팅이 지을 문구의 **자리표시자**.
 *
 * 킥 §4 OUT: "마케팅이 지을 문구를 임시로 지어 넣기" 금지. 그렇다고 빈 문자열을 두면
 * 화면이 조용히 비어 무엇이 빠졌는지 아무도 모른다. 이 표식을 쓰면 프리뷰에서 눈에 띄고,
 * `messagesContent.test.ts` 가 남은 자리를 목록으로 뽑아 준다.
 *
 * ⚠️ **이 값이 하나라도 남아 있으면 머지하지 않는다** (킥 §5).
 */
export const MARKETING_PENDING = "\u27EA마케팅 문안 대기\u27EB";

export const MESSAGES = {
  // ── Launch Pad (Domain 0, /launch) ──────────────────────────────
  "launch.featured.pill": {
    ko: "FEATURED TOURNAMENT",
    en: "FEATURED TOURNAMENT",
  },
  "launch.featured.contestants": {
    ko: "Contestants",
    en: "Contestants",
  },
  "launch.featured.closes": { ko: "마감", en: "Closes", es: "Cierra" },
  "launch.featured.cta": { ko: "ENTER ARENA", en: "ENTER ARENA" },
  "launch.waitlist.head": {
    ko: "가장 먼저 입장하세요. 이메일을 남기면 개막을 가장 먼저 알려드립니다.",
    en: "Be first through the gate. Leave your email and we'll tell you the moment we open.",
    es: "Sé el primero en entrar. Deja tu correo y te avisamos en cuanto abramos.",
  },
  "launch.waitlist.placeholder": {
    ko: "이메일을 입력하세요",
    en: "Enter your email",
    es: "Introduce tu correo",
  },
  "launch.waitlist.emailLabel": {
    ko: "이메일 주소",
    en: "Email address",
    es: "Correo electrónico",
  },
  "launch.waitlist.submit": {
    ko: "웨이트리스트 참여",
    en: "Join the Waitlist",
    es: "Unirse a la lista",
  },
  "launch.waitlist.submitting": {
    ko: "제출 중…",
    en: "Submitting…",
    es: "Enviando…",
  },
  "launch.waitlist.success": {
    ko: "명단에 등록되었습니다!",
    en: "You're on the list!",
    es: "¡Ya estás en la lista!",
  },
  "launch.waitlist.errDuplicate": {
    ko: "이미 등록된 이메일입니다.",
    en: "This email is already on the list.",
    es: "Este correo ya está en la lista.",
  },
  "launch.waitlist.errInvalid": {
    ko: "올바른 이메일 주소를 입력하세요.",
    en: "Enter a valid email address.",
    es: "Introduce un correo válido.",
  },
  // PRE-REG-1 — 등록 함수가 같은 연결의 잦은 요청을 막을 때(resource-exhausted). 문구승인표 B1.
  "launch.waitlist.errRateLimited": {
    ko: "같은 연결에서 등록 요청이 너무 많았어요. 1분 뒤 다시 시도해 주세요.",
    en: "Too many sign-ups from this connection. Please try again in a minute.",
    es: "Demasiados registros desde esta conexión. Inténtalo de nuevo en un minuto.",
  },
  // PRE-REG-1 — 사전등록 그림(대표 일러스트 Gemini-illust-001 · 원장 D-54)의 대체 글. 문구승인표 B2.
  "launch.illustration.alt": {
    ko: "빛이 쏟아지는 홀에서 왕관을 쓴 세 인물이 왕좌에 나란히 앉아 있는 일러스트",
    en: "Illustration of three crowned figures seated side by side on thrones in a light-filled hall",
    es: "Ilustración de tres figuras coronadas sentadas una junto a otra en tronos, en un salón lleno de luz",
  },
  "launch.waitlist.privacy": {
    ko: "스팸 없음 · 언제든 수신 거부",
    en: "No spam · unsubscribe anytime",
    es: "Sin spam · cancela cuando quieras",
  },
  // PRE-REG-1 — 보관 기간을 등록하는 자리에서 알린다(원장 D-57 · 대표 승인 2026-10-18). 끝 낱말 =
  // 처리방침 1.1 링크(lib/launch/retentionNote). 대외 문안이라 날짜는 쓰지 않는다.
  // PRE-REG-1 눈검사 고침 — 보관 기간 줄 바로 아래 삭제 요청 주소(원장 D-57·D-60). 주소는 mailto 링크.
  "launch.waitlist.deletion": {
    ko: "삭제 요청: policy@worldcrown48.com",
    en: "Deletion requests: policy@worldcrown48.com",
    es: "Solicitudes de eliminación: policy@worldcrown48.com",
  },
  "launch.waitlist.retention": {
    ko: "등록 정보는 정식 개막 후 12개월 보관 · 요청하면 바로 삭제 · 개인정보처리방침",
    en: "Kept for 12 months after the official opening · deleted right away on request · Privacy Policy",
    es: "Se conserva 12 meses tras la apertura oficial · se borra de inmediato si lo pides · Política de privacidad",
  },

  // ── 랜딩 페이지 (LANDING-1 · / 와 /launch) ──────────────────────
  // 대표 승인본(2026-12-06 · 지시서 §5 표) 글자 그대로 — lib/__tests__/landing/messages.test.ts 가 글자 단위로 고정한다.
  // 고치려면 먼저 대표 승인. 머리 작은 글자(NOW SHOWING · GLOBAL FAN ARENA · 0n / 04)는 3언어 공통이라 코드 상수.
  // 2차 베타 박스의 신청 결과 안내는 launch.waitlist.errInvalid · errRateLimited · submitting 을 다시 쓴다(다시 신청한 분은 landing.beta.again).
  // 성공 안내만 landing.beta.thanks(BETA-GATE-2) — 사전 등록 칸의 성공 문구(launch.waitlist.success)는 그대로다.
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
  // BETA-GATE-2 §4 (대표 승인 2026-12-07 · 글자 그대로) — 2차 베타 칸만. 사전 등록 칸은 landing.emailLabel 그대로다.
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
  // 같은 메일로 다시 신청한 분 — 버튼 · 설문 줄은 처음 신청한 분과 같다(대표 승인 2026-12-07 · 글자 그대로).
  "landing.beta.again": {
    ko: "이미 신청하셨어요. 베타 테스터의 기록을 남기려면 로그인이 필요해요. 구글 로그인 부탁드립니다.",
    en: "You've already applied. To keep your beta tester record, please sign in with Google.",
    es: "Ya te apuntaste. Para guardar tu registro de beta tester, inicia sesión con Google, por favor.",
  },
  "landing.beta.signIn": { ko: "구글로 로그인하기", en: "Sign in with Google", es: "Iniciar sesión con Google" },
  // 2차 베타 설문 — 네 곳 공통 단추 · 링크 글자와 옆 한 줄(BETA-GATE-2 §3-4 · lib/__tests__/beta/betaGate2.test.ts 가 고정).
  "beta2.survey.cta": { ko: "설문 참여하기", en: "Take the survey", es: "Responder la encuesta" },
  "beta2.survey.note": {
    ko: "여러 판 하시고 답해 주셔도 되고, 지금 답하셔도 돼요",
    en: "Answer now, or after you play a few brackets",
    es: "Responde ahora o después de jugar varias veces",
  },
  // BETA-GATE-3 — [설문 참여하기]를 눌렀을 때만 뜨는 큰 안내 창(SurveyGateModal). 대표 승인본(2026-12-10 · 설계 그림 §3 표)
  // 글자 그대로 — lib/__tests__/beta/betaGate3.test.ts 가 글자 단위로 고정한다. "로그인 이유"의 마지막 두 문장은 같은 날
  // 대표가 고친 글이다(계정에 이미 그 대회 기록이 있으면 로그인 전 판은 옮겨지지 않고 기존 기록이 남는다).
  // 테스터 특권 세 줄은 랜딩 2차 베타 박스의 landing.beta.perksLabel · perk1~3 을 그대로 쓴다(새 키를 만들지 않는다).
  "betaGate.title": {
    ko: "2차 베타 테스터가 되어 주세요",
    en: "Become a 2nd beta tester",
    es: "Hazte beta tester de la 2.ª fase",
  },
  "betaGate.intro": {
    ko: "월크48을 가장 먼저 써 보고, 솔직한 의견을 들려주시는 팬이에요. 12월 30일까지 모집합니다.",
    en: "Beta testers are the first fans to try WorldCrown48 and tell us honestly what they think. Open until December 30.",
    es: "Los beta testers son los primeros fans en probar WorldCrown48 y contarnos con sinceridad qué opinan. Abierto hasta el 30 de diciembre.",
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
  // 세 번째 줄은 로그인 뒤 설문 창이 저절로 열리지 못했을 때 창 안에 남는 버튼의 글자이기도 하다(지시서 §3-1).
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
  // SLOGAN-1 (쪽지 D-185 · 대표 확정 2026-12-29 · 2027-03-29 까지 고정) — 사이트 구호. 정본 = lib/landing/slogan.ts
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

  // ── The Pitch (Domain 1, /) ─────────────────────────────────────
  // PITCH-2 PR A — 글자 히어로(pitch.hero.*) · LabEntryCard(pitch.lab.*) · 견본 뉴스(pitch.news.*) ·
  // 옛 Trending 머리(pitch.trending.*) 키는 지웠다(지시서 6절 "지우는 사전 키").
  // ── PITCH-2 홈 화면 문구 — 지시서 v1.1a 6절 표(대표 승인 2026-11-17 13:37 "전부 승인") 글자 그대로 ──
  // 영어 그대로 두는 구역 머리(GLOBAL FAN ARENA · Trending Tournaments · NEWS ROOM · CHARTS · Create Tournament ·
  // COMING SOON · LATEST · HOT · WORLD PRESS · NO ARTICLES · © 2026 WorldCrown48)는 3언어 공통이라 사전에 두지 않는다.
  // 6절 1번(첫 장 제목)은 추가 지시 ② 7절(대표 2026-11-19 12:16)로 쓰지 않게 됨 — 키를 두지 않는다.
  "pitch.home.charts.empty": {
    ko: "첫 대회가 열리면 차트가 시작됩니다",
    en: "Charts begin when the first Tournament opens",
    es: "Los charts empiezan cuando se abra el primer Tournament",
  },
  "pitch.home.news.empty.title": { ko: "아직 올라온 기사가 없어요", en: "No articles yet", es: "Aún no hay artículos" },
  "pitch.home.news.empty.body": {
    ko: "첫 기사가 올라오면 여기에서 바로 보여 드릴게요",
    en: "The first story will show up right here",
    es: "El primer artículo aparecerá aquí mismo",
  },
  "pitch.home.trending.empty.title": {
    ko: "곧 첫 대회가 열립니다",
    en: "The first Tournament opens soon",
    es: "El primer Tournament se abre pronto",
  },
  "pitch.home.trending.empty.body": {
    ko: "새 대회가 올라오면 이 자리에 가장 먼저 보여 드릴게요. 뉴스룸과 차트를 먼저 둘러보세요.",
    en: "New Tournaments will appear here first. Explore the Newsroom and Charts in the meantime.",
    es: "Los nuevos Tournaments aparecerán aquí primero. Mientras tanto, explora el Newsroom y los Charts.",
  },
  "pitch.home.create.line": {
    ko: "당신의 48개 엔트리로 무대를 꾸밀 날이 옵니다",
    en: "The day you set the stage with your own 48 Contestants is coming",
    es: "Se acerca el día en que montarás el escenario con tus propios 48 Contestants",
  },
  "pitch.card.featured": { ko: "FEATURED", en: "FEATURED" },
  // THUMB-1 PR 2 — 카드 몸통의 참가 버튼(합격 시안). 글자 = 참가하기 / Pick Now / Elige ahora(D-23).
  "pitch.card.cta": { ko: "참가하기", en: "Pick Now", es: "Elige ahora" },
  "pitch.card.contestants": {
    ko: "48 Contestants",
    en: "48 Contestants",
  },
  "pitch.card.closes": { ko: "마감 {date}", en: "Closes {date}", es: "Cierra {date}" },

  // ── Champion (Domain 3, /arena/{tid}/champion) ──────────────────
  // HF-3.1 W3 — shown once when a returning guest lands on a CONFLICT card (an
  // account that already finished this Tournament). "Tournament" stays verbatim.
  "champion.returning.banner": {
    ko: "이 Tournament는 이미 이 계정으로 완주하셨어요 — 기존 기록을 보여드려요.",
    en: "You've already finished this Tournament on this account — here's your existing record.",
    es: "Ya completaste este Tournament con esta cuenta — aquí está tu registro anterior.",
  },
  "champion.returning.dismiss": { ko: "닫기", en: "Dismiss", es: "Cerrar" },

  // ── Arena load screens (Domain 3) ──
  // These were hardcoded Korean in the page, so en/es Voters read Korean on
  // entry. "Tournament" stays verbatim (LANGUAGE.md).
  "arena.load.loading": { ko: "불러오는 중…", en: "Loading…", es: "Cargando…" },
  "arena.load.notFound": {
    ko: "Tournament를 찾을 수 없어요.",
    en: "We couldn't find that Tournament.",
    es: "No encontramos ese Tournament.",
  },
  "arena.load.failed": {
    ko: "Tournament를 불러오지 못했어요. 연결을 확인하고 다시 시도해주세요.",
    en: "We couldn't load this Tournament. Check your connection and try again.",
    es: "No pudimos cargar este Tournament. Revisa tu conexión e inténtalo de nuevo.",
  },
  "arena.load.retry": { ko: "다시 시도", en: "Try again", es: "Reintentar" },
  "arena.load.home": { ko: "홈으로", en: "Go home", es: "Ir al inicio" },

  // ── Arena vote errors (Domain 3, castVote) — #12 3-language mapping ──
  // Server sends a stable details.code; the client resolves the localized toast
  // (no more hardcoded Korean from onVote). "Tournament" stays verbatim.
  // RUN-1 §8 대표 승인 최종본 (2026-09-07). HF-1의 "하루 새 대회 5개" 문구를 대체한다 —
  // 그 정의는 v2.0에서 폐기됐고 LANGUAGE.md §7 금지어다.
  "arena.vote.dailyLimit": {
    ko: "이 Tournament는 오늘 5번 참여를 모두 하셨어요 (5/5)",
    en: "You've played all 5 runs of this Tournament today (5/5)",
    es: "Ya has jugado las 5 partidas de este Tournament hoy (5/5)",
  },
  "arena.vote.dailyLimitSub": {
    ko: "한국 시간 자정에 참여 횟수가 다시 채워져요. 다른 Tournament는 지금 바로 참여하실 수 있어요.",
    en: "Your 5 runs reset at Seoul midnight. Other Tournaments are open right now.",
    es: "Tus 5 partidas se reinician a medianoche de Seúl. Otros Tournaments están abiertos ahora.",
  },
  // 차단 문구 원칙(2026-09-05 대표 확정): 막고 나서 길을 열어준다. "할 수 없다"는 이미
  // 비활성 버튼이 눈으로 말하므로 문구는 갈 곳을 말해야 한다 — 몇 초 뒤 이어가기로.
  "arena.vote.rateLimited": {
    ko: "조금 빠르게 고르고 계시네요. 몇 초만 쉬었다 이어가 주세요.",
    en: "You're choosing quickly. Take a few seconds, then keep going.",
    es: "Estás eligiendo muy rápido. Espera unos segundos y continúa.",
  },
  // §5 승인표 A4. 키 이름(`arena.vote.failed`)은 코드 식별자라 그대로 둔다.
  "arena.vote.failed": {
    ko: "선택이 저장되지 않았어요. 다시 시도해 주세요.",
    en: "Your pick wasn't saved. Please try again.",
    es: "Tu elección no se guardó. Inténtalo de nuevo.",
  },

  // ── 판(Run) 화면 · 게스트 안내 (RUN-1 v2.1) ──
  // §8 대표 승인 최종본(2026-09-07). 표시 용어 v2.2: 화면의 '판'은 "참여"로 순화하고
  // "표"는 낱말 자체가 금지어다(LANGUAGE.md §7). {n}·{limit} 은 resolveMessage 의 보간
  // 토큰 — 로그인 5 · 게스트 3을 주입한다(2026-09-08 대표 확정). 승인본의 한국어 낱말은
  // 한 글자도 다르지 않고 숫자만 사실에 맞춘다.
  "arena.run.playAgain": {
    ko: "다시 참여 ({n}/{limit})",
    en: "Play again ({n}/{limit})",
    es: "Jugar otra vez ({n}/{limit})",
  },
  // ENTER-FIX-1 §2-B — 완주 화면에서 옮겨 갈 곳 셋. 메뉴바 · 서랍 낱말 그대로 세 언어 같음(대표 승인 2026-12-27).
  "arena.run.nav.charts": { ko: "Charts", en: "Charts", es: "Charts" },
  "arena.run.nav.newsroom": { ko: "Newsroom", en: "Newsroom", es: "Newsroom" },
  "arena.run.nav.locker": { ko: "Locker Room", en: "Locker Room", es: "Locker Room" },
  // AC 9·16. 2026-09-06 P0의 직접 대응 — 마감 거부가 "투표에 실패했어요"로 보이던 자리다.
  "arena.run.deadlinePassed": {
    ko: "이 Tournament는 마감됐어요. 다른 Tournament에 참여해 보세요.",
    en: "This Tournament has closed. Try a new run in another Tournament.",
    es: "Este Tournament ha cerrado. Empieza una nueva partida en otro Tournament.",
  },
  // 게스트 안내 3지점 중 ①(첫 진입) · ②(Crown Card 화면의 남은 횟수).
  "arena.guest.remaining": {
    ko: "오늘 남은 참여 가능 횟수는 : {n}판 · 저장하려면 로그인",
    en: "Entries left today: {n} · Sign in to save",
    es: "Participaciones restantes hoy: {n} · Inicia sesión para guardar",
  },
  // ③ 소진 시 모달. LoginModal 은 Lang 을 직접 받아 자체 STRINGS 를 쓰지만, 승인본의
  // 단일 출처는 여기다 — 모달이 이 두 키를 resolveMessage 로 읽는다.
  "login.guest_limit.title": {
    ko: "오늘의 서비스(3번 참여)를 모두 소진하셨어요.",
    en: "You've used all 3 of today's free entries.",
    es: "Has usado tus 3 participaciones gratis de hoy.",
  },
  // 화면 이름이 '랭킹' → '차트' 로 바뀌었다 (정본 §1). es = Listas (마케팅 2026-09-24).
  "login.guest_limit.sub": {
    ko: "로그인하면 Tournament마다 하루 5번까지 참여 — 내 선택이 차트에 반영돼요.",
    en: "Sign in for up to 5 entries a day in every Tournament — and your picks count in the Charts.",
    es: "Inicia sesión: hasta 5 participaciones al día en cada Tournament — y tus elecciones cuentan en las Listas.",
  },

  // ── 랭킹 "다음 발표" 한 줄 (RUN-1 PR 3 · AC 15) ──
  // §8 승인본(2026-09-04) 그대로. 랭킹 갱신이 하루 두 번(KST 09:00·21:00)이 되면서, 이 한 줄이
  // 없으면 팬이 12시간 멈춘 숫자를 "고장"으로 읽는다 — 주기 연장의 필수 동반 조건이다.
  // 어느 키를 쓸지는 `lib/ranking/nextRankingUpdate.ts` 가 정한다. 새벽(KST 00:00~08:59)은
  // 맞는 문구가 없어 줄 자체를 감춘다 — 그 구간 문구는 대표 승인 대기다.
  // en·es는 시간대를 명시한다(§8: 시각은 KST 고정).
  "ranking.nextUpdate.today": {
    ko: "다음 발표: 오늘 21:00",
    en: "Next update: today 21:00 KST",
    es: "Próxima actualización: hoy 21:00 KST",
  },
  "ranking.nextUpdate.tomorrow": {
    ko: "다음 발표: 내일 09:00",
    en: "Next update: tomorrow 09:00 KST",
    es: "Próxima actualización: mañana 09:00 KST",
  },
  // ── 발표 시각 알약의 "지난 발표" (CHART-HEAD · 2026-09-27 대표 승인표 결정 5·6) ──
  // `ranking_cache.generatedAt` 의 KST. 오늘·어제·그 이전(날짜 MM·DD) 중 어느 키를 쓸지는
  // `lib/ranking/lastRankingUpdate.ts` 가 정한다. ko는 "다음 발표"처럼 KST를 붙이지 않는다.
  "ranking.updated.today": {
    ko: "지난 발표: 오늘 {time}",
    en: "Updated: today {time} KST",
    es: "Actualizado: hoy {time} KST",
  },
  "ranking.updated.yesterday": {
    ko: "지난 발표: 어제 {time}",
    en: "Updated: yesterday {time} KST",
    es: "Actualizado: ayer {time} KST",
  },
  "ranking.updated.date": {
    ko: "지난 발표: {date} {time}",
    en: "Updated: {date} {time} KST",
    es: "Actualizado: {date} {time} KST",
  },

  // ── 차트 (구 랭킹) — ARENA-1 PR 3 · 정본 §1·§5 ──────────────────
  // 화면 이름이 '랭킹' → '차트' 로 바뀌었다. '랭킹'이라는 낱말이 없어진 것은 아니다 —
  // "차트 안에서의 등수"를 뜻하는 일반 명사로 기사 본문에 남는다(정본 §1).
  "chart.kicker": {
    ko: "차트 · CHART",
    en: "CHART",
    es: "LISTAS", // 차트의 스페인어 이름 = Listas (마케팅 2026-09-24 승인)
  },
  // 순위 목록 바로 위 줄 왼쪽의 제목 (정본 v1.1 §6-1 — 3언어 모두 영문 원형). 발표 주기는
  // 같은 줄 오른쪽의 발표 시각 알약이 말하므로 겹치지 않는다 (대표 2026-09-24 · 09-27).
  "chart.note": { ko: "Crown Score", en: "Crown Score", es: "Crown Score" },
  // 대회 제목 밑 마감 한 줄 (CHART-HEAD 승인표 결정 1). 예전엔 page.tsx 안에 ko/en 두 벌만
  // 박혀 있어 es 팬이 "TOURNAMENT DEADLINE"을 봤다.
  "chart.deadline.label": {
    ko: "토너먼트 마감",
    en: "Tournament deadline",
    es: "Cierre del torneo",
  },
  // 10판 기준 안내 (정본 §5 확정 문구 — ko는 승인 불필요).
  // '참가자'를 쓰지 않는다: 이 프로젝트에서 대회에 나오는 48개는 Contestant 이고,
  // "참가자가 적다"로 읽히면 출전이 모자란다는 뜻이 된다 (정본 §5 · LANGUAGE.md:238).
  "chart.waiting.title": {
    ko: "아직 참여가 적어요. 조금만 기다려주세요!",
    en: "Still warming up — the chart opens as more fans join in.",
    es: "Aún hay poca participación. ¡Vuelve muy pronto!",
  },
  // Crown Score 옆 "?" 설명창 — 팬이 산식을 따라 계산할 수 있게 다 보인다(대표 2026-11-28 결정 M · 글 = RATE-1
  // 지시서 §3 글자 그대로 · 대표가 두 줄을 직접 고침). 산식 · 순위 점수표 · 세 비율의 뜻 · 예시 계산 1줄 · 세는 판 ·
  // 발표 시각 · 1000점의 뜻. 세 비율 이름 = 원장 D-108 · 결정 L(en Pick rate … · es Tasa de elección …).
  // `resolveHelpText` 가 줄 단위로 쪼개 넘긴다 — 앞에 공백이 있는 줄(점수표)은 화면이 들여 쓴다.
  // 같은 글이 정책 문서 "Crown Score 산정 기준"(content/*/crown-score.md)에 실린다. 글자 대조 시험 =
  // lib/__tests__/ranking/chartScoreHelp.test.ts.
  "chart.score.help": {
    ko: [
      "Crown Score는 팬들의 선택으로 매겨지는 1000점 만점 점수예요.",
      "계산: (순위점수율 × 0.4 + 우승율 × 0.3 + 선택율 × 0.3) × 1000",
      "· 순위점수율 — 판마다 얼마나 높이 올랐는지",
      "   한 판에서 1등 10점 · 2등 엔트리 2개에게 5점씩 · 3등 엔트리 3개에게 2점씩 → 판마다 받은 점수의 평균 ÷ 10 × 100(%)",
      "· 우승율 — 결승에서 선택받아 1등이 된 판의 비율",
      "· 선택율 — Match에 나왔을 때 선택받은 비율",
      "예: 순위점수율 50% · 우승율 30% · 선택율 80%이면 (0.5×0.4 + 0.3×0.3 + 0.8×0.3) × 1000 = 530점",
      "· 로그인한 팬이 끝까지 마친 판만 셉니다(게스트의 판은 세지 않아요).",
      "· 마친 판이 10판을 넘으면 다음 발표 때 점수가 열립니다, 매일 09:00 · 21:00(KST)",
      "· 1000점은 모든 판에서 1등, 모든 Match에서 선택받아야 나오는 점수예요.",
    ].join("\n"),
    en: [
      "Crown Score is rated out of 1,000 — shaped entirely by fans' picks.",
      "Formula: (Placement score rate × 0.4 + Champion rate × 0.3 + Pick rate × 0.3) × 1,000",
      "· Placement score rate — how high they climb in each run",
      "   In each run: No. 1 = 10 points · No. 2 (2 Contestants) = 5 each · No. 3 (3 Contestants) = 2 each → average points per run ÷ 10 × 100 (%)",
      "· Champion rate — share of runs where they're picked No. 1 in the final",
      "· Pick rate — how often they're chosen when they appear in a Match",
      "Example: Placement 50% · Champion 30% · Pick 80% → (0.5×0.4 + 0.3×0.3 + 0.8×0.3) × 1,000 = 530",
      "· Only completed runs by signed-in fans count (guest runs don't).",
      "· The score opens at the next update after 10 completed runs, daily at 09:00 · 21:00 (KST)",
      "· 1,000 means No. 1 in every run and picked in every Match.",
    ].join("\n"),
    es: [
      "Crown Score va de 0 a 1000 y lo deciden las elecciones de los fans.",
      "Fórmula: (Tasa de puntuación por posición × 0,4 + Tasa de campeón × 0,3 + Tasa de elección × 0,3) × 1000",
      "· Tasa de puntuación por posición — qué tan alto llega en cada participación",
      "   En cada participación: n.º 1 = 10 puntos · n.º 2 (2 Contestants) = 5 cada uno · n.º 3 (3 Contestants) = 2 cada uno → promedio de puntos por participación ÷ 10 × 100 (%)",
      "· Tasa de campeón — porcentaje de participaciones en que lo eligen n.º 1 en la final",
      "· Tasa de elección — cuántas veces lo eligen cuando aparece en un Match",
      "Ejemplo: posición 50 % · campeón 30 % · elección 80 % → (0,5×0,4 + 0,3×0,3 + 0,8×0,3) × 1000 = 530",
      "· Solo cuentan las participaciones completas de fans con sesión iniciada (las de invitados no).",
      "· La puntuación se abre en la siguiente actualización tras 10 participaciones completas, cada día a las 09:00 · 21:00 (KST)",
      "· 1000 significa n.º 1 en todas las participaciones y elegido en todos los Match.",
    ].join("\n"),
  },

  // 좁은 화면 설명창(시트)의 닫기 단추 — 이미 승인된 낱말 "닫기 / Close / Cerrar"(lab.names.close 와 같은 글)를 그대로 쓴다.
  "chart.score.help.close": { ko: "닫기", en: "Close", es: "Cerrar" },

  // 메뉴바 CTA "참가하기"(nav.cta.enter · D-23)는 NAV-1 에서 버튼과 함께 없앴다(§0-B 1).

  // ── NAV-1 메뉴 하위 항목 (lib/layout/navMap) ─────────────────────
  // 메뉴·브랜드 이름은 3언어 모두 영어 그대로(프롬프트 §3 · 원장 D-19 보충 09-22).
  // Newsroom 하위 ko 는 원장 D-19 보충(09-22) 승인 · es 는 대표 승인 2026-10-11(Tournaments → Torneos).
  // Policy Hub 커뮤니티 ko = 원장 D-19 "커뮤니티 가이드"(대표 2026-10-11 통일).
  // Policy Hub 하위 = 정책 화면 왼쪽 목록(lib/policyTypes POLICY_NAV)과 같은 승인 문구.
  "nav.sub.arenaHome": { ko: "Arena Home", en: "Arena Home", es: "Arena Home" },
  "nav.sub.kpop": { ko: "K-POP", en: "K-POP", es: "K-POP" },
  "nav.sub.creator": { ko: "CREATOR", en: "CREATOR", es: "CREATOR" },
  // CELEB-1A — 3언어 같음(대표 승인 2026-12-27).
  "nav.sub.celeb": { ko: "CELEB", en: "CELEB", es: "CELEB" },
  "nav.sub.charts": { ko: "Charts", en: "Charts", es: "Charts" },
  "nav.sub.hallOfFame": { ko: "Hall of Fame", en: "Hall of Fame", es: "Hall of Fame" },
  "nav.sub.allArticles": { ko: "전체 기사", en: "All Articles", es: "Todos los artículos" },
  "nav.sub.privacy": { ko: "개인정보처리방침", en: "Privacy", es: "Privacidad" },
  // YT-FIX-1 PR A-1 — 모든 화면의 공용 바닥 띠(구글 정책 III.A.2a: 늘 눈에 띄고 언제든 닿게).
  // 개인정보처리방침 문구 = 정책 문서 제목 그대로(content/*/privacy.md title). 이용약관은 nav.sub.terms.
  "footer.privacy": { ko: "개인정보처리방침", en: "Privacy Policy", es: "Política de privacidad" },
  "footer.report": { ko: "콘텐츠 신고", en: "Report content", es: "Denunciar contenido" },
  "footer.cookies": { ko: "쿠키 설정", en: "Cookie settings", es: "Configuración de cookies" },
  "nav.sub.terms": { ko: "이용약관", en: "Terms of Service", es: "Términos del servicio" },
  "nav.sub.community": { ko: "커뮤니티 가이드", en: "Community", es: "Comunidad" },
  "nav.sub.cookies": { ko: "쿠키 정책", en: "Cookie Policy", es: "Política de cookies" },
  // Crown Score 산정 기준 — 페이지 이름 대표 승인 2026-11-28(RATE-1 §4) · 정책 화면 왼쪽 목록(POLICY_NAV)과 같은 글.
  "nav.sub.crownScore": { ko: "Crown Score 산정 기준", en: "How Crown Score works", es: "Cómo se calcula Crown Score" },
  // ── NAV-1 /records Charts 대회 목록 (§9 게이트 8 · 대표 승인 2026-10-10 · 글자 그대로) ──
  "records.eyebrow": { ko: "RECORD ROOM", en: "RECORD ROOM", es: "RECORD ROOM" },
  "records.title": { ko: "Charts", en: "Charts", es: "Charts" },
  "records.sub": {
    ko: "대회별 Crown Score 순위를 확인하세요",
    en: "See the Crown Score chart for each Tournament",
    es: "Mira el Crown Score de cada Tournament",
  },
  "records.active": { ko: "진행 중인 대회", en: "Active Tournaments", es: "Tournaments activos" },
  "records.ended": { ko: "끝난 대회", en: "Ended Tournaments", es: "Tournaments terminados" },
  "records.viewChart": { ko: "차트 보기 ›", en: "View chart ›", es: "Ver chart ›" },
  "records.champion": { ko: "챔피언", en: "Champion", es: "Campeón" },
  "records.empty": {
    ko: "아직 끝난 대회가 없어요",
    en: "No Tournaments have ended yet",
    es: "Aún no ha terminado ningún Tournament",
  },

  // ── NAV-1 이어서 하기 알약 (원장 D-18 · 이름 = D-85 "이어서 하기" 2026-11-06 대표 · 설명 = 대표 승인 2026-10-11, 글자 그대로) ──
  "nav.signIn": { ko: "로그인", en: "Sign in", es: "Iniciar sesión" },
  "nav.pill.label": { ko: "이어서 하기", en: "Continue", es: "Continuar" },
  "nav.pill.note": {
    ko: "같은 기기에서만 이어갈 수 있습니다. 다른 기기에서는 이어서 진행할 수 없습니다.",
    en: "You can continue only on this device. You can't continue on another device.",
    es: "Solo puedes continuar en este dispositivo. En otro dispositivo no podrás continuar.",
  },

  // 아래는 §9 게이트 5 — 대표 되번역 승인 2026-10-11. 흐린 줄 안내는 화면 낭독기에만 들린다.
  "nav.dim.sr": { ko: "곧 열림", en: "Coming soon", es: "Próximamente" },
  "nav.drawer.open": { ko: "메뉴 열기", en: "Open menu", es: "Abrir menú" },
  "nav.drawer.close": { ko: "메뉴 닫기", en: "Close menu", es: "Cerrar menú" },
  "nav.drawer.language": { ko: "언어", en: "Language", es: "Idioma" },
  // ko·en = 계정 메뉴(UserDropdown)의 기존 문구 · es 만 새 문구.
  "nav.drawer.signOut": { ko: "로그아웃", en: "Sign out", es: "Cerrar sesión" },
  // ── ARENA-2 PR 1 — 아레나 홈 /arena (원장 D-37 · D-63 · D-67 · D-68 · D-71) ──
  // 문구 승인표 outputs/ARENA-2_PR1_문구승인표_2026-10-27.md. 금지어: "표" · 투표 · 참가자 · 예측 · 전투 말투.
  // Tournament · Contestant · Champion 은 en·es 에서 영문 그대로(LANGUAGE.md §10) — es "Campeón" 만 Record Room 승인본을 따른다.
  "arenaHome.h1": { ko: "The Arena Home", en: "The Arena Home", es: "The Arena Home" },
  "arenaHome.enter": { ko: "입장하기", en: "Enter", es: "Entrar" },
  "arenaHome.deadline": { ko: "마감 {date}", en: "Closes {date}", es: "Cierra {date}" },
  "arenaHome.entries": { ko: "엔트리", en: "Contestants", es: "Contestants" },
  "arenaHome.entries.more": { ko: "엔트리 더 보기", en: "See all Contestants", es: "Ver todos los Contestants" },
  "arenaHome.entries.less": { ko: "접기", en: "Show less", es: "Ver menos" },
  "arenaHome.board.empty": {
    ko: "지금 진행 중인 대회가 없어요. 새 대회가 곧 열려요.",
    en: "No Tournaments are open right now. A new one is coming soon.",
    es: "No hay Tournaments abiertos ahora. Pronto llegará uno nuevo.",
  },
  "arenaHome.tabs.label": { ko: "카테고리", en: "Categories", es: "Categorías" },
  "arenaHome.tabs.all": { ko: "전체", en: "All", es: "Todos" },
  "arenaHome.search.placeholder": {
    ko: "마감 대회 검색 — 제목 또는 챔피언",
    en: "Search closed Tournaments — title or Champion",
    es: "Buscar Tournaments cerrados — título o Campeón",
  },
  "arenaHome.search.clear": { ko: "지우기", en: "Clear", es: "Borrar" },
  "arenaHome.active.title": { ko: "진행 중인 대회", en: "Active Tournaments", es: "Tournaments activos" },
  "arenaHome.active.more": { ko: "진행 중인 대회 더 보기", en: "Show more Tournaments", es: "Ver más Tournaments" },
  "arenaHome.active.empty": {
    ko: "이 카테고리에는 지금 진행 중인 대회가 없어요",
    en: "No active Tournaments in this category right now",
    es: "No hay Tournaments activos en esta categoría ahora",
  },
  "arenaHome.closed.title": { ko: "마감 대회", en: "Closed Tournaments", es: "Tournaments cerrados" },
  "arenaHome.closed.sort": { ko: "최신순", en: "Latest first", es: "Más recientes" },
  "arenaHome.closed.col.tournament": { ko: "대회", en: "Tournament", es: "Tournament" },
  "arenaHome.closed.col.champion": { ko: "챔피언", en: "Champion", es: "Campeón" },
  "arenaHome.closed.col.closed": { ko: "마감", en: "Closed", es: "Cierre" },
  // D-68 — 이 버튼 하나만 "랭킹 보기"(차트 화면의 이름은 여전히 "차트" · D-44).
  "arenaHome.closed.viewRanking": { ko: "랭킹 보기", en: "View ranking", es: "Ver ranking" },
  // 챔피언 칸이 비는 경우 = 차트가 점수를 숨기는 10판 미만(chart.waiting.title 과 같은 이유).
  "arenaHome.closed.empty.title": {
    ko: "아직 마감된 대회가 없어요",
    en: "No Tournaments have closed yet",
    es: "Aún no ha cerrado ningún Tournament",
  },
  "arenaHome.closed.empty.body": {
    ko: "첫 Crown이 곧 정해져요. 진행 중인 대회에 먼저 입장해 보세요.",
    en: "The first Crown is on its way. Step into an active Tournament first.",
    es: "La primera Crown está en camino. Entra primero en un Tournament activo.",
  },
  "arenaHome.closed.empty.cta": { ko: "진행 중인 대회 보기", en: "See active Tournaments", es: "Ver Tournaments activos" },
  "arenaHome.closed.noResult": {
    ko: "‘{q}’와 맞는 마감 대회가 없어요",
    en: "No closed Tournaments match ‘{q}’",
    es: "Ningún Tournament cerrado coincide con ‘{q}’",
  },
  "arenaHome.closed.resultNote": {
    ko: "‘{q}’ 검색 결과 {n}개",
    en: "{n} results for ‘{q}’",
    es: "{n} resultados para ‘{q}’",
  },
  "arenaHome.page.prev": { ko: "이전 쪽", en: "Previous page", es: "Página anterior" },
  "arenaHome.page.next": { ko: "다음 쪽", en: "Next page", es: "Página siguiente" },
  "arenaHome.page.n": { ko: "{n}쪽", en: "Page {n}", es: "Página {n}" },
  "arenaHome.news.category": { ko: "카테고리 뉴스", en: "Category news", es: "Noticias de la categoría" },
  "arenaHome.news.recommend": { ko: "추천 대회 뉴스", en: "Recommended Tournament news", es: "Noticias de Tournaments recomendados" },
  "arenaHome.recommend.title": { ko: "추천 대회", en: "Recommended Tournaments", es: "Tournaments recomendados" },
  "arenaHome.recommend.more": { ko: "추천 대회 더 보기", en: "Show more recommended Tournaments", es: "Ver más Tournaments recomendados" },
  "arenaHome.news.closed": { ko: "마감 대회 뉴스", en: "Closed Tournament news", es: "Noticias de Tournaments cerrados" },
  "arenaHome.news.empty.title": {
    ko: "아직 관련 뉴스가 없어요",
    en: "No related news yet",
    es: "Aún no hay noticias relacionadas",
  },
  "arenaHome.news.empty.body": {
    ko: "새 소식이 오면 이곳에 가장 먼저 올릴게요.",
    en: "New stories will show up here first.",
    es: "Las novedades aparecerán aquí primero.",
  },
  // Locker Room(/account) 비로그인 안내 — 정본 v4 40 · 41 · 안내문 대표 승인 2026-10-13(글자 그대로).
  // 로그인 버튼 글자는 저장 잠금 승인본(lib/crown/lockCopy cta)을 쓴다 — 여기 두지 않는다.
  "locker.guest.eyebrow": { ko: "LOCKER ROOM", en: "LOCKER ROOM", es: "LOCKER ROOM" },
  "locker.guest.title": { ko: "Locker Room", en: "Locker Room", es: "Locker Room" },
  "locker.guest.body": {
    ko: "로그인과 함께 크라운 카드와 기록을 모아 볼 수 있어요.",
    en: "Sign in to see all your Crown Cards and history in one place.",
    es: "Inicia sesión para ver todas tus Crown Cards y tu historial en un solo lugar.",
  },

  // LOCKER-1 PR A — 라커룸(로그인) 문구. 대표 승인 부록 A(2026-11-27 · 표시 이름 안내는 11-30 수정본) · 부록 B(2026-11-30) 글자 그대로.
  "locker.profile.title": { ko: "내 프로필", en: "My profile", es: "Mi perfil" },
  "locker.profile.nameLabel": { ko: "표시 이름", en: "Display name", es: "Nombre visible" },
  "locker.profile.nameHint": { ko: "라커룸에서 쓰는 내 이름이에요.", en: "This is your name in the Locker Room.", es: "Es tu nombre en el Locker Room." },
  "locker.profile.categoriesLabel": { ko: "관심 카테고리", en: "Favorite categories", es: "Categorías favoritas" },
  "locker.profile.categoriesHint": { ko: "좋아하는 카테고리를 골라 주세요. 여러 개 골라도 돼요.", en: "Pick the categories you love. You can choose more than one.", es: "Elige las categorías que te gustan. Puedes elegir varias." },
  "locker.save": { ko: "저장", en: "Save", es: "Guardar" },
  "locker.profile.complete": { ko: "개인 설정을 마쳤어요", en: "Profile complete", es: "Perfil completo" },
  "locker.news.title": { ko: "관심 카테고리 뉴스", en: "News for you", es: "Noticias para ti" },
  "locker.settings.open": { ko: "설정 수정", en: "Edit settings", es: "Editar ajustes" },
  "locker.settings.title": { ko: "계정 설정", en: "Account settings", es: "Ajustes de la cuenta" },
  "locker.settings.email": { ko: "이메일", en: "Email", es: "Correo electrónico" },
  "locker.privacy.title": { ko: "개인정보", en: "Privacy", es: "Privacidad" },
  "locker.cookie.label": { ko: "쿠키 동의", en: "Cookie consent", es: "Consentimiento de cookies" },
  "locker.cookie.change": { ko: "바꾸기", en: "Change", es: "Cambiar" },
  "locker.cookie.alwaysOn": { ko: "항상 켜짐", en: "Always on", es: "Siempre activas" },
  "locker.cookie.on": { ko: "켜짐", en: "On", es: "Activadas" },
  "locker.cookie.off": { ko: "꺼짐", en: "Off", es: "Desactivadas" },
  "locker.cookie.lastSaved": { ko: "마지막 저장: {date}", en: "Last saved: {date}", es: "Último guardado: {date}" },
  "locker.newsEmail.label": { ko: "소식 메일", en: "News emails", es: "Correos de novedades" },
  "locker.newsEmail.desc": { ko: "새 대회 · 소식을 메일로 받기", en: "Get new tournaments and news by email", es: "Recibir nuevos torneos y novedades por correo" },
  "locker.myData.label": { ko: "내 정보 보기", en: "View my data", es: "Ver mis datos" },
  "locker.myData.view": { ko: "보기", en: "View", es: "Ver" },
  "locker.myData.title": { ko: "내 정보", en: "My data", es: "Mis datos" },
  "locker.myData.desc": { ko: "월크48에 저장된 내 정보예요.", en: "This is the data WorldCrown48 keeps about you.", es: "Estos son los datos que WorldCrown48 guarda sobre ti." },
  "locker.myData.joined": { ko: "가입한 날", en: "Joined", es: "Fecha de registro" },
  "locker.myData.consentSaved": { ko: "동의를 저장한 날", en: "Consent saved", es: "Consentimiento guardado" },
  "locker.logout": { ko: "로그아웃", en: "Log out", es: "Cerrar sesión" },
  // [계정 삭제] 버튼 — 대표 승인 2026-11-30. 누르면 지금의 삭제 창(DeleteAccountModal) 그대로.
  "locker.delete": { ko: "계정 삭제", en: "Delete account", es: "Eliminar cuenta" },
  "locker.logout.confirm": { ko: "로그아웃할까요?", en: "Log out?", es: "¿Cerrar sesión?" },
  "locker.cancel": { ko: "취소", en: "Cancel", es: "Cancelar" },
  "locker.close": { ko: "닫기", en: "Close", es: "Cerrar" },
  "locker.photo.upload": { ko: "사진 올리기", en: "Upload photo", es: "Subir foto" },
  "locker.photo.change": { ko: "사진 바꾸기", en: "Change photo", es: "Cambiar foto" },
  "locker.photo.remove": { ko: "사진 지우기", en: "Remove photo", es: "Quitar foto" },
  // LOCKER-FIX-2 — 사진 실패 안내(대표 승인 2026-12-09)
  "locker.photo.tooBig": { ko: "20MB 이하 사진만 올릴 수 있어요.", en: "Photos must be 20MB or smaller.", es: "Las fotos deben pesar 20MB o menos." },
  "locker.photo.badType": { ko: "jpg · png · webp 사진만 올릴 수 있어요.", en: "Only jpg, png, or webp photos can be uploaded.", es: "Solo se pueden subir fotos jpg, png o webp." },
  "locker.photo.failed": { ko: "사진을 올리지 못했어요. 잠시 뒤 다시 해 주세요.", en: "We couldn't upload your photo. Please try again in a moment.", es: "No pudimos subir tu foto. Inténtalo de nuevo en un momento." },
  "locker.name.rule": { ko: "2~24자 · 한글, 영문, 숫자만 쓸 수 있어요.", en: "2–24 characters · letters and numbers only.", es: "2–24 caracteres · solo letras y números." },
  "locker.name.short": { ko: "2자 이상 써 주세요.", en: "Please use at least 2 characters.", es: "Usa al menos 2 caracteres." },
  "locker.guest.signInTitle": { ko: "로그인하고 내 라커룸을 열어 보세요", en: "Sign in to open your Locker Room", es: "Inicia sesión para abrir tu Locker Room" },
  "locker.guest.signInDesc": { ko: "완주 기록 · 배지 · 크라운 카드를 한곳에서 볼 수 있어요.", en: "See your completions, badges and Crown Cards in one place.", es: "Ve tus participaciones, insignias y Crown Cards en un solo lugar." },
  "locker.guest.relogin": { ko: "로그인이 풀렸나요? 같은 구글 계정으로 다시 로그인하면 배지 · 완주 기록 · 크라운 카드가 그대로 있어요.", en: "Signed out? Sign in again with the same Google account and your badges, completions and Crown Cards will still be here.", es: "¿Se cerró tu sesión? Vuelve a entrar con la misma cuenta de Google y tus insignias, participaciones y Crown Cards seguirán aquí." },
  "locker.zero.hint": { ko: "기록이 보이지 않나요? 전에 쓰던 구글 계정이 맞는지 확인해 주세요.", en: "Can't see your records? Check that this is the Google account you used before.", es: "¿No ves tus registros? Comprueba que es la cuenta de Google que usabas antes." },
  "locker.zero.otherAccount": { ko: "다른 계정으로 로그인", en: "Sign in with another account", es: "Entrar con otra cuenta" },
  "locker.zero.lostAccount": { ko: "구글 계정을 쓸 수 없게 되었다면 hello@worldcrown48.com 으로 알려 주세요.", en: "If you can no longer use your Google account, let us know at hello@worldcrown48.com.", es: "Si ya no puedes usar tu cuenta de Google, avísanos en hello@worldcrown48.com." },

  // LOCKER-1 PR B — 완주 기록 · 배지 · 젬 자리. 부록 A(2026-11-27) · 부록 B 젬 2줄(2026-11-30) 글자 그대로.
  "locker.completed.title": { ko: "완주 기록", en: "Completed", es: "Completadas" },
  "locker.completed.count": { ko: "{n}번 완주", en: "{n} entries", es: "{n} participaciones" },
  "locker.badge.next": { ko: "다음 배지: {badge} · {n}번 남음", en: "Next badge: {badge} · {n} to go", es: "Próxima insignia: {badge} · faltan {n}" },
  "locker.badge.amberExtra": { ko: "+ 내가 만든 대회 중 1,000번 이상 완주된 대회 20개", en: "+ 20 of your tournaments completed 1,000+ times", es: "+ 20 de tus torneos completados más de 1.000 veces" },
  "locker.badges.title": { ko: "내 배지", en: "My badges", es: "Mis insignias" },
  "locker.badges.none": { ko: "100번 완주하면 첫 배지를 받아요.", en: "Complete 100 entries to earn your first badge.", es: "Completa 100 participaciones para ganar tu primera insignia." },
  "locker.badge.congrats": { ko: "축하해요! {badge}을 받았어요.", en: "Congratulations! You earned the {badge}.", es: "¡Felicidades! Ganaste la {badge}." },
  "locker.badge.turquoise": { ko: "터쿼이즈 크라운", en: "Turquoise Crown", es: "Corona Turquesa" },
  "locker.badge.crimson": { ko: "크림슨 크라운", en: "Crimson Crown", es: "Corona Carmesí" },
  "locker.badge.amber": { ko: "앰버 크라운", en: "Amber Crown", es: "Corona Ámbar" },
  "locker.badge.navy": { ko: "네이비 크라운", en: "Navy Crown", es: "Corona Marino" },
  "locker.gems.title": { ko: "내 젬 · 토너먼트 만들기", en: "My Gems · Create a tournament", es: "Mis Gems · Crear un torneo" },
  "locker.gems.soon": { ko: "크라운 젬은 곧 열려요.", en: "Crown Gems are coming soon.", es: "Las Crown Gems llegarán pronto." },
  "locker.gems.soonDesc": { ko: "10번 완주하면 첫 젬을 받아요.", en: "Complete 10 entries to earn your first Gem.", es: "Completa 10 participaciones para ganar tu primera Gem." },
  // LOCKER-1 PR C — 내 크라운 카드. 제목 · 빈 상태 = 부록 A(2026-11-27) · 나머지 6줄 = 대표 승인 2026-12-03
  // (카드 수: en/es 는 1장일 때 단수 — lib/locker/lockerCards.cardCountKey).
  "locker.cards.title": { ko: "내 크라운 카드", en: "My Crown Cards", es: "Mis Crown Cards" },
  "locker.cards.empty": { ko: "아직 크라운 카드가 없어요. 첫 대회를 완주해 보세요.", en: "No Crown Cards yet. Complete your first tournament.", es: "Aún no tienes Crown Cards. Completa tu primer torneo." },
  "locker.cards.count.one": { ko: "{n}장", en: "{n} card", es: "{n} tarjeta" },
  "locker.cards.count.other": { ko: "{n}장", en: "{n} cards", es: "{n} tarjetas" },
  "locker.cards.share": { ko: "공유하기", en: "Share", es: "Compartir" },
  "locker.cards.prev": { ko: "이전 카드", en: "Previous card", es: "Tarjeta anterior" },
  "locker.cards.next": { ko: "다음 카드", en: "Next card", es: "Tarjeta siguiente" },
  "locker.cards.alt": { ko: "{name} 크라운 카드", en: "{name} Crown Card", es: "Crown Card de {name}" },

  // ── The Lab create flow (Domain 2, /admin/lab) — B-2 i18n (스코프 #8) ──
  // ko values are kept verbatim so the ?lang=ko Lab E2E selectors still match.
  "lab.header.title": { ko: "Tournament 만들기", en: "Create Tournament", es: "Crear Tournament" },
  "lab.next": { ko: "다음 →", en: "Next →", es: "Siguiente →" },
  "lab.backToStep1": { ko: "← STEP 1 수정", en: "← Edit STEP 1", es: "← Editar STEP 1" },
  "lab.step2.editMeta": { ko: "✏️ 제목·설명 수정", en: "✏️ Edit title & description", es: "✏️ Editar título y descripción" },
  "lab.step2.editDone": { ko: "완료", en: "Done", es: "Hecho" },
  "lab.step2.noDescription": { ko: "설명 없음", en: "No description", es: "Sin descripción" },

  "lab.title.label": { ko: "Tournament 제목", en: "Tournament Title", es: "Título del Tournament" },
  "lab.title.placeholder": {
    ko: "예: Best Strikers of the Decade",
    en: "e.g. Best Strikers of the Decade",
    es: "ej. Best Strikers of the Decade",
  },

  // ENTRY-UNIT-1 (원장 D-73) — STEP 1 엔트리 단위. 문구 = 지시서 v1.0 표(대표 승인 대기 → 승인 후 커밋)
  "lab.entryUnit.label": { ko: "엔트리 단위", en: "Entry type", es: "Tipo de entrada" },
  "lab.entryUnit.individual": { ko: "개인", en: "Individual", es: "Individual" },
  "lab.entryUnit.group": { ko: "팀", en: "Group", es: "Grupo" },

  // ── LAB-FIX-4 (지시서 §5 · 대표 승인 2026-11-19 00:09) — "AI에게 알려 줄 내용" 묶음 · 칸 비우기 ──
  // 한 덩어리로 모아 둔다(같은 파일을 고치는 PITCH-2 와 겹침을 줄인다). 15번(붙여넣기 창 안내)만 제자리 lab.embed.subtitle.
  "lab.brief.title": { ko: "AI에게 알려 줄 내용", en: "What to tell the AI", es: "Qué decirle a la IA" },
  "lab.brief.lead": {
    ko: "AI로 엔트리를 생성할 때 이 내용을 규칙으로 씁니다.",
    en: "The AI uses this as rules when generating entries.",
    es: "La IA usa esto como reglas al generar las entradas.",
  },
  "lab.entryUnit.other": { ko: "그 외 (작품 · 사물 · 배역)", en: "Other (work · item · character)", es: "Otro (obra · objeto · personaje)" },
  "lab.brief.entryLabel": { ko: "엔트리는 어떤 것인가?", en: "What kind of thing is an entry?", es: "¿Qué tipo de cosa es una entrada?" },
  "lab.brief.entryPlaceholder": {
    ko: "예: 춤춘 댄스 크루 · 노래 제목 · 드라마 배역",
    en: "e.g. the dance crew performing · song title · drama character",
    es: "p. ej.: el crew que baila · título de la canción · personaje del drama",
  },
  "lab.brief.extraLabel": { ko: "덧붙이는 정보", en: "Extra info", es: "Dato adicional" },
  // LAB-FIX-6 3-4 (지시서 §5 · 대표 승인 2026-11-22 16:51) — "덧붙이는 정보"는 목록 7개에서 고른다(자유 글 칸 · 예시 글 삭제).
  "lab.brief.extra.team": { ko: "소속 (팀)", en: "Affiliation (team)", es: "Afiliación (equipo)" },
  "lab.brief.extra.artist": { ko: "가수", en: "Artist", es: "Artista" },
  "lab.brief.extra.actor": { ko: "배우", en: "Actor", es: "Actor/Actriz" },
  "lab.brief.extra.work": { ko: "작품 제목", en: "Title of the work", es: "Título de la obra" },
  "lab.brief.extra.maker": { ko: "회사", en: "Maker", es: "Fabricante" },
  "lab.brief.extra.channel": { ko: "채널", en: "Channel", es: "Canal" },
  "lab.brief.extra.blank": { ko: "비워 두기", en: "Leave blank", es: "Dejar vacío" },
  // LAB-FIX-6 3-3 (지시서 §5 2 · 3 · 4 · 대표 승인 2026-11-22) — 옛 "고르는 조건". 저장 필드 rules 는 그대로.
  "lab.brief.rulesLabel": { ko: "엔트리 조건", en: "Entry rules", es: "Criterios de entrada" },
  "lab.brief.optional": { ko: "선택", en: "Optional", es: "Opcional" },
  "lab.brief.rulesHint": {
    ko: "조건을 넣으면 조건에 맞는지 AI가 한 번 더 확인합니다.",
    en: "If you add conditions, AI checks once more that entries match them.",
    es: "Si añades condiciones, la IA comprueba una vez más que las entradas las cumplen.",
  },
  "lab.brief.rulesPlaceholder": {
    ko: "예: 2026년에 영상을 올린 팀만 · 어린이 팀 제외",
    en: "e.g. only teams that posted videos in 2026 · no kids' teams",
    es: "p. ej.: solo equipos que publicaron videos en 2026 · sin equipos infantiles",
  },
  "lab.brief.suggest": { ko: "AI에게 제안 받기", en: "Get AI suggestions", es: "Pedir sugerencias a la IA" },
  "lab.slot.clearHint": {
    ko: "이 칸 비우기 (영상 · 이미지 포함)",
    en: "Clear this slot (including video · image)",
    es: "Vaciar esta casilla (incluye video · imagen)",
  },
  "lab.clearAll.button": { ko: "모두 비우기", en: "Clear all", es: "Vaciar todo" },
  "lab.clearAll.body": {
    ko: "엔트리 칸을 모두 비웁니다. 이름 · 영상 · 이미지가 지워지고 되돌릴 수 없습니다.",
    en: "This clears every entry slot. Names, videos and images are removed and can't be restored.",
    es: "Se vaciarán todas las casillas. Los nombres, videos e imágenes se eliminan y no se pueden recuperar.",
  },
  "lab.clearAll.confirm": { ko: "비우기", en: "Clear", es: "Vaciar" },
  "lab.clearAll.cancel": { ko: "취소", en: "Cancel", es: "Cancelar" },

  "lab.category.label": { ko: "카테고리", en: "Category", es: "Categoría" },
  "lab.category.placeholder": { ko: "카테고리 선택", en: "Select a category", es: "Selecciona una categoría" },
  "lab.category.loadError": {
    ko: "카테고리를 불러오지 못했습니다",
    en: "Couldn't load categories",
    es: "No se pudieron cargar las categorías",
  },

  // 캠페인 이름표 (UTM_RULES v1.0 A안, 대표 승인 2026-08-31) — 문구 대표 확정본
  "lab.campaignSlug.label": { ko: "캠페인 이름표", en: "Campaign tag", es: "Etiqueta de campaña" },
  "lab.campaignSlug.optional": { ko: "선택", en: "optional", es: "opcional" },
  "lab.campaignSlug.placeholder": {
    ko: "예: best_stage_48",
    en: "e.g. best_stage_48",
    es: "ej. best_stage_48",
  },
  "lab.campaignSlug.hint": {
    ko: "공유 링크의 유입 추적(utm_campaign)에 들어가는 이름입니다. 소문자 영문·숫자·밑줄(_)만 쓰이며, 비워 두면 대회 ID를 소문자로 사용합니다.",
    en: "Used as utm_campaign in share links for traffic tracking. Lowercase letters, digits and underscores only; leave blank to use the lowercase Tournament ID.",
    es: "Se usa como utm_campaign en los enlaces compartidos. Solo minúsculas, dígitos y guiones bajos; en blanco se usa el ID del Tournament en minúsculas.",
  },

  "lab.description.label": { ko: "설명", en: "Description", es: "Descripción" },
  // LAB-FIX-6 3-2 — 설명은 필수(§5 1 · 대표 승인 2026-11-22). 빈칸 이유 글(missing)은 §5 표 밖 — 대표 확인 대기.
  "lab.description.required": { ko: "필수", en: "Required", es: "Obligatorio" },
  "lab.description.missing": {
    ko: "설명을 적어 주세요.",
    en: "Please write a description.",
    es: "Escribe una descripción.",
  },
  "lab.description.placeholder": {
    ko: "어떤 참가자들의 Tournament인가요? (예: 2020년 이후 데뷔한 글로벌 4세대 K-POP 아이돌)",
    en: "Who competes in this Tournament? (e.g. global 4th-gen K-POP idols who debuted after 2020)",
    es: "¿Quiénes compiten en este Tournament? (ej. idols de K-POP de 4.ª generación que debutaron tras 2020)",
  },

  "lab.keywords.label": { ko: "키워드", en: "Keywords", es: "Palabras clave" },
  "lab.keywords.aiButton": { ko: "✨ AI 키워드 생성", en: "✨ Generate keywords", es: "✨ Generar palabras clave" },
  "lab.keywords.aiButtonBusy": { ko: "✨ 생성 중…", en: "✨ Generating…", es: "✨ Generando…" },
  "lab.keywords.placeholder": {
    ko: "키워드 입력 후 Enter",
    en: "Type a keyword, press Enter",
    es: "Escribe una palabra clave y pulsa Enter",
  },
  "lab.keywords.addAria": { ko: "키워드 추가", en: "Add keyword", es: "Añadir palabra clave" },
  "lab.keywords.removeAria": { ko: "{kw} 삭제", en: "Remove {kw}", es: "Eliminar {kw}" },
  "lab.keywords.tooLong": {
    ko: "키워드는 각 {max}자 이하여야 합니다.",
    en: "Each keyword must be {max} characters or fewer.",
    es: "Cada palabra clave debe tener {max} caracteres o menos.",
  },
  "lab.keywords.counter": {
    ko: "{count}/{max} · 최소 1개 (AI 실패 시 직접 입력 가능)",
    en: "{count}/{max} · at least 1 (type your own if AI fails)",
    es: "{count}/{max} · al menos 1 (escríbela tú si la IA falla)",
  },

  "lab.deadline.label": { ko: "Tournament Deadline", en: "Tournament Deadline", es: "Tournament Deadline" },
  "lab.deadline.preset": { ko: "{days}일 후", en: "in {days} days", es: "en {days} días" },
  "lab.deadline.dateAria": {
    ko: "Tournament Deadline 날짜",
    en: "Tournament Deadline date",
    es: "Fecha del Tournament Deadline",
  },
  "lab.deadline.missing": {
    ko: "Deadline 날짜를 선택해주세요.",
    en: "Please pick a Deadline date.",
    es: "Selecciona una fecha de Deadline.",
  },
  "lab.deadline.past": {
    ko: "Deadline은 미래 날짜여야 합니다.",
    en: "The Deadline must be a future date.",
    es: "El Deadline debe ser una fecha futura.",
  },

  // lab.fill.label/all/allBusy/hint 는 LAB-UX-1에서 삭제됐다 — 부품 버튼
  // "✨ AI 48명 전체"는 [🎬 동영상 생성]·[🖼 이미지 생성] 체인에 흡수됐다.
  // 이제 채우기에서 끝나지 않고 **그 칸들만** 소싱까지 이어간다(대표 스모크 ②).
  // 이름은 하는 일 기준이라 "영상까지"를 붙인다.
  // 이미지 대회는 lab.fill.blanksImage를 쓴다 — IMAGE-1 PR 2에서 이미지 자동 찾기가 들어와 이름을 대표 승인(2026-11-14 16:29)으로 바꿨다.
  "lab.fill.blanks": {
    ko: "빈칸 채우고 영상까지",
    en: "Fill blanks + find videos",
    es: "Rellenar vacíos + buscar videos",
  },
  // LAB-FIX-3b "빈칸 채우기" → IMAGE-1 PR 2 대표 승인 2026-11-14 16:29(문구 2번 · 이번에 채운 칸만 그림까지 찾는다).
  "lab.fill.blanksImage": {
    ko: "빈칸 채우고 이미지까지",
    en: "Fill blanks + find images",
    es: "Rellenar vacíos + buscar imágenes",
  },
  "lab.fill.hint": {
    ko: "✏️ 칸을 직접 클릭해 입력·수정할 수도 있어요",
    en: "✏️ You can also click a cell to type or edit it",
    es: "✏️ También puedes hacer clic en una celda para escribir o editar",
  },

  "lab.publish.ready": {
    ko: "토너먼트 생성 ({filled}/{total})",
    en: "Create Tournament ({filled}/{total})",
    es: "Crear Tournament ({filled}/{total})",
  },
  "lab.publish.busy": { ko: "저장 중…", en: "Saving…", es: "Guardando…" },
  // THUMB-1 대표 매치 패널 (원장 D-35 · D-56) — 문구 승인표 THUMB-1_PR1 대상.
  "lab.pair.kicker": { ko: "STEP 2 · 대표 매치", en: "STEP 2 · COVER MATCH", es: "PASO 2 · MATCH DE PORTADA" },
  "lab.pair.title": { ko: "대표 매치 고르기", en: "Choose the cover Match", es: "Elige el Match de portada" },
  "lab.pair.help": {
    ko: "아래 엔트리 칸에서 영상이 있는 엔트리를 누르면 A → B 순서로 들어갑니다. 세 번째부터는 A부터 다시 바뀝니다.",
    en: "Tap an entry with a video in the grid below to fill A, then B. A third tap starts over at A.",
    es: "Toca una entrada con vídeo en la cuadrícula de abajo para llenar A y luego B. El tercer toque vuelve a A.",
  },
  "lab.pair.slotEmpty": {
    ko: "엔트리 칸에서 누르세요",
    en: "Tap an entry in the grid",
    es: "Toca una entrada",
  },
  "lab.pair.entryFallback": { ko: "{n}번", en: "Entry {n}", es: "Entrada {n}" },
  "lab.pair.posLandscape": {
    ko: "{side} 위치 · 좌우 · 가로 영상",
    en: "{side} POSITION · LEFT–RIGHT · LANDSCAPE VIDEO",
    es: "POSICIÓN {side} · IZQ–DER · VÍDEO HORIZONTAL",
  },
  "lab.pair.posPortrait": {
    ko: "{side} 위치 · 위아래 · 세로 영상",
    en: "{side} POSITION · UP–DOWN · PORTRAIT VIDEO",
    es: "POSICIÓN {side} · ARRIBA–ABAJO · VÍDEO VERTICAL",
  },
  "lab.pair.lockNone": {
    ko: "A와 B를 모두 골라야 생성할 수 있습니다",
    en: "Choose both A and B to create",
    es: "Elige A y B para crear",
  },
  "lab.pair.lockOne": {
    ko: "{side}를 아직 고르지 않았습니다",
    en: "{side} is not chosen yet",
    es: "Falta elegir {side}",
  },
  "lab.pair.done": { ko: "대표 매치를 골랐습니다", en: "Cover Match chosen", es: "Match de portada elegido" },
  "lab.pair.pickAria": {
    ko: "{n}번을 대표 매치로 고르기",
    en: "Use entry {n} in the cover Match",
    es: "Usar la entrada {n} en el Match de portada",
  },
  "lab.pair.previewStatus": { ko: "초안", en: "Draft", es: "Borrador" },

  "lab.contestant.namePlaceholder": { ko: "#{n} 이름", en: "#{n} name", es: "#{n} nombre" },
  "lab.contestant.nameAria": { ko: "Contestant {n} 이름", en: "Contestant {n} name", es: "Contestant {n} nombre" },
  // 국가는 ISO 3166-1 alpha-2로 저장한다(PR-2). 자리표시자에 코드 예시를 박아
  // 운영자가 "대한민국"을 치지 않게 한다 — 화면은 보는 사람 언어로 펴 준다.
  "lab.contestant.nationality": { ko: "국가 KR", en: "Country KR", es: "País KR" },
  "lab.contestant.nationalityAria": {
    ko: "Contestant {n} 국가 코드",
    en: "Contestant {n} country code",
    es: "Código de país del Contestant {n}",
  },
  // PR-2: 포지션(직책) → 소속(그룹·팀·채널). 신규 필드다.
  "lab.contestant.affiliation": { ko: "소속", en: "Affiliation", es: "Grupo" },
  "lab.contestant.affiliationAria": {
    ko: "Contestant {n} 소속",
    en: "Contestant {n} affiliation",
    es: "Grupo del Contestant {n}",
  },
  "lab.contestant.keywordHint": { ko: "Claude 추천 검색어", en: "Claude-suggested search term", es: "Término de búsqueda sugerido por Claude" },
  "lab.contestant.clearAria": { ko: "Contestant {n} 지우기", en: "Clear Contestant {n}", es: "Vaciar Contestant {n}" },

  "lab.toast.keywordFail": {
    ko: "키워드 생성 실패. 직접 입력할 수 있어요.",
    en: "Keyword generation failed. You can type them by hand.",
    es: "Falló la generación de palabras clave. Puedes escribirlas a mano.",
  },
  "lab.toast.noBlanks": { ko: "빈칸이 없습니다.", en: "There are no blanks to fill.", es: "No hay celdas vacías." },
  "lab.toast.fillFail": {
    ko: "AI 추천 실패. 다시 시도하거나 직접 입력하세요.",
    en: "AI fill failed. Retry or fill by hand.",
    es: "Falló el relleno con IA. Reintenta o rellena a mano.",
  },
  "lab.toast.publishSuccess": { ko: "✓ 토너먼트 생성 완료", en: "✓ Tournament created", es: "✓ Tournament creado" },
  "lab.toast.publishFail": {
    ko: "저장 실패. 데이터는 그대로 유지됩니다. 다시 시도해주세요.",
    en: "Save failed. Your data is kept — please try again.",
    es: "Error al guardar. Tus datos se conservan — inténtalo de nuevo.",
  },

  // ── TournamentList ("내 Tournament") chrome — B-2 i18n (Tournament 제목 자체는
  // 사용자 콘텐츠라 원문 유지; status 'active'는 LANGUAGE.md 고정 용어라 미번역). ──
  "lab.list.title": { ko: "내 Tournament", en: "My Tournaments", es: "Mis Tournaments" },
  "lab.list.loading": { ko: "불러오는 중…", en: "Loading…", es: "Cargando…" },
  "lab.list.empty": {
    ko: "아직 생성된 Tournament가 없습니다. 위에서 첫 토너먼트를 만들어보세요.",
    en: "No Tournaments yet. Create your first one above.",
    es: "Aún no hay Tournaments. Crea el primero arriba.",
  },
  "lab.list.contestantsCount": { ko: "엔트리 {n}개", en: "{n} contestants", es: "{n} contestantes" },
  "lab.list.arenaLink": { ko: "Arena에서 보기 →", en: "View in Arena →", es: "Ver en Arena →" },
  "lab.list.delete": { ko: "삭제", en: "Delete", es: "Eliminar" },
  "lab.list.deleteConfirm": { ko: "삭제 확인", en: "Confirm delete", es: "Confirmar" },
  "lab.list.deleteCancel": { ko: "취소", en: "Cancel", es: "Cancelar" },
  "lab.list.deleteAria": { ko: "{title} 삭제", en: "Delete {title}", es: "Eliminar {title}" },
  "lab.list.toast.loadFail": {
    ko: "목록을 불러오지 못했어요.",
    en: "Couldn't load your Tournaments.",
    es: "No se pudo cargar tus Tournaments.",
  },
  "lab.list.toast.featuredFail": {
    ko: "featured 변경에 실패했어요.",
    en: "Couldn't change the featured Tournament.",
    es: "No se pudo cambiar el Tournament destacado.",
  },
  "lab.list.toast.deleteSuccess": { ko: "삭제되었어요.", en: "Deleted.", es: "Eliminado." },
  "lab.list.toast.deleteFail": {
    ko: "삭제에 실패했어요.",
    en: "Delete failed.",
    es: "No se pudo eliminar.",
  },
  // ARENA-2 PR 3 (원장 D-86) — 삭제(참여 0명만) · 조기 마감 · 숨김. 승인 2026-11-07 대표
  // (outputs/ARENA-2_PR3_문구승인표_2026-11-07.md ①~⑰).
  "lab.list.deleteNote": {
    ko: "이 Tournament와 딸린 기록을 모두 지워요. 되돌릴 수 없어요.",
    en: "This deletes the Tournament and all its records. It can't be undone.",
    es: "Se eliminarán el Tournament y todos sus registros. No se puede deshacer.",
  },
  "lab.list.toast.deleteHasFans": {
    ko: "그사이 참여한 팬이 생겨 지울 수 없어요. 조기 마감을 써 주세요.",
    en: "Fans have joined, so it can't be deleted. Use Close early instead.",
    es: "Ya hay fans participando, así que no se puede eliminar. Usa Cerrar antes.",
  },
  "lab.list.toast.deleteHasArticle": {
    ko: "이 Tournament를 다룬 발행 기사가 있어 지울 수 없어요. 기사를 먼저 내려 주세요.",
    en: "A published article covers this Tournament, so it can't be deleted. Unpublish the article first.",
    es: "Hay un artículo publicado sobre este Tournament, así que no se puede eliminar. Primero retira el artículo.",
  },
  "lab.list.closeEarly": { ko: "조기 마감", en: "Close early", es: "Cerrar antes" },
  "lab.list.closeEarlyNote": {
    ko: "마감 시각을 지금으로 당겨요. 진행 중인 팬은 끝까지 마칠 수 있고, 새로 시작할 수는 없어요. 되돌릴 수 없어요.",
    en: "This moves the deadline to now. Fans mid-run can finish, but no one can start a new run. It can't be undone.",
    es: "La fecha límite pasa a ahora. Los fans que ya empezaron pueden terminar, pero nadie puede empezar de nuevo. No se puede deshacer.",
  },
  "lab.list.closeEarlyConfirm": { ko: "조기 마감 확인", en: "Confirm close", es: "Confirmar cierre" },
  "lab.list.toast.closeEarlySuccess": { ko: "조기 마감했어요.", en: "Closed early.", es: "Cerrado antes de tiempo." },
  "lab.list.toast.closeEarlyFail": { ko: "조기 마감에 실패했어요.", en: "Couldn't close early.", es: "No se pudo cerrar." },
  "lab.list.hide": { ko: "숨기기", en: "Hide", es: "Ocultar" },
  "lab.list.hideNote": {
    ko: "이 Tournament를 모든 화면에서 숨겨요. 기록은 지우지 않고, 다시 보이게 할 수 있어요.",
    en: "This hides the Tournament everywhere. Records are kept, and you can show it again.",
    es: "El Tournament se ocultará en todas partes. Los registros se conservan y puedes volver a mostrarlo.",
  },
  "lab.list.hideConfirm": { ko: "숨기기 확인", en: "Confirm hide", es: "Confirmar" },
  "lab.list.unhide": { ko: "다시 보이기", en: "Show again", es: "Mostrar de nuevo" },
  "lab.list.toast.hidden": { ko: "숨겼어요.", en: "Hidden.", es: "Oculto." },
  "lab.list.toast.unhidden": { ko: "다시 보이게 했어요.", en: "Visible again.", es: "Visible de nuevo." },
  "lab.list.toast.hideFail": { ko: "바꾸지 못했어요.", en: "Couldn't update.", es: "No se pudo actualizar." },
  "lab.list.badge.closedEarly": { ko: "조기 마감", en: "Closed early", es: "Cerrado antes" },
  "lab.list.badge.hidden": { ko: "숨김", en: "Hidden", es: "Oculto" },

  "lab.list.videoAlert": {
    ko: "영상 {n}개 재생 불가",
    en: "{n} videos cannot play",
    es: "{n} videos no se reproducen",
  },
  // THUMB-1 PR 2 (킥 §4 ㉣) — 고른 대표 매치(A·B)의 그림이 안 뜬다. 피치 카드는 앞 번호로 대체 중.
  "lab.list.coverBroken": {
    ko: "대표 매치 그림 깨짐",
    en: "Cover Match image broken",
    es: "Imagen del Match de portada rota",
  },

  // ── NAME-I18N-1 PR 2 — 발행 뒤 엔트리 이름 en·es 고치기 (원장 D-61 · 대표 2026-10-24 A안) ──
  "lab.names.open": { ko: "이름 언어", en: "Name languages", es: "Idiomas del nombre" },
  "lab.names.close": { ko: "닫기", en: "Close", es: "Cerrar" },
  "lab.names.title": {
    ko: "엔트리 이름 — 영어 · 스페인어",
    en: "Contestant names — English · Spanish",
    es: "Nombres de los contestantes — inglés · español",
  },
  "lab.names.hint": {
    ko: "영어 칸이 빈 이름은 화면에 한글로 보여요. 맨 위에 모아 두었어요. 스페인어 칸을 비우면 영어 이름을 그대로 써요.",
    en: "Names with an empty English field show in Korean. They are listed first. Leave Spanish empty to reuse the English name.",
    es: "Los nombres sin inglés se muestran en coreano. Aparecen primero. Deja el español vacío para usar el nombre en inglés.",
  },
  "lab.names.flag": { ko: "먼저 볼 이름", en: "Check first", es: "Revisar primero" },
  "lab.names.colKo": { ko: "한글", en: "Korean", es: "Coreano" },
  "lab.names.colEn": { ko: "영어", en: "English", es: "Inglés" },
  "lab.names.colEs": { ko: "스페인어", en: "Spanish", es: "Español" },
  "lab.names.enAria": { ko: "{name} 영어 이름", en: "English name for {name}", es: "Nombre en inglés de {name}" },
  "lab.names.esAria": { ko: "{name} 스페인어 이름", en: "Spanish name for {name}", es: "Nombre en español de {name}" },
  "lab.names.save": { ko: "이름 저장", en: "Save names", es: "Guardar nombres" },
  "lab.names.toast.saved": {
    ko: "이름을 저장했어요. 차트에는 다음 발표 때 반영돼요.",
    en: "Names saved. The chart shows them from its next update.",
    es: "Nombres guardados. El chart los mostrará en su próxima actualización.",
  },
  "lab.names.toast.saveFail": {
    ko: "이름을 저장하지 못했어요.",
    en: "Couldn't save the names.",
    es: "No se pudieron guardar los nombres.",
  },
  "lab.names.toast.loadFail": {
    ko: "이름을 불러오지 못했어요.",
    en: "Couldn't load the names.",
    es: "No se pudieron cargar los nombres.",
  },
  "lab.names.toast.hangul": {
    ko: "영어·스페인어 칸에는 한글을 쓸 수 없어요.",
    en: "English and Spanish fields can't contain Korean.",
    es: "Los campos de inglés y español no pueden llevar coreano.",
  },
  "lab.names.toast.nothing": { ko: "바뀐 이름이 없어요.", en: "No names changed.", es: "No hay nombres cambiados." },

  // ── LAB-EV-1 유튜브 임베드 검수기 (어드민 전용 · ADR-EV-7) ──────────────
  // 개명 (LAB-UX-1 목업 v2 ⑤): 버튼명은 "무엇인가"가 아니라 "하는 일"이다.
  // "유튜브 검수기"는 도구 이름이라 운영자가 언제 쓰는지 알 수 없었다.
  "lab.embed.open": {
    ko: "링크 직접 붙여넣기",
    en: "Paste links yourself",
    es: "Pegar enlaces manualmente",
  },
  "lab.embed.title": {
    ko: "유튜브 임베드 검수기",
    en: "YouTube embed inspector",
    es: "Inspector de embeds de YouTube",
  },
  // ③ — 이제 "어디에 들어가는지"와 "이름까지 채운다"가 문구에 있어야 한다.
  // 예전 문구는 슬롯 01부터 덮어쓴다는 사실을 숨기고 있었다.
  // LAB-FIX-4 §5 15번 — 제목에서 읽는 기준이 "AI에게 알려 줄 내용"이 됐다(대표 승인 2026-11-19).
  "lab.embed.subtitle": {
    ko: "줄당 링크 1개. 빈칸에만 순서대로 들어가고, \"AI에게 알려 줄 내용\"에 맞춰 제목에서 엔트리를 읽어 함께 채웁니다.",
    en: "One link per line. Links go into empty slots in order, and entries are read from the titles following \"What to tell the AI\".",
    es: "Un enlace por línea. Se colocan en orden solo en las casillas vacías, y las entradas se leen de los títulos según \"Qué decirle a la IA\".",
  },
  "lab.embed.blanksLeft": {
    ko: "빈칸 {n}개",
    en: "{n} empty slots",
    es: "{n} casillas vacías",
  },
  "lab.embed.overflow": {
    ko: "빈칸보다 링크가 {n}개 많아요 — 남는 링크는 넣지 않습니다 (채워진 칸은 건드리지 않아요)",
    en: "{n} more links than empty slots — the extras are skipped (filled slots are never overwritten)",
    es: "Hay {n} enlaces más que casillas vacías — los sobrantes se omiten (las casillas llenas no se tocan)",
  },
  "lab.embed.sizeTab": { ko: "{n}강", en: "{n} slots", es: "{n} espacios" },
  "lab.embed.sizeAria": {
    ko: "브래킷 규모 {n}",
    en: "Bracket size {n}",
    es: "Tamaño de bracket {n}",
  },
  "lab.embed.placeholder": {
    ko: "https://www.youtube.com/watch?v=…\nhttps://youtu.be/…?t=90\n(줄당 1개, 최대 {n}개)",
    en: "https://www.youtube.com/watch?v=…\nhttps://youtu.be/…?t=90\n(one per line, up to {n})",
    es: "https://www.youtube.com/watch?v=…\nhttps://youtu.be/…?t=90\n(uno por línea, hasta {n})",
  },
  "lab.embed.validate": {
    ko: "검수 및 자동 채우기",
    en: "Inspect & auto-fill",
    es: "Inspeccionar y rellenar",
  },
  "lab.embed.validating": { ko: "검수 중…", en: "Inspecting…", es: "Inspeccionando…" },
  "lab.embed.close": { ko: "닫기", en: "Close", es: "Cerrar" },
  "lab.embed.counter": {
    ko: "{parsed}/{limit}줄 · 문제 {failed}줄",
    en: "{parsed}/{limit} lines · {failed} with problems",
    es: "{parsed}/{limit} líneas · {failed} con problemas",
  },
  "lab.embed.empty": {
    ko: "링크를 한 줄에 하나씩 붙여넣으세요.",
    en: "Paste one link per line.",
    es: "Pega un enlace por línea.",
  },
  "lab.embed.rowLabel": { ko: "{n}번 링크", en: "Link {n}", es: "Enlace {n}" },
  "lab.embed.slotLabel": { ko: "슬롯 {n}", en: "Slot {n}", es: "Espacio {n}" },
  "lab.embed.status.pass": { ko: "통과", en: "Pass", es: "Válido" },
  "lab.embed.status.warn": { ko: "경고", en: "Warning", es: "Aviso" },
  "lab.embed.status.blocked": { ko: "차단", en: "Blocked", es: "Bloqueado" },
  "lab.embed.reason.notFound": {
    ko: "존재하지 않는 영상 · 교체 필요",
    en: "Video does not exist · replace it",
    es: "El video no existe · reemplázalo",
  },
  "lab.embed.reason.notEmbeddable": {
    ko: "외부 재생 불가 · 교체 필요",
    en: "Embedding disabled by the owner · replace it",
    es: "El propietario desactivó el embed · reemplázalo",
  },
  "lab.embed.reason.private": {
    ko: "비공개 영상 · 교체 필요",
    en: "Private video · replace it",
    es: "Video privado · reemplázalo",
  },
  "lab.embed.reason.regionBlocked": {
    ko: "지역 차단: {countries}",
    en: "Blocked in: {countries}",
    es: "Bloqueado en: {countries}",
  },
  "lab.embed.reason.regionLimited": {
    ko: "허용 지역만: {countries}",
    en: "Allowed only in: {countries}",
    es: "Permitido solo en: {countries}",
  },
  "lab.embed.reason.ageRestricted": {
    ko: "연령제한 · 임베드에서 막힐 수 있어 교체 권장",
    en: "Age-restricted · may not play embedded, replacing is safer",
    es: "Restringido por edad · puede no reproducirse incrustado",
  },
  "lab.embed.reason.live": {
    ko: "라이브 스트림 · 루프에 맞지 않음",
    en: "Live stream · not suitable for a loop",
    es: "Transmisión en vivo · no sirve para un bucle",
  },
  "lab.embed.reason.tooShort": {
    ko: "15초보다 짧은 영상",
    en: "Shorter than 15 seconds",
    es: "Dura menos de 15 segundos",
  },
  "lab.embed.reason.duplicate": {
    ko: "{n}번 링크와 중복",
    en: "Duplicate of link {n}",
    es: "Duplicado del enlace {n}",
  },
  "lab.embed.reason.overLimit": {
    ko: "정원 {limit}개를 넘었습니다",
    en: "Beyond the {limit}-link limit",
    es: "Supera el límite de {limit}",
  },
  "lab.embed.reason.notYouTube": {
    ko: "유튜브 링크가 아닙니다",
    en: "Not a YouTube link",
    es: "No es un enlace de YouTube",
  },
  "lab.embed.reason.noVideoId": {
    ko: "영상 ID를 찾을 수 없습니다 (채널·재생목록 링크?)",
    en: "No video id found (channel or playlist link?)",
    es: "No se encontró el id del video (¿canal o lista?)",
  },
  "lab.embed.reason.notALink": {
    ko: "링크가 아닙니다",
    en: "Not a link",
    es: "No es un enlace",
  },
  "lab.embed.applied": {
    ko: "✓ {n}개 슬롯에 영상을 넣었어요.",
    en: "✓ Video added to {n} slots.",
    es: "✓ Video añadido a {n} espacios.",
  },
  // 이름을 확신 못 한 칸은 실패가 아니라 **정상 출력**이다 — 지어내지 않았다는 뜻.
  // 그래서 "실패 n"이 아니라 "손볼 칸 n"으로 적는다.
  // 추출만 실패했을 때. "검수에 실패했어요"를 띄우면 영상이 안 들어간 줄 안다 —
  // 실제로는 들어가 있고, 이름만 못 읽은 것이다.
  "lab.embed.error.extract": {
    ko: "영상은 넣었지만 제목에서 이름을 읽지 못했어요. 그 칸들은 직접 채워주세요.",
    en: "Videos were added, but the names could not be read from the titles. Fill those slots yourself.",
    es: "Se añadieron los videos, pero no se pudo leer el nombre del título. Rellena esas casillas a mano.",
  },
  "lab.embed.appliedWithNames": {
    ko: "✓ {n}칸에 영상을 넣었어요 · 이름까지 채운 칸 {named} · 손볼 칸 {manual}",
    en: "✓ Video added to {n} slots · {named} named · {manual} need a look",
    es: "✓ Video en {n} casillas · {named} con nombre · {manual} por revisar",
  },
  "lab.embed.error.permission": {
    ko: "검수기는 운영자 전용입니다.",
    en: "The inspector is operator-only.",
    es: "El inspector es solo para operadores.",
  },
  "lab.embed.error.quota": {
    ko: "유튜브 API 하루 한도를 모두 썼어요. 잠시 후 나눠서 다시 시도해주세요.",
    en: "The YouTube API daily quota is used up. Try again later in smaller batches.",
    es: "Se agotó la cuota diaria de la API de YouTube. Inténtalo más tarde por lotes.",
  },
  "lab.embed.error.dailyCap": {
    ko: "오늘 쓸 수 있는 AI 호출을 다 썼습니다. 한국시간 자정에 초기화됩니다.",
    en: "Today's AI call allowance is used up. It resets at midnight KST.",
    es: "Se agotaron las llamadas de IA de hoy. Se reinicia a medianoche KST.",
  },
  "lab.embed.error.failed": {
    ko: "검수에 실패했어요. 다시 시도해주세요.",
    en: "Inspection failed. Please try again.",
    es: "La inspección falló. Inténtalo de nuevo.",
  },
  "lab.embed.tuner.open": { ko: "🎬 영상", en: "🎬 Video", es: "🎬 Video" },
  "lab.embed.tuner.title": {
    ko: "슬롯 {n} · 영상 미세조정",
    en: "Slot {n} · fine-tune the loop",
    es: "Espacio {n} · ajustar el bucle",
  },
  "lab.embed.tuner.loop": {
    ko: "{start}초 ~ {end}초 · 무음 루프",
    en: "{start}s – {end}s · silent loop",
    es: "{start}s – {end}s · bucle silencioso",
  },
  "lab.embed.tuner.start": { ko: "시작점", en: "Start", es: "Inicio" },
  "lab.embed.tuner.back": { ko: "−1초", en: "−1s", es: "−1s" },
  "lab.embed.tuner.forward": { ko: "+1초", en: "+1s", es: "+1s" },
  "lab.embed.tuner.openOriginal": {
    ko: "원본 열기 ↗",
    en: "Open original ↗",
    es: "Abrir original ↗",
  },
  "lab.embed.tuner.hint": {
    ko: "원본의 '가장 많이 다시 본 구간' 그래프를 눈으로 확인하고 시작점을 정하세요.",
    en: "Check the original's most-replayed graph by eye, then set the start point.",
    es: "Mira el gráfico de lo más repetido en el original y fija el inicio.",
  },
  "lab.embed.tuner.suggest": {
    ko: "✨ 킬링파트 추천",
    en: "✨ Suggest the hook",
    es: "✨ Sugerir el momento clave",
  },
  "lab.embed.tuner.suggesting": { ko: "추천 받는 중…", en: "Suggesting…", es: "Sugiriendo…" },
  "lab.embed.tuner.source.comments": {
    ko: "댓글 {n}개",
    en: "{n} comments",
    es: "{n} comentarios",
  },
  "lab.embed.tuner.source.chapters": { ko: "챕터", en: "Chapter", es: "Capítulo" },
  "lab.embed.tuner.source.heuristic": { ko: "기본값", en: "Default", es: "Predeterminado" },
  "lab.embed.tuner.commentsOff": {
    ko: "댓글이 꺼진 영상이라 챕터·기본값으로 추천했어요.",
    en: "Comments are off, so the suggestion comes from chapters or the default.",
    es: "Los comentarios están desactivados: la sugerencia viene de capítulos o del valor por defecto.",
  },
  "lab.embed.tuner.remove": { ko: "영상 빼기", en: "Remove video", es: "Quitar video" },
  "lab.embed.tuner.done": { ko: "완료", en: "Done", es: "Hecho" },
  // ARENA-1 PR 2b — 선택 확정 연출 (디자인 10~14 · 27). 2026-09-23 대표 승인.
  // ── IMAGE-1 PR 1 (원장 D-77) — 지시서 6절 승인표 33줄(2026-11-08 14:45 대표 승인) 글자 그대로.
  //    30·32번은 한 줄에 두 부품이라 둘로 나눴다. 시험: lib/__tests__/i18n/image1Copy.test.ts
  // 1
  "lab.image.addFiles": { ko: "이미지 파일 넣기", en: "Add image files", es: "Añadir archivos de imagen" },
  // 2
  "lab.image.chipFile": { ko: "이미지 파일", en: "Image file", es: "Archivo de imagen" }, // LAB-FIX-3 승인표 v3 6번
  // 3
  "lab.image.chipUrl": { ko: "이미지", en: "Image", es: "Imagen" }, // LAB-FIX-3 승인표 v3 4번
  // 4 [그림 지우기] — LAB-FIX-3(D-89)에서 삭제: 켜진 [이미지]가 그 일을 한다.
  // 5
  "lab.image.badge": { ko: "그림", en: "Image", es: "Imagen" },
  // ── IMAGE-1 PR 3 (원장 D-77 · D-92 · D-93) — 지시서 2-D 승인표(2026-11-16 00:01 대표 "승인!") 글자 그대로.
  //    시험: lib/__tests__/i18n/image1Pr3Copy.test.ts · 버튼 [취소] = lab.list.deleteCancel · [닫기] = lab.embed.close
  // 가. 그림 확인 창 1~5
  "lab.imageCheck.title": { ko: "슬롯 {n} · 그림 확인", en: "Slot {n} · check the image", es: "Espacio {n} · revisar la imagen" },
  "lab.imageCheck.hint": { ko: "출처 페이지에서 엔트리가 맞는지 확인하세요.", en: "Check on the source page that this is the right entry.", es: "Comprueba en la página de origen que es la entrada correcta." },
  "lab.imageCheck.openPage": { ko: "출처 페이지 열기 ↗", en: "Open source page ↗", es: "Abrir página de origen ↗" },
  "lab.imageCheck.openOriginal": { ko: "원본 그림 열기 ↗", en: "Open original image ↗", es: "Abrir imagen original ↗" },
  "lab.imageCheck.open": { ko: "그림 확인 창 열기", en: "Open image check", es: "Abrir revisión de imagen" },
  // 나. 내리기 — 이미지 대회 6~17 (9 · 10 · 11 · 15 는 영상 대회와 공통)
  "lab.takedown.image.button": { ko: "그림 내리기", en: "Take down images", es: "Retirar imágenes" },
  "lab.takedown.image.title": { ko: "그림 내리기 · {대회 제목}", en: "Take down images · {title}", es: "Retirar imágenes · {title}" },
  "lab.takedown.image.note": {
    ko: "내릴 엔트리를 고르세요. 1분 안에 매치 무대 · 피치 표지 · 차트 · 크라운 카드에서 그림이 사라지고 이름 첫 글자만 남습니다. 되돌릴 수 없어요.",
    en: "Choose the entry to take down. Within a minute its image disappears from the match stage, the Pitch cover, the chart and Crown Cards, leaving only the initial. This can't be undone.",
    es: "Elige la entrada que quieres retirar. En un minuto su imagen desaparece del escenario, la portada de The Pitch, el chart y las Crown Cards, y solo queda la inicial. No se puede deshacer.",
  },
  "lab.takedown.row": { ko: "내리기", en: "Take down", es: "Retirar" },
  "lab.takedown.reasonPlaceholder": { ko: "사유 (예: 소속사 요청 · policy@ 11/27 접수)", en: "Reason (e.g. agency request · received at policy@ on Nov 27)", es: "Motivo (p. ej., solicitud de la agencia · recibida en policy@ el 27 nov)" },
  "lab.takedown.reasonRequired": { ko: "간단하게 사유를 적어 주세요.", en: "Please enter a brief reason.", es: "Escribe un motivo breve." },
  "lab.takedown.image.confirm": { ko: "‘{이름}’의 그림을 내릴까요? 되돌릴 수 없어요.", en: "Take down the image of “{name}”? This can't be undone.", es: "¿Retirar la imagen de «{name}»? No se puede deshacer." },
  "lab.takedown.image.run": { ko: "그림 내리기", en: "Take down image", es: "Retirar imagen" },
  "lab.takedown.image.done": { ko: "✓ ‘{이름}’의 그림을 내렸어요 · 크라운 카드 {n}장을 다시 굽고 있어요", en: "✓ Took down the image of “{name}” · re-rendering {n} Crown Cards", es: "✓ Imagen de «{name}» retirada · regenerando {n} Crown Cards" },
  "lab.takedown.rowDone": { ko: "내림 · {날짜} · {사유}", en: "Taken down · {date} · {reason}", es: "Retirada · {date} · {reason}" },
  "lab.takedown.image.fail": { ko: "그림을 내리지 못했어요. 다시 시도해 주세요.", en: "Couldn't take the image down. Please try again.", es: "No se pudo retirar la imagen. Inténtalo de nuevo." },
  "lab.takedown.image.empty": { ko: "이 대회에는 내릴 그림이 없어요.", en: "This tournament has no images to take down.", es: "Este torneo no tiene imágenes que retirar." },
  // ENTRY-VIDEO-1 — [영상 바꾸기] 승인 문구 6개(대표 2026-12-15 21:22). 관리자 화면 한국어 전용 — en · es 도 같은 한국어.
  "lab.videoChange.button": { ko: "영상 바꾸기", en: "영상 바꾸기", es: "영상 바꾸기" },
  "lab.videoChange.urlLabel": { ko: "새 유튜브 영상 주소", en: "새 유튜브 영상 주소", es: "새 유튜브 영상 주소" },
  "lab.videoChange.reasonLabel": { ko: "바꾸는 사유 (필수)", en: "바꾸는 사유 (필수)", es: "바꾸는 사유 (필수)" },
  "lab.videoChange.blocked": {
    ko: "이 영상은 사이트 안에서 재생할 수 없어요. 다른 영상을 넣어 주세요.",
    en: "이 영상은 사이트 안에서 재생할 수 없어요. 다른 영상을 넣어 주세요.",
    es: "이 영상은 사이트 안에서 재생할 수 없어요. 다른 영상을 넣어 주세요.",
  },
  "lab.videoChange.save": { ko: "이 영상으로 저장", en: "이 영상으로 저장", es: "이 영상으로 저장" },
  "lab.videoChange.done": {
    ko: "영상을 바꿨어요. 기록과 순위는 그대로예요.",
    en: "영상을 바꿨어요. 기록과 순위는 그대로예요.",
    es: "영상을 바꿨어요. 기록과 순위는 그대로예요.",
  },
  // 나-2. 내리기 — 영상 대회 6영~17영
  "lab.takedown.video.button": { ko: "영상 내리기", en: "Take down videos", es: "Retirar videos" },
  "lab.takedown.video.title": { ko: "영상 내리기 · {대회 제목}", en: "Take down videos · {title}", es: "Retirar videos · {title}" },
  "lab.takedown.video.note": {
    ko: "내릴 엔트리를 고르세요. 1분 안에 매치 무대의 영상과 피치 표지 · 차트 · 크라운 카드의 썸네일이 사라지고 이름 첫 글자만 남습니다. 되돌릴 수 없어요.",
    en: "Choose the entry to take down. Within a minute its video disappears from the match stage and its thumbnail from the Pitch cover, the chart and Crown Cards, leaving only the initial. This can't be undone.",
    es: "Elige la entrada que quieres retirar. En un minuto su video desaparece del escenario y su miniatura de la portada de The Pitch, el chart y las Crown Cards, y solo queda la inicial. No se puede deshacer.",
  },
  "lab.takedown.video.confirm": { ko: "‘{이름}’의 영상을 내릴까요? 되돌릴 수 없어요.", en: "Take down the video of “{name}”? This can't be undone.", es: "¿Retirar el video de «{name}»? No se puede deshacer." },
  "lab.takedown.video.run": { ko: "영상 내리기", en: "Take down video", es: "Retirar video" },
  "lab.takedown.video.done": { ko: "✓ ‘{이름}’의 영상을 내렸어요 · 크라운 카드 {n}장을 다시 굽고 있어요", en: "✓ Took down the video of “{name}” · re-rendering {n} Crown Cards", es: "✓ Video de «{name}» retirado · regenerando {n} Crown Cards" },
  "lab.takedown.video.fail": { ko: "영상을 내리지 못했어요. 다시 시도해 주세요.", en: "Couldn't take the video down. Please try again.", es: "No se pudo retirar el video. Inténtalo de nuevo." },
  "lab.takedown.video.empty": { ko: "이 대회에는 내릴 영상이 없어요.", en: "This tournament has no videos to take down.", es: "Este torneo no tiene videos que retirar." },
  // 6
  "lab.manual.button": { ko: "만들기 매뉴얼", en: "Creation Manual", es: "Manual de creación" },
  // 7
  "lab.image.fail.fetchFailed": { ko: "주소에서 그림을 받지 못했어요", en: "Couldn't fetch an image from that address", es: "No se pudo obtener la imagen de esa dirección" },
  // 8
  "lab.image.fail.notImage": { ko: "그림 파일이 아니에요", en: "That isn't an image file", es: "No es un archivo de imagen" },
  // 9
  "lab.image.fail.tooLarge": { ko: "10MB를 넘어요", en: "Larger than 10 MB", es: "Supera los 10 MB" },
  // 10
  "lab.image.fail.tooSmall": { ko: "세로 400px보다 작아요", en: "Shorter than 400 px", es: "Menos de 400 px de alto" },
  // IMAGE-1 PR 2 — 대표 승인 2026-11-14 16:29 "승인!"(문구 5~14번 · 글자 그대로).
  "lab.image.refresh": { ko: "새 이미지 찾기", en: "Find another image", es: "Buscar otra imagen" },
  "lab.image.notFound": {
    ko: "세로 400px 이상인 그림을 찾지 못했어요",
    en: "No image 400 px tall or more was found",
    es: "No se encontró ninguna imagen de 400 px de alto o más",
  },
  "lab.image.findOnly": { ko: "이미지만 찾기", en: "Find images only", es: "Buscar solo imágenes" },
  "lab.image.findOnlyHint": {
    ko: "이름은 그대로 두고, 그림이 없는 칸만 찾아요",
    en: "Keeps the names and searches only slots without an image",
    es: "Mantiene los nombres y busca solo en las casillas sin imagen",
  },
  "lab.image.pasteLinks": { ko: "이미지 주소 한꺼번에 넣기", en: "Paste image links", es: "Pegar enlaces de imagen" },
  "lab.image.pasteHint": {
    ko: "한 줄에 주소 하나씩, 칸 순서대로 붙여 넣으세요(최대 48줄). 그림이 없는 칸부터 채워요.",
    en: "One link per line, in slot order (up to 48). Slots without an image are filled first.",
    es: "Un enlace por línea, en el orden de las casillas (máx. 48). Primero se rellenan las casillas sin imagen.",
  },
  "lab.image.pasteSubmit": { ko: "칸에 넣기", en: "Add to slots", es: "Añadir a las casillas" },
  // 승인표 ko 는 "{n}번째 줄: {이유}" — 자리표시자 이름만 세 언어를 {reason} 으로 맞췄다(보이는 글자는 같다).
  "lab.image.pasteLineFail": { ko: "{n}번째 줄: {reason}", en: "Line {n}: {reason}", es: "Línea {n}: {reason}" },
  "lab.image.noKey": {
    ko: "이미지 검색 키가 없어 그림을 넣지 못해요.",
    en: "No image search key, so images can't be added.",
    es: "No hay clave de búsqueda de imágenes, así que no se pueden añadir imágenes.",
  },
  "lab.image.limit": {
    ko: "이미지 검색 한도입니다. 남은 칸은 수동으로 넣어 주세요.",
    en: "Image search limit reached. Please add the rest manually.",
    es: "Se alcanzó el límite de búsqueda de imágenes. Añade el resto manualmente.",
  },
  // 15·16 — 대표 승인 2026-11-14("검색 실패 알림" 답 · 글자 그대로). 가르는 기준 = lib/lab/imageSourcing.ts imageSearchFailureKind.
  // 15 화면의 요청이 서버에 닿지 못함(네트워크 오류)
  "lab.image.networkFail": {
    ko: "네트워크가 끊겨 이미지 검색에 실패했어요. 다시 시도하거나, 그림을 수동으로 넣어 주세요.",
    en: "Image search failed because the network was disconnected. Try again, or add the images manually.",
    es: "La búsqueda de imágenes falló porque se perdió la conexión. Inténtalo de nuevo o añade las imágenes manualmente.",
  },
  // 16 서버까지 닿았으나 우리 함수 또는 Brave 가 오류(한도 402/429 는 14번 그대로)
  "lab.image.serverFail": {
    ko: "서버에 문제가 생겨 이미지 검색에 실패했어요. 다시 시도하거나, 그림을 수동으로 넣어 주세요.",
    en: "Image search failed due to a server problem. Try again, or add the images manually.",
    es: "La búsqueda de imágenes falló por un problema del servidor. Inténtalo de nuevo o añade las imágenes manualmente.",
  },
  // 11
  "lab.manual.title": { ko: "대회 만들기 — 이렇게 진행하세요", en: "Creating a tournament — step by step", es: "Crear un torneo — paso a paso" },
  // 12
  "lab.manual.step1": { ko: "대회 정하기 — 제목·설명·카테고리·마감일, 엔트리 단위(개인/팀)", en: "Set up the tournament — title, description, category, deadline, entry unit (solo/team)", es: "Define el torneo — título, descripción, categoría, fecha límite, unidad de entrada (individual/equipo)" },
  // 13
  "lab.manual.step2": { ko: "엔트리 48개 채우기 — [동영상 생성] 또는 [이미지 생성]으로 한 번에, 또는 칸마다 직접", en: "Fill 48 entries — all at once with [Generate videos] or [Generate images], or slot by slot", es: "Completa 48 entradas — de una vez con [Generar videos] o [Generar imágenes], o casilla por casilla" },
  // 14
  "lab.manual.step3": { ko: "칸마다 확인하기 — 아래 \"꼭 지킬 것\"을 보며 배지가 뜬 칸부터 고칩니다", en: "Check every slot — start with flagged slots, using \"Must-dos\" below", es: "Revisa cada casilla — empieza por las marcadas, siguiendo \"Imprescindibles\"" },
  // 15
  "lab.manual.step4": { ko: "대표 매치 고르기 — 대회 표지에 나란히 보일 엔트리 A·B", en: "Pick the cover match — entries A and B shown on the cover", es: "Elige el enfrentamiento de portada — entradas A y B" },
  // 16
  "lab.manual.step5": { ko: "[토너먼트 생성] — 마지막 확인창의 세 칸을 체크하면 발행됩니다", en: "[Create tournament] — tick the three boxes in the final check to publish", es: "[Crear torneo] — marca las tres casillas de la comprobación final para publicar" },
  // 17
  "lab.manual.mustTitle": { ko: "꼭 지킬 것", en: "Must-dos", es: "Imprescindibles" },
  // 18
  "lab.manual.must1": { ko: "엔트리와 영상·그림이 같은지 — 썸네일 속 엔트리가 그 칸의 이름과 맞는지", en: "Entry matches its video/image — the thumbnail shows the entry named in that slot", es: "La entrada coincide con su video/imagen — la miniatura muestra la entrada nombrada" },
  // 19
  "lab.manual.must2": { ko: "영상 제목·채널에 엔트리 이름이나 그룹 이름이 있는지. 공식 채널이면 더 좋습니다", en: "Video title or channel includes the entry or group name — official channels are best", es: "El título o canal del video incluye el nombre de la entrada o del grupo — mejor si es oficial" },
  // 20
  "lab.manual.must3": { ko: "경고 배지가 남은 칸이 없는지 — 불일치·중복 의심·실존 의심·수동 필요", en: "No warning badges left — mismatch, possible duplicate, unverified, needs manual check", es: "Sin insignias de aviso — discrepancia, posible duplicado, sin verificar, revisión manual" },
  // 21
  "lab.manual.must4": { ko: "같은 엔트리를 두 번 넣지 않기", en: "Never add the same entry twice", es: "No añadas la misma entrada dos veces" },
  // 22
  "lab.manual.must5": { ko: "대표 매치 A·B 영상은 끝까지 보고 고르기 — 가장 많이 보이는 칸입니다", en: "Watch cover match videos A and B to the end — they're seen the most", es: "Mira los videos A y B de portada hasta el final — son los más vistos" },
  // 23
  "lab.manual.must6": { ko: "팀 대회는 멤버 한 사람 직캠이 아니라 팀 무대 영상으로", en: "Team tournaments use full-team stage videos, not single-member fancams", es: "En torneos de equipo usa videos del escenario completo, no fancams de un miembro" },
  // 24
  "lab.manual.must7": { ko: "커뮤니티 규칙 — 혐오·차별, 성적인 내용, 미성년자를 성적으로 다루는 내용은 만들 수 없습니다. 당사자나 대리인이 요청하면 그림·영상이 내려질 수 있습니다", en: "Community rules — no hate, discrimination, sexual content, or sexualization of minors. Images and videos may be taken down at the request of the person or their representative", es: "Normas de la comunidad — sin odio, discriminación, contenido sexual ni sexualización de menores. Las imágenes y videos pueden retirarse a petición del interesado o su representante" },
  // 25
  "lab.confirm.title": { ko: "발행 전 마지막 확인", en: "Final check before publishing", es: "Comprobación final antes de publicar" },
  // 26
  "lab.confirm.warn": { ko: "이름과 영상이 다를 수 있는 칸 {n}개 — {번호} (눌러서 이동)", en: "{n} slots where name and video may not match — {numbers} (tap to go)", es: "{n} casillas donde nombre y video podrían no coincidir — {números} (toca para ir)" },
  // 27
  "lab.confirm.check1": { ko: "48칸 썸네일이 각 칸의 엔트리와 맞는지 확인했다", en: "I checked that all 48 thumbnails match their entries", es: "Comprobé que las 48 miniaturas coinciden con sus entradas" },
  // 28
  "lab.confirm.check2": { ko: "대표 매치 A·B 영상을 끝까지 확인했다", en: "I watched cover match videos A and B to the end", es: "Vi los videos A y B de portada hasta el final" },
  // 29
  "lab.confirm.check3": { ko: "경고 배지가 남은 칸이 없다", en: "No warning badges remain", es: "No quedan insignias de aviso" },
  // 30
  "lab.confirm.back": { ko: "돌아가서 고치기", en: "Go back and fix", es: "Volver y corregir" },
  "lab.confirm.publish": { ko: "발행하기", en: "Publish", es: "Publicar" },
  // 31
  "lab.confirm.manualAgain": { ko: "만들기 매뉴얼 다시 보기", en: "View the creation manual again", es: "Ver de nuevo el manual de creación" },
  // 32
  "lab.badge.nameVideo": { ko: "이름↔영상 불일치", en: "Name ≠ video", es: "Nombre ≠ video" },
  "lab.badge.nameVideoDesc": { ko: "영상 제목·채널에 이 엔트리 이름이 없어요", en: "the entry name isn't in the video title or channel", es: "el nombre de la entrada no está en el título ni el canal" },
  // ENTRY-NAME 화면 PR A — 공식 이름 찾기 문구 8줄(대표 승인 2026-12-21 · 원장 D-170 · 글자 그대로).
  "lab.officialName.check": { ko: "이름 확인 필요", en: "Check name", es: "Revisar nombre" },
  "lab.officialName.checkDesc": { ko: "공식 이름을 찾지 못했거나, 찾은 이름이 영상 · 검색어 속 사람과 달라요.", en: "We couldn't find the official name, or it doesn't match the person in the video or search term.", es: "No encontramos el nombre oficial o no coincide con la persona del video o del término de búsqueda." },
  "lab.officialName.renamed": { ko: "공식 이름으로 바꿈", en: "Set to official name", es: "Cambiado al nombre oficial" },
  "lab.officialName.renamedDesc": { ko: "AI가 쓴 이름: {name}", en: "Name written by AI: {name}", es: "Nombre escrito por la IA: {name}" },
  "lab.officialName.progress": { ko: "공식 이름 찾는 중… ({n}/{total})", en: "Finding official names… ({n}/{total})", es: "Buscando nombres oficiales… ({n}/{total})" },
  "lab.officialName.done": { ko: "공식 이름 {n}개 찾음 · 확인 필요 {m}개", en: "{n} official names found · {m} to check", es: "{n} nombres oficiales encontrados · {m} por revisar" },
  "lab.officialName.budgetReached": { ko: "이번 달 이름 검색비 한도({amount}달러)에 닿아 이름 찾기를 멈췄습니다. 다음 달 1일에 다시 켜집니다.", en: "Name search stopped: this month's budget (${amount}) has been reached. It restarts on the 1st of next month.", es: "La búsqueda de nombres se detuvo: se alcanzó el límite de este mes (${amount} USD). Se reanuda el día 1 del próximo mes." },
  "lab.officialName.budgetLabel": { ko: "이름 검색비 한 달 한도(달러)", en: "Monthly name-search budget (USD)", es: "Límite mensual de búsqueda de nombres (USD)" },
  "lab.officialName.budgetSave": { ko: "저장", en: "Save", es: "Guardar" },
  // 33
  "arena.stage.source": { ko: "출처: {도메인}", en: "Source: {domain}", es: "Fuente: {dominio}" },
  "arena.confirm.waiting": { ko: "확인 중", en: "Confirming", es: "Confirmando" },
  "arena.confirm.nextMatch": { ko: "다음 매치로", en: "Next Match", es: "Siguiente Match" },
  "arena.confirm.toCrownCard": {
    ko: "Crown Card로",
    en: "Go to Crown Card",
    es: "A la Crown Card",
  },
  // ARENA-1 PR 2b — 라운드 전환 (디자인 15~18). 라운드명이 나오는 유일한 화면(R2).
  // {n} = 다음 라운드에 오르는 인원 수 (48강을 마치면 24).
  "arena.round.cornerTopLeft": {
    ko: "당신의 선택은 계속됩니다",
    en: "Your picks continue",
    es: "Tus elecciones continúan",
  },
  "arena.round.cornerTopRight": {
    ko: "남은 무대 {n}",
    en: "{n} stages left",
    es: "{n} escenarios restantes",
  },
  "arena.round.cornerBottomLeft": {
    ko: "다음 라운드 준비",
    en: "Next round ahead",
    es: "Siguiente ronda en camino",
  },
  "arena.round.cornerBottomRight": {
    ko: "탭하면 바로",
    en: "Tap to skip",
    es: "Toca para saltar",
  },
  "arena.round.nextLine": {
    ko: "다음 무대가 곧 열립니다",
    en: "The next stage opens now",
    es: "El siguiente escenario se abre ya",
  },
  "arena.round.progress": {
    ko: "2.0s · 탭하면 바로 넘어갑니다",
    en: "2.0s · Tap to skip ahead",
    es: "2.0s · Toca para saltar",
  },
  "arena.round.nextRoundButton": {
    ko: "다음 라운드로",
    en: "Next round",
    es: "Siguiente ronda",
  },
  // ARENA-1 PR 2b — 첫 입장 안내 팝업 (디자인 24~26 · 원장 D-13 바뀜 09-23).
  // Crown Card · Tournament 는 3언어 모두 영문 원형 (LANGUAGE.md §10).
  "arena.intro.welcome": {
    ko: "48개의 무대, 당신의 선택은",
    en: "48 stages. Your pick.",
    es: "48 escenarios. Tu elección.",
  },
  "arena.intro.data": {
    ko: "선택은 이 기기에 저장되고, 로그인하면 계정으로 이어집니다.",
    en: "Your picks are saved on this device and carry over to your account when you sign in.",
    es: "Tus elecciones se guardan en este dispositivo y pasan a tu cuenta al iniciar sesión.",
  },
  "arena.intro.crownCard": {
    ko: "Crown Card는 Tournament가 끝난 뒤 공개됩니다",
    en: "Your Crown Card is revealed when the Tournament ends",
    es: "Tu Crown Card se revela cuando termina el Tournament",
  },
  "arena.intro.start": { ko: "시작하기", en: "Start", es: "Empezar" },
  // ARENA-1 PR 2a — 라운드 전환 화면 (라운드명이 나오는 유일한 화면 · 킥 R2).
  // 문구 정본 = PR 2a 프롬프트 §5 표 (2026-09-20 대표 승인). 모양은 그대로, 글자만 키로 옮겼다.
  // ※ "✦ 잠시 숨을 고르는 시간"(spectatorNote)은 PR 2b 에서 삭제했다 — 새 전환 화면의
  //    코너 라벨 4개(arena.round.corner*)가 그 자리를 대체한다(2026-09-23 대표 판정).
  // {round} 자리에 라운드 이름이 굵게 들어간다 (lib/i18n/splitAround).
  "arena.round.completed": {
    ko: "방금 마친 라운드 {round}",
    en: "You completed {round}",
    es: "Has completado {round}",
  },
  "arena.round.next": {
    ko: "다음 라운드",
    en: "Next round",
    es: "Siguiente ronda",
  },
  // ARENA-1 PR 2a — 결승(THE FINAL) 화면. THE FINAL · Crown 은 3언어 모두 영문 원형
  // (LANGUAGE.md §10 번역 불가 고유명사). "최애 / Choe-ae" 는 원장 D-25.
  "arena.final.eyebrow": {
    ko: "결승 · THE FINAL",
    en: "THE FINAL",
    es: "THE FINAL",
  },
  "arena.final.title": {
    ko: "당신의 최애를 골라 주세요",
    en: "Pick your Choe-ae",
    es: "Elige a tu Choe-ae",
  },
  "arena.final.sub": {
    ko: "세 명 중 한 명을 직접 골라 주세요",
    en: "Pick one of the three",
    es: "Elige a uno de los tres",
  },
  "arena.final.foot": {
    ko: "한 번의 선택 · 하나의 Crown · 되돌리기 없음",
    en: "One pick · One Crown · No do-overs",
    es: "Una elección · Un Crown · Sin vuelta atrás",
  },
  // ARENA-1 (원장 D-17 ②) — 모바일 세로에서만 보이는 한 줄. ko = 디자인 파일 그대로,
  // en·es = ARENA-1 PR 1 §5 게이트 2 대표 승인 2026-09-19.
  "arena.stage.rotateHint": {
    ko: "가로로 돌리면 무대가 더 크게 열립니다",
    en: "Turn sideways for a bigger stage",
    es: "Gira el móvil para un escenario más grande",
  },
  // ARENA-1 (원장 D-21) — 배너 자리 기본 공지. 관리자가 아무것도 넣지 않았을 때 보인다
  // (빈칸 런칭 금지). 문구 = ARENA-1 PR 1 §5 게이트 1(게스트)·4(로그인) 대표 승인 2026-09-19.
  // ARENA-2 — 아레나 홈 광고 칸(300×250 · 300×90 · D-69)의 기본 공지. 링크는 lib/banner/bannerSlot ARENA_AD_BOX_NOTICES.
  "banner.arena.beside.title": {
    ko: "모든 대회의 차트는 Record Room에서",
    en: "Every Tournament chart lives in the Record Room",
    es: "Todos los charts de Tournaments, en Record Room",
  },
  "banner.arena.sideActive.title": {
    ko: "뉴스룸에서 최신 소식을 만나 보세요",
    en: "Catch the latest stories in the Newsroom",
    es: "Descubre las últimas noticias en el Newsroom",
  },
  "banner.arena.sideClosed.title": {
    ko: "마감 대회의 차트는 언제든 다시 볼 수 있어요",
    en: "Charts of closed Tournaments stay open anytime",
    es: "Los charts de los Tournaments cerrados siguen abiertos siempre",
  },
  "banner.arena.sideRecommend.title": {
    ko: "새 대회는 The Pitch에서 가장 먼저 열려요",
    en: "New Tournaments open first on The Pitch",
    es: "Los nuevos Tournaments se abren primero en The Pitch",
  },
  "banner.default.guest.title": {
    ko: "로그인하면 크라운 카드를 간직하고, 대회마다 하루 5번 참여할 수 있어요",
    en: "Sign in to keep your Crown Card and play up to 5 times a day per tournament",
    es: "Inicia sesión para guardar tu Crown Card y participar hasta 5 veces al día por torneo",
  },
  "banner.default.member.title": {
    ko: "대회를 마치면 크라운 카드가 생겨요 — 친구에게 공유해 보세요",
    en: "Finish a tournament to earn your Crown Card — share it with friends",
    es: "Termina un torneo y consigue tu Crown Card — compártela con tus amigos",
  },
  // PITCH-2 지시서 6절 8번(대표 승인 2026-11-17 · 대표가 고친 글 2026-11-19) — 홈 배너 ③(pitch-charts-below) 기본 공지.
  // "어디서든" = 기기가 아니라 매치 안의 어느 자리에서든(대표 2026-11-19). 영어 · 스페인어에 기기 낱말을 쓰지 않는다.
  "banner.pitch.chartsBelow.title": {
    ko: "멈춘 선택을 이어서 하려면 로그인하셔야 합니다. — 매치 안 어디서든 멈춘 매치부터 다시",
    en: "Sign in to continue the picks you paused. — Wherever you stopped in the Match, pick up right there",
    es: "Inicia sesión para continuar las elecciones que dejaste en pausa. — Estés donde estés en el Match, retoma justo ahí",
  },
  // THUMB-1 PR 2 (원장 D-59) — 런칭 전 피치 배너 자리(pitch-between)의 기본 공지. 누르면 /launch.
  // 런칭 시각(lib/launch/launchAt)이 지나면 위 기본 공지로 자동으로 돌아간다. 날짜·숫자 금지.
  // 글자 = 이미 승인된 사전등록 배너 문구(마티오 M1 · X 안내 글과 같음 — 코티오 승인 2026-10-19).
  "banner.prelaunch.title": {
    ko: "사전등록에 참가하세요! 먼저 온 사람에게 혜택이 기다립니다.",
    en: "Join the Waitlist! Something special awaits those who come first.",
    es: "¡Únete a la lista! Algo especial espera a quienes lleguen primero.",
  },
  // ARENA-1 (원장 D-11 · D-14) — 무대 재생기가 세로 숏츠를 받는 칸. 운영자 전용 화면.
  "lab.embed.tuner.orientation": { ko: "영상 비율", en: "Video shape", es: "Formato del video" },
  "lab.embed.tuner.landscape": { ko: "가로 16:9", en: "Landscape 16:9", es: "Horizontal 16:9" },
  "lab.embed.tuner.portrait": { ko: "세로 9:16", en: "Portrait 9:16", es: "Vertical 9:16" },
  "lab.embed.tuner.focusY": {
    ko: "세로 영상 자르는 위치 (위에서 %)",
    en: "Portrait crop position (% from top)",
    es: "Posición de recorte vertical (% desde arriba)",
  },
  "lab.embed.tuner.blockedNote": {
    ko: "재생이 막힌 영상입니다. 링크를 교체해주세요.",
    en: "This video cannot play here. Replace the link.",
    es: "Este video no puede reproducirse aquí. Reemplaza el enlace.",
  },

  // ── LAB-EV-2 자동 영상 소싱 (STEP 2) ───────────────────────────────────
  "lab.source.open": {
    ko: "🔍 영상 자동 소싱",
    en: "🔍 Auto-source videos",
    es: "🔍 Buscar videos automáticamente",
  },
  "lab.source.busy": {
    ko: "소싱 중… {done}/{total}",
    en: "Sourcing… {done}/{total}",
    es: "Buscando… {done}/{total}",
  },
  "lab.source.hint": {
    ko: "이름과 검색어 힌트로 유튜브를 찾아 검수한 뒤 슬롯에 제안합니다. 생성은 직접 누르세요.",
    en: "Finds and inspects YouTube videos from each name, then proposes them per slot. You still press Create.",
    es: "Busca e inspecciona videos de YouTube por nombre y los propone en cada espacio. Tú pulsas Crear.",
  },
  "lab.source.noTargets": {
    ko: "이름이 채워진 칸이 없습니다. 먼저 후보를 채워주세요.",
    en: "No named slots yet. Fill in contestants first.",
    es: "Aún no hay espacios con nombre. Rellena los contestants primero.",
  },
  "lab.source.confirm.title": {
    ko: "영상 자동 소싱을 시작할까요?",
    en: "Start auto-sourcing videos?",
    es: "¿Iniciar la búsqueda automática de videos?",
  },
  "lab.source.confirm.slots": {
    ko: "대상 {n}칸 (캐시 적중 {cached}칸은 검색 없이 처리)",
    en: "{n} slots ({cached} already cached — no search needed)",
    es: "{n} espacios ({cached} en caché — sin búsqueda)",
  },
  "lab.source.confirm.quota": {
    ko: "예상 검색 {searches}회 · 오늘 남은 검색 {remaining}회 (태평양시 자정 초기화)",
    en: "~{searches} searches · {remaining} left today (resets midnight PT)",
    es: "~{searches} búsquedas · quedan {remaining} hoy (se reinicia a medianoche PT)",
  },
  "lab.source.confirm.run": { ko: "소싱 시작", en: "Start sourcing", es: "Empezar" },
  "lab.source.confirm.cancel": { ko: "취소", en: "Cancel", es: "Cancelar" },
  "lab.source.confirm.loading": {
    ko: "사용량 확인 중…",
    en: "Checking quota…",
    es: "Comprobando cuota…",
  },
  // ── EDITOR-FIX-1 — 초안 자동 저장 · 이어서 만들기 ────────────────
  "lab.draft.status.saving": { ko: "저장 중…", en: "Saving…", es: "Guardando…" },
  "lab.draft.status.saved": {
    ko: "저장됨 · {time}",
    en: "Saved · {time}",
    es: "Guardado · {time}",
  },
  "lab.draft.status.error": {
    ko: "저장 실패 — 새로고침하면 마지막 저장 이후 입력이 사라집니다",
    en: "Not saved — refreshing will lose changes since the last save",
    es: "No se guardó — si recargas, perderás los cambios desde el último guardado",
  },
  "lab.draft.retry": { ko: "다시 시도", en: "Retry", es: "Reintentar" },
  "lab.draft.list.title": {
    ko: "이어서 만들기",
    en: "Continue a draft",
    es: "Continuar un borrador",
  },
  "lab.draft.list.subtitle": {
    ko: "저장된 초안을 열거나 새로 시작하세요.",
    en: "Open a saved draft or start a new one.",
    es: "Abre un borrador guardado o empieza uno nuevo.",
  },
  "lab.draft.list.untitled": { ko: "(제목 없음)", en: "(Untitled)", es: "(Sin título)" },
  "lab.draft.list.savedAt": {
    ko: "마지막 저장 {time}",
    en: "Last saved {time}",
    es: "Último guardado {time}",
  },
  "lab.draft.list.empty": {
    ko: "저장된 초안이 없습니다.",
    en: "No saved drafts.",
    es: "No hay borradores guardados.",
  },
  "lab.draft.list.loading": {
    ko: "초안을 확인하는 중…",
    en: "Checking your drafts…",
    es: "Buscando tus borradores…",
  },
  "lab.draft.open": { ko: "열기", en: "Open", es: "Abrir" },
  "lab.draft.delete": { ko: "지우기", en: "Delete", es: "Eliminar" },
  "lab.draft.new": { ko: "새로 시작", en: "Start new", es: "Empezar de nuevo" },
  "lab.draft.cancel": { ko: "취소", en: "Cancel", es: "Cancelar" },
  "lab.draft.deleteConfirm": {
    ko: "이 초안을 지울까요? 되돌릴 수 없습니다.",
    en: "Delete this draft? This can't be undone.",
    es: "¿Eliminar este borrador? No se puede deshacer.",
  },
  "lab.draft.backToList": { ko: "초안 목록", en: "Drafts", es: "Borradores" },
  "lab.draft.listFail": {
    ko: "초안 목록을 불러오지 못했습니다.",
    en: "Couldn't load your drafts.",
    es: "No se pudieron cargar tus borradores.",
  },
  "lab.draft.openFail": {
    ko: "초안을 열지 못했습니다.",
    en: "Couldn't open the draft.",
    es: "No se pudo abrir el borrador.",
  },
  "lab.draft.deleteFail": {
    ko: "초안을 지우지 못했습니다.",
    en: "Couldn't delete the draft.",
    es: "No se pudo eliminar el borrador.",
  },
  "lab.source.done": {
    ko: "✓ 제안 {suggested} · 수동 필요 {manual} · 실존 의심 {unknown} (검색 {searches}회)",
    en: "✓ {suggested} proposed · {manual} need manual · {unknown} unverified ({searches} searches)",
    es: "✓ {suggested} propuestos · {manual} manuales · {unknown} sin verificar ({searches} búsquedas)",
  },
  "lab.source.stopped": {
    ko: "{remaining}칸을 남기고 중단됐습니다. 지금까지의 결과는 그대로 있습니다.",
    en: "Stopped with {remaining} slots left. Everything sourced so far is kept.",
    es: "Se detuvo con {remaining} espacios pendientes. Lo ya obtenido se conserva.",
  },
  "lab.source.error.permission": {
    ko: "운영자 권한이 필요합니다.",
    en: "Operator permission required.",
    es: "Se requiere permiso de operador.",
  },
  "lab.source.error.quota": {
    ko: "오늘 남은 유튜브 검색 횟수가 부족합니다. 태평양시 자정에 초기화됩니다.",
    en: "Not enough YouTube search quota left today. It resets at midnight PT.",
    es: "No queda cuota de búsqueda de YouTube hoy. Se reinicia a medianoche PT.",
  },
  // 아래 둘은 예전에 위 문구로 잘못 뭉뚱그려지던 사유다(2026-08-25 실측).
  // 리셋 시각이 서로 다르다는 게 핵심 정보다 — YouTube는 태평양시 자정,
  // AI 캡은 KST 자정(카운터 문서 id가 KST 날짜다).
  "lab.source.error.dailyCap": {
    ko: "오늘 쓸 수 있는 AI 호출을 다 썼습니다. 한국시간 자정에 초기화됩니다. (유튜브 검색 한도와는 별개예요)",
    en: "Today's AI call allowance is used up. It resets at midnight KST — separate from the YouTube search quota.",
    es: "Se agotaron las llamadas de IA de hoy. Se reinicia a medianoche KST — es distinto de la cuota de YouTube.",
  },
  "lab.source.error.failed": {
    ko: "영상 소싱에 실패했습니다. 다시 시도해주세요.",
    en: "Video sourcing failed. Please try again.",
    es: "La búsqueda de videos falló. Inténtalo de nuevo.",
  },
  "lab.source.badge.suggested": { ko: "제안", en: "Proposed", es: "Propuesto" },
  "lab.source.badge.manual": { ko: "수동 필요", en: "Needs manual", es: "Manual" },
  "lab.source.badge.unknown": { ko: "실존 의심", en: "Unverified", es: "Sin verificar" },
  "lab.source.reason.noResults": {
    ko: "검색 결과 0건 — 실존하지 않는 인물일 수 있습니다",
    en: "No search results — this person may not exist",
    es: "Sin resultados — puede que esta persona no exista",
  },
  "lab.source.reason.allBlocked": {
    ko: "후보 영상이 모두 재생 불가(임베드 차단·비공개)",
    en: "Every candidate is blocked (not embeddable or private)",
    es: "Todos los candidatos están bloqueados (no incrustables o privados)",
  },
  "lab.source.reason.notRelevant": {
    ko: "이 후보의 영상으로 볼 만한 결과가 없습니다",
    en: "No result looked like this contestant's video",
    es: "Ningún resultado parecía el video de este contestant",
  },
  "lab.source.reason.allDuplicate": {
    ko: "후보 영상이 이미 다른 칸에 쓰였습니다",
    en: "Every candidate is already used in another slot",
    es: "Todos los candidatos ya se usan en otro espacio",
  },
  "lab.source.reason.searchFailed": {
    ko: "검색에 실패했습니다 — 이 칸만 다시 시도해주세요",
    en: "Search failed — retry this slot",
    es: "La búsqueda falló — reintenta este espacio",
  },
  // AI-2: 감점된 영상이 실제로 슬롯에 얹혔을 때만 뜨는 배지 툴팁.
  "lab.source.demoted": {
    ko: "감점: 논란 키워드({terms}) — 다른 영상이 없어 이 영상이 들어갔습니다. 확인하세요",
    en: "Demoted: sensitive keyword ({terms}) — no cleaner video was found. Please review",
    es: "Penalizado: palabra sensible ({terms}) — no se encontró otro video. Revísalo",
  },
  "lab.source.refresh": { ko: "새 영상 찾기", en: "Find another", es: "Buscar otro" },
  // 영상이 없는 칸의 [영상 찾기]는 LAB-FIX-3(D-89)에서 삭제 — 수동 칸은 [영상]으로 주소를 넣는다.
  // LAB-FIX-3 (원장 D-89) — 칸의 손 넣기. 대표 승인표 v3(2026-11-13). 시험: lib/__tests__/i18n/labFix3Copy.test.ts
  "lab.slot.video": { ko: "영상", en: "Video", es: "Video" },
  "lab.slot.videoPlaceholder": { ko: "영상 주소 붙여 넣기", en: "Paste a video link", es: "Pega un enlace de video" },
  "lab.slot.onlyYouTube": {
    ko: "지금은 유튜브 영상만 넣을 수 있어요.",
    en: "Only YouTube videos can be added for now.",
    es: "Por ahora solo se pueden añadir videos de YouTube.",
  },
  "lab.slot.imagePlaceholder": { ko: "이미지 주소 붙여 넣기", en: "Paste an image link", es: "Pega un enlace de imagen" },
  "lab.slot.submit": { ko: "넣기 (Enter)", en: "Add (Enter)", es: "Añadir (Enter)" },
  // LAB-FIX-3 추가분 (원장 D-90) — 대회 종류. 대표 승인 2026-11-13 16:13. 시험: labFix3Copy.test.ts
  "lab.kind.note": {
    ko: "처음 누른 버튼으로 대회 종류(영상 · 이미지)가 정해집니다. 바꾸려면 초안을 지우고 새로 시작하세요.",
    en: "The first button you press sets the tournament type (video or image). To change it, delete the draft and start over.",
    es: "El primer botón que pulses define el tipo de torneo (video o imagen). Para cambiarlo, borra el borrador y empieza de nuevo.",
  },
  "lab.kind.lockedVideo": { ko: "이 대회는 영상 대회입니다.", en: "This is a video tournament.", es: "Este es un torneo de video." },
  "lab.kind.lockedImage": { ko: "이 대회는 이미지 대회입니다.", en: "This is an image tournament.", es: "Este es un torneo de imágenes." },
  "lab.source.refreshing": { ko: "찾는 중…", en: "Searching…", es: "Buscando…" },
  "lab.source.refreshEmpty": {
    ko: "다른 후보를 찾지 못했습니다.",
    en: "No other candidate found.",
    es: "No se encontró otro candidato.",
  },

  // ── LAB-UX-1 STEP 2 재편 — 결과물 2버튼 · 검수 배지 · 게이트 문구 ────────
  "lab.generate.lead": {
    ko: "라인업 만들기 — 결과는 전부 “제안”으로 들어오고, 발행은 [토너먼트 생성]을 눌러야 일어납니다.",
    en: "Build the lineup — everything arrives as a proposal; nothing publishes until you press [Create Tournament].",
    es: "Crea la alineación — todo llega como propuesta; nada se publica hasta pulsar [Crear Tournament].",
  },
  // ENTRY-UNIT-1(대표 2026-10-28): 버튼 앞 이모지 → 서랍과 같은 선 아이콘(LabIcon). 글자에서는 뺀다.
  "lab.generate.videos": { ko: "동영상 생성", en: "Generate videos", es: "Generar videos" },
  "lab.generate.videosSub": {
    ko: "AI가 엔트리 48개를 채우고 → 영상을 찾고 → 검수까지 이어서 합니다",
    en: "AI fills all 48 → finds a video for each → inspects them",
    es: "La IA rellena los 48 → busca un video → los inspecciona",
  },
  "lab.generate.images": { ko: "이미지 생성", en: "Generate images", es: "Generar imágenes" },
  // IMAGE-1 PR 2 — 대표 승인 2026-11-14 16:29(문구 1번).
  "lab.generate.imagesSub": {
    ko: "AI가 엔트리 48개를 채우고 → 이미지를 찾고 → 검수까지 이어서 합니다",
    en: "AI fills all 48 → finds images → inspects them",
    es: "La IA rellena los 48 → busca imágenes → los inspecciona",
  },
  // IMAGE-1 PR 2 — 문구 3번(진행 표시).
  "lab.generate.imageSourcing": {
    ko: "이미지 찾는 중… {done}/{total}",
    en: "Finding images… {done}/{total}",
    es: "Buscando imágenes… {done}/{total}",
  },
  "lab.generate.filling": {
    ko: "✨ 엔트리 48개 채우는 중… (약 15초)",
    en: "✨ Filling all 48… (~15s)",
    es: "✨ Rellenando los 48… (~15s)",
  },
  "lab.generate.sourcing": {
    ko: "영상 찾는 중… {done}/{total}",
    en: "Finding videos… {done}/{total}",
    es: "Buscando videos… {done}/{total}",
  },
  "lab.generate.counter": {
    ko: "채움 {filled}/{total} · 제안 {suggested} · 손볼 칸 {todo}",
    en: "Filled {filled}/{total} · proposed {suggested} · needs a look {todo}",
    es: "Rellenadas {filled}/{total} · propuestas {suggested} · por revisar {todo}",
  },
  // IMAGE-1 PR 2 — 문구 4번(끝 알림).
  "lab.generate.imagesDone": {
    ko: "✓ {filled}칸을 채우고 그림 {found}장을 넣었어요 · 손볼 칸 {todo}개",
    en: "✓ Filled {filled} slots and added {found} images · {todo} need a look",
    es: "✓ {filled} casillas rellenadas y {found} imágenes añadidas · {todo} por revisar",
  },
  "lab.generate.chainStopped": {
    ko: "영상 찾기에서 멈췄어요 — 앞선 결과는 그대로 있고 남은 칸은 {remaining}개입니다.",
    en: "Stopped while finding videos — earlier results are kept; {remaining} slots remain.",
    es: "Se detuvo al buscar videos — los resultados previos se mantienen; quedan {remaining}.",
  },
  "lab.generate.chainFillFailed": {
    ko: "엔트리 48개 채우기에서 멈춰 영상 찾기는 시작하지 않았어요.",
    en: "Stopped while filling the 48 — video search never started.",
    es: "Se detuvo al rellenar los 48 — la búsqueda de videos no empezó.",
  },
  "lab.generate.tools": {
    ko: "직접 손보기 도구",
    en: "Fix-it-yourself tools",
    es: "Herramientas manuales",
  },
  "lab.generate.toolsHint": {
    ko: "자동 생성이 놓친 칸을 손으로 복구하는 보조 도구입니다.",
    en: "Backup tools for the slots automatic generation missed.",
    es: "Herramientas de apoyo para las casillas que la generación automática no cubrió.",
  },
  "lab.keywords.capped": {
    ko: "키워드는 최대 {max}개예요 — {dropped}개는 넣지 않았습니다.",
    en: "Keywords cap at {max} — {dropped} were left out.",
    es: "Máximo {max} palabras clave — {dropped} quedaron fuera.",
  },
  "lab.contestant.editName": {
    ko: "Contestant {n} 이름 수정",
    en: "Edit Contestant {n} name",
    es: "Editar el nombre del Contestant {n}",
  },
  "lab.review.duplicate": { ko: "중복 의심", en: "Possible duplicate", es: "Posible duplicado" },
  "lab.review.duplicateTip": {
    ko: "{slots}번 칸과 같은 인물로 보입니다. 어느 쪽을 남길지 정하고 나머지는 ✕로 비우거나 이름을 고치세요.",
    en: "Looks like the same person as slot {slots}. Keep one, then clear the other with ✕ or fix its name.",
    es: "Parece la misma persona que la casilla {slots}. Conserva una y vacía la otra con ✕ o corrige el nombre.",
  },
  // LAB-FIX-5 §5 — 채운 뒤 "고르는 조건" 다시 검사(대표 승인 2026-11-19 18:55 · 지시서 표 그대로)
  "lab.rules.flag": { ko: "조건 확인 필요", en: "Check against rules", es: "Revisar criterios" },
  "lab.rules.checking": {
    ko: "고르는 조건과 맞는지 확인하는 중…",
    en: "Checking entries against the selection rules…",
    es: "Comprobando las entradas con los criterios…",
  },
  "lab.rules.summary": {
    ko: "조건을 확인할 칸 {n}개를 표시했습니다.",
    en: "Marked {n} slots to check against the rules.",
    es: "Se marcaron {n} casillas para revisar.",
  },
  "lab.review.goToSlot": { ko: "{n}번 보기", en: "Go to {n}", es: "Ir a {n}" },
  "lab.review.nameMismatch": {
    ko: "이름↔검색어 불일치",
    en: "Name ≠ search term",
    es: "Nombre ≠ búsqueda",
  },
  "lab.review.nameMismatchTip": {
    ko: "이름 칸이 검색어가 가리키는 인물과 어긋납니다. 검색어 기준 후보: {tokens}",
    en: "The name disagrees with the person the search term points at. Candidates from the term: {tokens}",
    es: "El nombre no coincide con la persona que indica la búsqueda. Candidatos: {tokens}",
  },
  "lab.step2.translateNote": {
    ko: "제목·설명은 발행 시 KO/EN/ES로 자동 번역됩니다 — 편집기에는 원문만 보입니다.",
    en: "Title and description are auto-translated to KO/EN/ES at publish — the editor shows only the original.",
    es: "El título y la descripción se traducen a KO/EN/ES al publicar — el editor solo muestra el original.",
  },
  "lab.gate.loading": { ko: "확인 중…", en: "Checking…", es: "Comprobando…" },
  "lab.gate.forbidden": {
    ko: "권한이 없습니다. 홈으로 이동합니다…",
    en: "Not authorized. Returning home…",
    es: "Sin permiso. Volviendo al inicio…",
  },
  "lab.gate.roleTag": {
    ko: "THE LAB · 운영자 전용",
    en: "THE LAB · OPERATORS ONLY",
    es: "THE LAB · SOLO OPERADORES",
  },
  "lab.gate.signInTitle": {
    ko: "운영자 계정으로 로그인하세요",
    en: "Sign in with an operator account",
    es: "Inicia sesión con una cuenta de operador",
  },
  "lab.gate.signIn": {
    ko: "Google로 계속하기",
    en: "Continue with Google",
    es: "Continuar con Google",
  },
  "lab.gate.signingIn": { ko: "로그인 중…", en: "Signing in…", es: "Iniciando sesión…" },
  "lab.gate.signInFailed": {
    ko: "로그인에 실패했어요. 다시 시도해 주세요.",
    en: "Sign-in failed. Please try again.",
    es: "Error al iniciar sesión. Inténtalo de nuevo.",
  },
  "lab.desktop.title": {
    ko: "데스크탑 전용 화면입니다",
    en: "Desktop only",
    es: "Solo para escritorio",
  },
  "lab.desktop.body": {
    ko: "The Lab 운영자 콘솔은 1440px 이상의 화면에서만 사용할 수 있어요. 데스크탑에서 다시 열어주세요.",
    en: "The Lab operator console needs a screen at least 1440px wide. Please reopen it on a desktop.",
    es: "La consola de The Lab necesita una pantalla de al menos 1440px. Ábrela en un escritorio.",
  },

  // ── ND-1 News Desk (Domain: /news + /admin/newsdesk) ───────────────────
  // NEWS-4 PR 4b — 뉴스데스크 문서 편집기(원장 D-137 · 대표 승인 2026-12-09 · 12-12). 옛 "하루 20건" 문구는 초안 생성 칸과 함께 지웠다.
  "newsdesk.auto.today": { ko: "오늘 자동 초안 {n} / {max}", en: "Auto drafts today {n} / {max}", es: "Borradores automáticos de hoy {n} / {max}" },
  "newsdesk.auto.queued": {
    ko: "오늘 자동 초안이 다 찼습니다. 대기 줄에 넣었고, 내일 새벽부터 차례대로 만들어집니다.",
    en: "Today's automatic drafts are full. It's in the queue and will be made in turn from early tomorrow.",
    es: "Los borradores automáticos de hoy están completos. Está en la cola y se creará por turno desde mañana temprano.",
  },
  "newsdesk.rewrite.reply": { ko: "TIO 답 · {time}", en: "TIO's reply · {time}", es: "Respuesta de TIO · {time}" },
  "newsdesk.rewrite.textOnly": {
    ko: "글이 아닌 요청(사진 자리 · 지면 배치)은 다시 쓰기로 할 수 없습니다 — 위 사진 · 그림 칸에서 바꿔 주세요.",
    en: "Requests that aren't about the text (photo placement · page layout) can't be done with Rewrite — change them in the photo and figure boxes above.",
    es: "Las solicitudes que no son de texto (posición de la foto · maquetación) no se pueden hacer con Reescribir: cámbialas en los recuadros de foto y gráfico de arriba.",
  },
  "newsdesk.reapply": { ko: "템플릿 다시 적용 {n}/3", en: "Reapply template {n}/3", es: "Reaplicar plantilla {n}/3" },
  "newsdesk.template.name": { ko: "템플릿: {name}", en: "Template: {name}", es: "Plantilla: {name}" },
  "newsdesk.publish.yellowLeft": { ko: "발행 — 노랑 {n} 남음", en: "Publish — {n} yellow left", es: "Publicar — quedan {n} amarillos" },
  "newsdesk.queue.red": { ko: "빨강 {n}", en: "Red {n}", es: "Rojo {n}" },
  "newsdesk.queue.yellow": { ko: "노랑 {n}", en: "Yellow {n}", es: "Amarillo {n}" },
  "newsdesk.archive.note": { ko: "버린 초안은 여기로", en: "Discarded drafts go here", es: "Los borradores descartados van aquí" },
  "newsdesk.archive.open": { ko: "보관함 {n}", en: "Archive {n}", es: "Archivo {n}" },
  "newsdesk.photo.byAi": { ko: "AI가 고름", en: "Picked by AI", es: "Elegida por IA" },
  "newsdesk.figure.first": { ko: "첫 그림", en: "First visual", es: "Primera imagen" },
  "newsdesk.figure.second": { ko: "둘째 그림", en: "Second visual", es: "Segunda imagen" },
  "newsdesk.figure.infographic": { ko: "인포그래픽", en: "Infographic", es: "Infografía" },
  "newsdesk.figure.note": {
    ko: "그림 속 숫자도 발행 전 검사를 거칩니다 · 글자는 3언어 자동",
    en: "Numbers in the visual are checked before publishing · Text is translated into 3 languages",
    es: "Los números de la imagen se revisan antes de publicar · El texto se traduce a 3 idiomas",
  },
  "newsdesk.figure.thirdNone": {
    ko: "셋째 그림(인포그래픽 2)은 데이터가 많을 때만 생깁니다 — 이 기사는 없음",
    en: "A third figure (infographic 2) appears only when there is a lot of data — none for this article",
    es: "El tercer gráfico (infografía 2) solo aparece cuando hay muchos datos: este artículo no tiene",
  },
  "newsdesk.tag.lead": { ko: "리드 · 훅", en: "Lead · Hook", es: "Entrada · Gancho" },
  "newsdesk.tag.data": { ko: "데이터", en: "Data", es: "Datos" },
  "newsdesk.tag.kick": { ko: "킥", en: "Kicker", es: "Remate" },
  "newsdesk.tag.closer": { ko: "클로저", en: "Closer", es: "Cierre" },
  "newsdesk.editHint": { ko: "글은 그 자리에서 고칩니다 · Enter = 새 문단", en: "Edit the text right here · Enter = new paragraph", es: "Edita el texto aquí mismo · Enter = párrafo nuevo" },
  "newsdesk.error.generateFailed": {
    ko: "초안 생성에 실패했어요. 잠시 후 다시 시도해주세요.",
    en: "Draft generation failed. Please try again shortly.",
    es: "No se pudo generar el borrador. Inténtalo de nuevo pronto.",
  },
  "news.masthead.tagline": {
    ko: "팬이 만드는 뉴스",
    en: "News, made by fans",
    es: "Noticias hechas por fans",
  },
  "news.rail.label": { ko: "뉴스", en: "NEWSROOM", es: "SALA DE PRENSA" },
  "news.list.title": { ko: "뉴스", en: "Newsroom", es: "Sala de prensa" },
  "news.list.empty": {
    ko: "아직 발행된 기사가 없어요.",
    en: "No published articles yet.",
    es: "Aún no hay artículos publicados.",
  },
  "news.article.byline": {
    // PRESS-1 결정 C(대표 2026-11-27) — 모든 기사 같은 서명. 옛 "WorldCrown48 뉴스룸" 바뀜.
    ko: "TIOZ 작성 · WorldCrown48 뉴스데스크 검수",
    en: "Written by TIOZ · Reviewed by the WorldCrown48 News Desk",
    es: "Redactado por TIOZ · Revisado por la mesa de noticias de WorldCrown48",
  },
  "news.article.notFound": {
    ko: "기사를 찾을 수 없어요. 내려갔거나 아직 발행되지 않았습니다.",
    en: "Article not found — it may be unpublished or taken down.",
    es: "Artículo no encontrado — puede estar sin publicar o retirado.",
  },
  // ✦ AI-Report v2.5 문구 (3언어) — DATA {asOf} 는 렌더러가 붙임
  // PRESS-1 대표 결정 2026-12-01 — 꼬리 글자 바꿈(옛 "발행인이 검토·승인했습니다"). 표시 · 자리 · 8px · 50% 그대로.
  "news.aiReport": {
    ko: "✦ AI-Report · WorldCrown48 뉴스데스크가 검수했습니다",
    en: "✦ AI-Report · reviewed by the WorldCrown48 News Desk",
    es: "✦ AI-Report · revisado por la mesa de noticias de WorldCrown48",
  },
  // 기사 byline의 데이터 기준시각 라벨 (3언어) — {asOf} 보간
  "news.article.dataAsOf": {
    ko: "데이터 기준 {asOf}",
    en: "Data as of {asOf}",
    es: "Datos al {asOf}",
  },
  // 편집기 근거 스냅샷 패널 설명 (3언어)
  "newsdesk.evidence.hint": {
    ko: "AI가 기사 작성에 사용한 근거 수치입니다. 발행 전 기사 내용과 대조하세요.",
    en: "The evidence figures the AI used to write this article. Cross-check them against the article before publishing.",
    es: "Las cifras que la IA usó para redactar este artículo. Coteja con el artículo antes de publicar.",
  },
  // ── PRESS-1 PR 2-2 뉴스데스크 화면 — 승인본 글자 그대로 ──────────────────
  // 12-02 승인 · 저장 뒤 서버 재검사를 기다리는 동안([발행]이 켜지면 사라짐)
  "newsdesk.checking": { ko: "검사 중 …", en: "Checking…", es: "Comprobando…" },
  // 11-27 승인 · NEWS-2 [경고 풀기]
  "newsdesk.clearWarning": { ko: "경고 풀기", en: "Clear warning", es: "Quitar aviso" },
  // 추가지시1 결정 K — 승인 자리 표시 {걸린 말} · {term} · {término} 은 코드에서 {term} 하나로 넣는다(보이는 글은 같음)
  // NEWS-15 — 문구 승인 대기(지시서 §6)
  "newsdesk.warning.crownCard": {
    ko: "지금은 기사에 크라운 카드를 쓰지 않습니다",
    en: "Crown Card is not mentioned in articles for now",
    es: "Por ahora no se menciona Crown Card en los artículos",
  },
  "newsdesk.proof.englishName": {
    ko: "한국어판에 영어 이름이 쓰였습니다: {en} → {ko}",
    en: "English name used in the Korean edition: {en} → {ko}",
    es: "Nombre en inglés en la edición coreana: {en} → {ko}",
  },
  "newsdesk.proof.noKoreanName": {
    ko: "한글 이름을 확인하지 못했습니다: {en}",
    en: "Korean name not confirmed: {en}",
    es: "Nombre coreano sin confirmar: {en}",
  },
  "newsdesk.crownLock.locked": {
    ko: "크라운 카드 언급: 잠김 · 한 달 로그인 팬 {n} / 1,000 · 대회 {m} / 100",
    en: "Crown Card mentions: locked · monthly signed-in fans {n} / 1,000 · tournaments {m} / 100",
    es: "Menciones de Crown Card: bloqueadas · fans con sesión al mes {n} / 1.000 · torneos {m} / 100",
  },
  "newsdesk.crownLock.unlocked": {
    ko: "크라운 카드 언급: 풀림 ({date})",
    en: "Crown Card mentions: unlocked ({date})",
    es: "Menciones de Crown Card: desbloqueadas ({date})",
  },
  "newsdesk.warning": { ko: "확인 필요: {term}", en: "Check: {term}", es: "Revisar: {term}" },
  // NEWS-4 PR 1 — 뉴스 분류 7개(결정 A · B · 대표 승인 2026-12-09 11:48 KST). 지면(뉴스룸 · 기사 · 분류 목록 · 서랍) 이름.
  "news.section.open": { ko: "개막", en: "Opening", es: "Apertura" },
  "news.section.chart": { ko: "차트", en: "Chart", es: "Chart" },
  "news.section.weekly": { ko: "주간 차트", en: "Weekly Chart", es: "Chart semanal" },
  "news.section.issue": { ko: "이슈", en: "Issue", es: "Actualidad" },
  "news.section.editorial": { ko: "사설", en: "Editorial", es: "Editorial" },
  "news.section.feature": { ko: "기획", en: "Feature", es: "Reportaje" },
  "news.section.world": { ko: "외신", en: "World Press", es: "Prensa internacional" },
  // NEWS-4 PR 2 — 뉴스룸 홈 `/news`(캔버스 ① · D-136). 검색창 · 히어로 점 = 대표 승인 2026-12-09(§6 ② · ③).
  "news.home.search": { ko: "기사 검색", en: "Search news", es: "Buscar noticias" },
  "news.home.heroDot": {
    ko: "{n}번째 기사 보기 · {section}",
    en: "Show article {n} · {section}",
    es: "Ver artículo {n} · {section}",
  },
  // 아래 넷은 캔버스 ①의 글자 그대로 — 대표 승인 2026-12-09("인기 토너먼트" 그대로).
  "news.home.latestCharts": { ko: "최신 차트", en: "Latest Charts", es: "Charts recientes" },
  "news.home.popularTournaments": { ko: "인기 토너먼트", en: "Popular Tournaments", es: "Tournaments populares" },
  "news.home.top1": { ko: "1위", en: "No. 1", es: "N.º 1" },
  "news.home.announced": { ko: "{date} 발표", en: "{date} announced", es: "{date} publicado" },
  // NEWS-4 PR 3 — 기사 페이지 · 분류 목록(캔버스 ② · ③ · D-136). 빈 분류 안내 = 대표 승인 2026-12-09(§6 ①) · 아래 넷 = 2026-12-10.
  "news.section.empty": {
    ko: "이 분류의 기사가 아직 없어요",
    en: "No articles in this section yet",
    es: "Aún no hay artículos en esta sección",
  },
  "news.article.seeChart": {
    ko: "이 대회 차트 보기",
    en: "See this Tournament's chart",
    es: "Ver el chart de este Tournament",
  },
  "news.pager.next": { ko: "다음 ›", en: "Next ›", es: "Siguiente ›" },
  "news.pager.prev": { ko: "‹ 이전", en: "‹ Previous", es: "‹ Anterior" },
  // 쪽 번호 단추의 화면 읽기 프로그램용 이름
  "news.pager.page": { ko: "{n}쪽", en: "Page {n}", es: "Página {n}" },
  // 뉴스데스크 초안 대기함 — 같은 분류를 긴 이름으로(ko 만 다름: 차트 · 이슈). 지면에는 쓰지 않는다.
  "newsdesk.section.open": { ko: "개막", en: "Opening", es: "Apertura" },
  "newsdesk.section.chart": { ko: "마감과 최종 차트", en: "Chart", es: "Chart" },
  "newsdesk.section.weekly": { ko: "주간 차트", en: "Weekly Chart", es: "Chart semanal" },
  "newsdesk.section.issue": { ko: "이슈 (장기 1위 · 독주)", en: "Issue", es: "Actualidad" },
  "newsdesk.section.editorial": { ko: "사설", en: "Editorial", es: "Editorial" },
  "newsdesk.section.feature": { ko: "기획", en: "Feature", es: "Reportaje" },
  "newsdesk.section.world": { ko: "외신", en: "World Press", es: "Prensa internacional" },
  "newsdesk.filter.all": { ko: "전체", en: "All", es: "Todo" },
  "newsdesk.filter.press": { ko: "외신", en: "World press", es: "Prensa internacional" },
  "newsdesk.filter.open": { ko: "개막", en: "Opening", es: "Apertura" },
  "newsdesk.filter.result": { ko: "결과", en: "Result", es: "Resultado" },
  "newsdesk.filter.weekly": { ko: "주간", en: "Weekly", es: "Semanal" },
  // 본 지시서 §5(11-27)
  "newsdesk.template.press": { ko: "외신 종합", en: "World press roundup", es: "Resumen de prensa internacional" },
  // 원장 D-153 — 외신 손 생성 칸(PRESS-1 추가지시 2 승인 문구 · 2026-11-30)
  "newsdesk.press.topic": { ko: "주제와 방향", en: "Topic and direction", es: "Tema y enfoque" },
  "newsdesk.press.create": { ko: "초안 만들기", en: "Create draft", es: "Crear borrador" },
  "newsdesk.para.add": { ko: "아래에 단락 더하기", en: "Add paragraph below", es: "Añadir párrafo debajo" },
  "newsdesk.para.remove": { ko: "이 단락 빼기", en: "Remove this paragraph", es: "Quitar este párrafo" },
  // NEWS-5 — ＋ 고르기 · 인포그래픽 · 요약 띠 입력 칸(대표 승인 2026-12-14 03:04 · 지시서 §6 표 글자 그대로).
  "newsdesk.insert.paragraph": { ko: "문단", en: "Paragraph", es: "Párrafo" },
  "newsdesk.insert.infographic": { ko: "인포그래픽", en: "Infographic", es: "Infografía" },
  "newsdesk.insert.band": { ko: "요약 띠", en: "Summary band", es: "Banda de resumen" },
  // NEWS-11 — ＋ 고르기 줄 "사진"(대표 승인 2026-12-17 23:44 · 원장 D-167)
  "newsdesk.insert.photo": { ko: "사진", en: "Photo", es: "Foto" },
  "newsdesk.fig.bar": { ko: "막대", en: "Bar", es: "Barras" },
  "newsdesk.fig.pie": { ko: "원", en: "Pie", es: "Circular" },
  // NEWS-6 — 인포그래픽 새 모양 5가지(지시서 §6 · 대표 승인 글자 그대로).
  "newsdesk.fig.ribbon": { ko: "순위 리본", en: "Rank ribbon", es: "Cinta de ranking" },
  "newsdesk.fig.column": { ko: "기둥", en: "Column", es: "Columnas" },
  "newsdesk.fig.line": { ko: "꺾은선", en: "Line", es: "Líneas" },
  "newsdesk.fig.donut": { ko: "도넛", en: "Donut", es: "Anillo" },
  "newsdesk.fig.list": { ko: "번호 목록", en: "Numbered list", es: "Lista numerada" },
  // NEWS-13 — 요약 카드 · 타임라인 · 입력 칸 단위 · 날짜(지시서 §6 · 대표 승인 2026-12-26 글자 그대로).
  "newsdesk.fig.summary": { ko: "요약 카드", en: "Summary cards", es: "Tarjetas resumen" },
  "newsdesk.fig.timeline": { ko: "타임라인", en: "Timeline", es: "Línea de tiempo" },
  "newsdesk.fig.unit": { ko: "단위", en: "Unit", es: "Unidad" },
  "newsdesk.fig.date": { ko: "날짜", en: "Date", es: "Fecha" },
  "newsdesk.fig.pointLabel": { ko: "가로 칸 이름", en: "Point label", es: "Etiqueta del punto" },
  "newsdesk.fig.lineName": { ko: "선 이름", en: "Line name", es: "Nombre de la línea" },
  "newsdesk.fig.addPoint": { ko: "가로 칸 더하기", en: "Add point", es: "Añadir punto" },
  "newsdesk.fig.addLine": { ko: "선 더하기", en: "Add line", es: "Añadir línea" },
  "newsdesk.fig.itemTitle": { ko: "항목 제목", en: "Item title", es: "Título del elemento" },
  "newsdesk.fig.itemText": { ko: "덧붙이는 글", en: "Supporting text", es: "Texto de apoyo" },
  "newsdesk.fig.title": { ko: "제목", en: "Title", es: "Título" },
  "newsdesk.fig.desc": { ko: "설명 한 줄", en: "One-line description", es: "Descripción en una línea" },
  "newsdesk.fig.label": { ko: "항목 이름", en: "Label", es: "Etiqueta" },
  "newsdesk.fig.number": { ko: "숫자", en: "Number", es: "Número" },
  "newsdesk.fig.addItem": { ko: "항목 더하기", en: "Add item", es: "Añadir elemento" },
  "newsdesk.fig.highlight": { ko: "강조", en: "Highlight", es: "Destacar" },
  "newsdesk.band.kicker": { ko: "머리 글자", en: "Kicker", es: "Antetítulo" },
  "newsdesk.insert.do": { ko: "넣기", en: "Insert", es: "Insertar" },
  // NEWS-8 PR 1 — 지운 조각 되돌리기 · 고르기 줄 · 입력 칸 닫기 (대표 승인 2026-12-15 10:32 · 지시서 §5 1 · 2번)
  "newsdesk.undo.deleted": { ko: "지웠습니다", en: "Deleted", es: "Eliminado" },
  "newsdesk.undo.do": { ko: "되돌리기", en: "Undo", es: "Deshacer" },
  "newsdesk.close": { ko: "닫기", en: "Close", es: "Cerrar" },
  // NEWS-8 PR 2 — 저장 기록(대표 승인 2026-12-15 10:32 · 지시서 §5 3 · 4번)
  "newsdesk.history.open": { ko: "기록 열기", en: "Open history", es: "Abrir historial" },
  "newsdesk.history.restore": { ko: "이 저장으로 되돌리기", en: "Restore this save", es: "Restaurar este guardado" },
  // NEWS-8 ① 후속 — 대기함에서 다른 초안을 고를 때 저장하지 않은 고침이 있으면(브라우저 기본 확인 창 · 대표 승인 2026-12-15)
  "newsdesk.leave.confirm": {
    ko: "저장하지 않은 고침이 있습니다. 다른 기사로 옮기면 사라집니다. 옮길까요?",
    en: "You have unsaved edits. They will be lost if you switch articles. Switch anyway?",
    es: "Tienes cambios sin guardar. Se perderán si cambias de artículo. ¿Cambiar de todos modos?",
  },
  // NEWS-9 — 사진 자리(대표 승인 2026-12-15 10:45)
  "newsdesk.photo.position": { ko: "사진 자리", en: "Photo position", es: "Posición de la foto" },
  "newsdesk.photo.position.left": { ko: "왼쪽", en: "Left", es: "Izquierda" },
  "newsdesk.photo.position.right": { ko: "오른쪽", en: "Right", es: "Derecha" },
  "newsdesk.photo.position.center": { ko: "가운데", en: "Center", es: "Centro" },
  "newsdesk.insert.figureLimit": { ko: "인포그래픽은 기사 한 건에 2개까지입니다", en: "Up to 2 infographics per article", es: "Hasta 2 infografías por artículo" },
  // 원 지시서 §5(11-26)
  "newsdesk.discard": { ko: "버리기", en: "Discard", es: "Descartar" },
  "newsdesk.rewrite": { ko: "다시 쓰기", en: "Rewrite", es: "Reescribir" },
  "newsdesk.rewrite.hint": {
    ko: "고칠 점을 한두 줄로 적어 주세요.",
    en: "Tell TIO what to fix in a line or two.",
    es: "Indica a TIO qué corregir en una o dos líneas.",
  },
  "newsdesk.rewrite.count": { ko: "다시 쓰기 {n}/2", en: "Rewrites {n}/2", es: "Reescrituras {n}/2" },
  "newsdesk.limitReached": {
    ko: "이번 달 한도에 닿아 TIO가 초안 쓰기를 멈췄습니다.",
    en: "TIO has paused drafting: this month's limit was reached.",
    es: "TIO ha pausado los borradores: se alcanzó el límite de este mes.",
  },
  "newsdesk.sources.title": { ko: "TIO가 읽은 출처", en: "Sources TIO read", es: "Fuentes que leyó TIO" },
  // PRESS-1 PR 3 — 기사 사진 · 고친 판(대표 승인: 지면 3줄 2026-11-23 · 11-26 / 사진 칸 5줄 2026-12-07 / 다시 발행 · 고친 시각 2026-12-09).
  // "사진: {작가} · {라이선스}" 는 작가 · 라이선스가 링크라 화면이 조각을 따로 그린다 — 여기에는 머리 글자만.
  "news.article.photoNote": {
    ko: "이해를 돕기 위한 이미지이며, 기사와 직접 관련이 없을 수 있습니다.",
    en: "Illustrative image. It may not be directly related to this article.",
    es: "Imagen ilustrativa. Puede no estar directamente relacionada con este artículo.",
  },
  "news.article.sources": { ko: "출처", en: "Sources", es: "Fuentes" },
  "news.article.photoLabel": { ko: "사진:", en: "Photo:", es: "Foto:" },
  "news.article.revisedAt": { ko: "고친 시각 {time}", en: "Updated {time}", es: "Actualizado {time}" },
  "newsdesk.photo.choose": { ko: "사진 고르기", en: "Choose photo", es: "Elegir foto" },
  // [사진 고르기] 폴더 선택 칸 이름(대표 승인 2026-12-10)
  "newsdesk.photo.folder": { ko: "사진 폴더", en: "Photo folder", es: "Carpeta de fotos" },
  "newsdesk.photo.upload": { ko: "사진 직접 넣기", en: "Upload photo", es: "Subir foto" },
  "newsdesk.photo.creditLabel": { ko: "사진 출처 (작가 · 사이트)", en: "Photo credit (creator · site)", es: "Crédito de la foto (autor · sitio)" },
  "newsdesk.photo.creditRequired": { ko: "사진 출처를 적어 주세요.", en: "Please add a photo credit.", es: "Añade el crédito de la foto." },
  "newsdesk.republish": { ko: "다시 발행", en: "Republish", es: "Volver a publicar" },
  // PROOF-FIX-1 — 노랑(D-126) 단추 둘 · [다시 발행]이 막힌 이유 줄(D-133)
  "newsdesk.proof.fix": { ko: "제안대로 고치기", en: "Apply suggestion", es: "Aplicar sugerencia" },
  "newsdesk.proof.keep": { ko: "그대로 두기", en: "Keep as is", es: "Dejar como está" },
  "newsdesk.republish.blocked": {
    ko: "처리하지 않은 경고가 남아 있어 다시 발행할 수 없습니다. 위쪽 경고를 모두 처리해 주세요.",
    en: "Can't republish. Some warnings are still open. Resolve every warning above first.",
    es: "No se puede volver a publicar. Quedan avisos sin resolver. Resuelve primero todos los avisos de arriba.",
  },
  // 추가지시1 결정 K — 편집 방침 화면
  "newsdesk.policy.title": { ko: "TIOZ 편집 방침", en: "TIOZ editorial rules", es: "Normas editoriales de TIOZ" },
  "newsdesk.policy.rule": { ko: "규칙", en: "Rule", es: "Norma" },
  "newsdesk.policy.reason": { ko: "이유", en: "Reason", es: "Motivo" },
  "newsdesk.policy.kinds": {
    ko: "쓸 기사 종류(비우면 전체)",
    en: "Article types (blank = all)",
    es: "Tipos de artículo (vacío = todos)",
  },
  "newsdesk.policy.add": { ko: "규칙 더하기", en: "Add rule", es: "Añadir norma" },
  "newsdesk.policy.remove": { ko: "규칙 빼기", en: "Remove rule", es: "Quitar norma" },
  "newsdesk.policy.count": { ko: "규칙 {n}/30", en: "Rules {n}/30", es: "Normas {n}/30" },
  // 기존 "저장" 문구(locker.save 와 같은 글)
  "newsdesk.save": { ko: "저장", en: "Save", es: "Guardar" },
} as const satisfies Record<string, Entry>;

export type MessageKey = keyof typeof MESSAGES;

/** Interpolate `{token}` occurrences from `vars`. Leaves unknown tokens intact. */
// tsconfig target 이 es5 라 /u 정규식 글자를 못 쓴다 — 생성자로 만든다(브라우저는 전부 지원).
// IMAGE-1 PR 3 — 승인 문구 "{대회 제목}" 처럼 낱말 사이 띄어쓰기 한 칸도 받는다.
const PLACEHOLDER = new RegExp("\\{([\\p{L}\\p{N}_]+(?: [\\p{L}\\p{N}_]+)*)\\}", "gu");

function interpolate(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  // IMAGE-1: 승인 문구의 한국어·스페인어 자리 표시({도메인} · {números})도 받는다.
  return template.replace(PLACEHOLDER, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}

/**
 * Pure message resolution. `entry[lang] || entry.en` guarantees es (and any
 * future partial locale) never renders blank or a raw key.
 */
export function resolveMessage(
  lang: Lang,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const entry: Entry = MESSAGES[key];
  // `||` (not `??`) so an empty-string locale value also falls back to en —
  // structurally guarantees the "never blank / never a raw key" invariant.
  const raw = entry[lang] || entry.en;
  return interpolate(raw, vars);
}
