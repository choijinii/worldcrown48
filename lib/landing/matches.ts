/**
 * 랜딩 페이지 대표 매치 — **5개(고정)** (LANDING-1 §4-3 · LANDING-PERF-1). 더 늘리지 않는다 — 새 대회가 생기면 5개 중 하나와 바꾼다.
 * **다음 토너먼트 때 이 파일과 `public/landing/` 그림만 바꾼다.** 떠오르는 순서 = 이 배열 순서(`order`). 그림 폴더 번호는 순서와 따로다.
 * 1번 = '체포하겠어' 커버(LANDING-ARREST-1 · 2027-01-02 · 그림 폴더 m7) · 2번 = 라이징 스타(이미지 대회 · m6) · 3번 = 베스티 커버(m5) ·
 * 4 · 5번 = 런칭 대회 둘(m2 · m4 · 2026-12-31 마감 — 화면에는 나오지 않는다).
 * 뺀 대회 = 남자 아티스트(2026-12-30) · 전설 무대(2027-01-02 · 마감된 셋 중 판수가 가장 적음) — 그림 폴더 m3 · m1 은 남겨 둔다.
 *
 * - `tournamentId` — 실서비스 `tournaments`(status active)에서 제목으로 찾은 값(4 · 5번 2026-12-06 · 3번 2026-12-14 · 2번 2026-12-30 · 1번 2027-01-02). [참가하기]가 `/arena/{id}` 로 간다.
 * - `title.ko` — 4 · 5번은 대표 승인 화면 제목(LANDING-1 지시서 §4-3).
 *   1~3번은 대회 문서 제목 그대로. `title.en` · `title.es` — 1 · 2 · 4 · 5번은 그 대회 문서의 `titleI18n` 글자 그대로(새로 번역하지 않는다).
 *   3번 영어 · 스페인어는 대표가 고친 글자(2026-12-15) — 대회 문서 `titleI18n`(자동 번역)과 다르다. 대회 문서는 따로 고친다.
 * - `art` — 그림 재료. fA · fB = 오려 낸 엔트리(왼쪽 · 오른쪽) · bA · bB = 엔트리를 지우고 메운 배경 · s = 두 엔트리 붙인 그림 960×540.
 *   `baked: true` = 가장자리 흐림을 그림에 미리 넣은 그림(알파 webp) — 이 매치는 화면에서 가림막(mask)을 쓰지 않는다.
 *   없거나 false 면 지금처럼 가림막으로 흐린다.
 *   만드는 도구 = 대표 폴더 `outputs/landing-captures/_system/make_landing_assets.py`.
 * - `geo` — 그림 자리 값(재료의 `geo.json`): 720×430 반쪽 창 안에서 그림의 너비 `w` · 왼쪽 `l` · 위 `t`(px).
 * - `glow` — 무대 뒤에 번지는 빛 색 토큰(app/globals.css).
 *
 * 엔트리 이름은 화면에 쓰지 않는다(대표 2026-12-05) — 여기에도 두지 않는다.
 */
export type LandingLang = "ko" | "en" | "es";

export interface LandingGeo {
  w: number;
  l: number;
  t: number;
}

export interface LandingMatch {
  order: 1 | 2 | 3 | 4 | 5;
  tournamentId: string;
  title: Record<LandingLang, string>;
  art: { fA: string; fB: string; bA: string; bB: string; s: string; baked?: boolean };
  geo: { A: LandingGeo; B: LandingGeo };
  glow: string;
}

/** 그림 폴더 `public/landing/m{folder}/` — 폴더 번호는 떠오르는 순서와 따로다. */
function art(folder: number): LandingMatch["art"] {
  const dir = `/landing/m${folder}`;
  return { fA: `${dir}/fA.webp`, fB: `${dir}/fB.webp`, bA: `${dir}/bA.jpg`, bB: `${dir}/bB.jpg`, s: `${dir}/s.jpg` };
}

export const LANDING_MATCHES: readonly LandingMatch[] = [
  {
    order: 1,
    tournamentId: "TKxEtZwkEEkGGOAxXgzs",
    title: {
      ko: "아일릿 '체포하겠어' 커버 댄스 최강전 48",
      en: "ILLIT 'You're Under Arrest' Cover Dance Championship 48",
      es: "ILLIT 'You're Under Arrest' - Torneo de Covers de Baile 48",
    },
    // 영상 대회 · 팀 전원 전신(왼쪽 4명 · 오른쪽 5명 · 대표 합격 2027-01-02). 그림 모두 880×690 · 아래 흐림이 그림 안에 들어 있다.
    // 높이 든 손은 판 위 약 112px 까지 올라오고, 왼쪽 팀은 장화에서 끝난다 — 정상이다(자르지 않는다).
    art: art(7),
    geo: { A: { w: 880, l: -80, t: -260 }, B: { w: 880, l: -80, t: -260 } },
    glow: "var(--landing-glow-7)",
  },
  {
    order: 2,
    tournamentId: "wnOUAYRlSph66q9ihguH",
    title: {
      ko: "2027년이 가장 기대되는 K-pop 라이징 스타는 누구일까?",
      en: "Who is the K-pop Rising Star You're Most Excited About in 2027?",
      es: "¿Quién es la K-pop Rising Star más esperada en 2027?",
    },
    // 이미지 대회 · 상반신 그림 · 밝은 배경(대표 합격 2026-12-30). 그림 모두 880×690 · 아래 흐림이 그림 안에 들어 있다.
    art: art(6),
    geo: { A: { w: 880, l: -80, t: -260 }, B: { w: 880, l: -80, t: -260 } },
    glow: "var(--landing-glow-6)",
  },
  {
    order: 3,
    tournamentId: "tuINHUkLVJOrQQCTXzmW",
    title: {
      ko: "13년 만의 역주행! 베스티 '연애의 조건' 커버 댄스 최강전 48",
      en: "A Comeback After 13 Years! BESTIE 'Love Options' Cover Dance Championship 48",
      es: "¡Regreso tras 13 años! Campeonato de Cover Dance 'Love Options' de BESTIE 48",
    },
    // 엔트리 · 배경 그림 모두 880×690 · 아래 흐림이 그림 안에 들어 있다 · 양 끝 멤버는 틀 밖으로 나간다(대표 2026-12-14).
    art: art(5),
    geo: { A: { w: 880, l: -80, t: -260 }, B: { w: 880, l: -80, t: -260 } },
    glow: "var(--landing-glow-5)",
  },
  {
    order: 4,
    tournamentId: "XF9qSbsbpxibPjye3Tf8",
    title: {
      ko: "4·5세대 아이돌 중 올 한 해 최고의 퍼포먼스를 보여준 아티스트는 누구일까?",
      en: "Who is the 4th and 5th generation idol that showed the best performance this year?",
      es: "¿Cuál es el artista que ha mostrado la mejor performance en el 2026 entre los ídolos de 4ª y 5ª generación?",
    },
    art: art(2),
    geo: { A: { w: 720, l: 0, t: -94 }, B: { w: 720, l: 0, t: -110 } },
    glow: "var(--landing-glow-2)",
  },
  {
    order: 5,
    tournamentId: "ELDhvFlYtUtt4KQwlKhr",
    title: {
      ko: "올 한 해 가장 빛난 K-pop 댄스 크루는 누구일까?",
      en: "Which K-pop dance crew shined the brightest this year?",
      es: "¿Cuál fue el crew de danza K-pop más brillante de este año?",
    },
    art: art(4),
    geo: { A: { w: 848, l: -63, t: -212 }, B: { w: 890, l: -94, t: -210 } },
    glow: "var(--landing-glow-4)",
  },
];

/** 대표 매치는 많아야 5개(고정). */
export const LANDING_MATCH_MAX = 5;
