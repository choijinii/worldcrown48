/**
 * 랜딩 페이지 대표 매치 — **5개(고정)** (LANDING-1 §4-3 · LANDING-PERF-1). 더 늘리지 않는다 — 새 대회가 생기면 5개 중 하나와 바꾼다.
 * **다음 토너먼트 때 이 파일과 `public/landing/` 그림만 바꾼다.** 지금 데이터는 4개(5번째는 그림이 오면 넣는다).
 *
 * - `tournamentId` — 실서비스 `tournaments`(status active)에서 제목으로 찾은 값(2026-12-06). [참가하기]가 `/arena/{id}` 로 간다.
 * - `title.ko` — 대표 승인 화면 제목(지시서 §4-3). 1번 · 3번은 대회 문서 제목과 다르다(화면 제목이 우선).
 *   `title.en` · `title.es` — 그 대회 문서의 `titleI18n` 글자 그대로.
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

function art(order: number): LandingMatch["art"] {
  const dir = `/landing/m${order}`;
  return { fA: `${dir}/fA.webp`, fB: `${dir}/fB.webp`, bA: `${dir}/bA.jpg`, bB: `${dir}/bB.jpg`, s: `${dir}/s.jpg` };
}

export const LANDING_MATCHES: readonly LandingMatch[] = [
  {
    order: 1,
    tournamentId: "XxMGGw1EXxMyh5wXW25N",
    title: {
      ko: "K-pop의 전설이 될 최고의 무대를 연출한 팀은 누구?",
      en: "The Greatest Stage to Become a Legend in K-pop! Which Team Will Be the Star?",
      es: "¡El mejor escenario que se convertirá en una leyenda del K-pop! ¿Cuál será el equipo protagonista?",
    },
    art: art(1),
    geo: { A: { w: 948, l: -97, t: -210 }, B: { w: 894, l: -92, t: -167 } },
    glow: "var(--landing-glow-1)",
  },
  {
    order: 2,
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
    order: 3,
    tournamentId: "OvXFybCuEUxXQZQCls9G",
    title: {
      ko: "2026년 가장 많은 사랑받은 남자 아티스트에게 크라운을!",
      en: "Crown the Most Beloved Male Artist of 2026! (Solo Artists & Group Members Included)",
      es: "¡Coronemos al artista masculino más amado de 2026! (Incluye miembros solistas y grupos)",
    },
    art: art(3),
    geo: { A: { w: 877, l: 0, t: -139 }, B: { w: 765, l: -42, t: -116 } },
    glow: "var(--landing-glow-3)",
  },
  {
    order: 4,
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

/**
 * 서버가 화면에 넘길 대표 매치 목록. 시험 빌드에서만 `LANDING_TEST_FIFTH=1` 이면 1번 매치를 복사해 5번째로 붙인다 —
 * 5개가 되어도 시간 · 자리 · 번호가 맞는지, 무거워지지 않는지 재기 위해서다. 실서비스에는 이 변수가 없다.
 */
export function landingMatchesFor(env: { LANDING_TEST_FIFTH?: string }): readonly LandingMatch[] {
  if (env.LANDING_TEST_FIFTH !== "1") return LANDING_MATCHES;
  return [...LANDING_MATCHES, { ...LANDING_MATCHES[0], order: 5 }];
}
