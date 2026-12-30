/**
 * pressPrompt — TIO 외신 종합 초안 지시문 (PRESS-1 PR 1 · 지시서 3-2 → PR 2-1 · 추가지시1 §2-4).
 *
 * PR 2-1 부터 TIO 기본 지식 다섯 층으로 조립한다(buildTioPrompt · kind "press"):
 *   1층 사실표 → 2층 문체(금지 낱말 · 전투 은유 FORBIDDEN_WAR_WORDS + EXTRA_WAR_WORDS) → 3층 외신 장(pressChapter.ts —
 *   킥 v0.1 4절 쓰기 규칙 전문 · 주제 · 뼈대 · 길이) → 4층 편집 방침("외신" 줄 · "전체" 줄) → 할 일(분야 · 오늘 날짜 ·
 *   다시 쓰기) → 데이터(사진 키워드 목록) → 출력 모양(한국어 JSON).
 * NEWS-10(원장 D-168) — 결과는 한국어(ko) 하나. 영어 · 스페인어는 [발행] 때 한국어 최종본으로 한 번 번역한다.
 */
import { pressKeywordsFor, type ArticleCategory, type ArticleSource } from "../_news/articleDoc";
import { FIGURE_SPEC_LINES, INFOGRAPHIC_MAX_PER_ARTICLE, buildTioPrompt, type NewsPolicyLine } from "./tioKnowledge";

export { PRESS_LENGTH_RULE, PRESS_TOPIC_RULE, PRESS_WRITING_RULES } from "./pressChapter";

/** 사진 키워드의 뜻 — 킥 v0.2 키워드 폴더 표 그대로. 키워드를 더하면 여기에도 한 줄(pressPrompt.test 가 막는다). */
export const PRESS_KEYWORD_MEANING: Readonly<Record<string, string>> = {
  default: "맞는 키워드가 없을 때",
  comeback: "컴백·신곡",
  chart: "차트",
  "reverse-run": "역주행",
  debut: "데뷔",
  stage: "무대",
  broadcast: "방송 출연",
  award: "시상식",
  concert: "콘서트·투어",
  fandom: "팬덤",
  challenge: "챌린지",
  record: "조회수·기록",
  collab: "협업",
  youtube: "유튜브",
  sns: "SNS",
  cover: "커버",
  revenue: "수익",
  business: "비즈니스",
  event: "행사",
};

const KNOWN_CATEGORY_LABEL: Readonly<Record<string, string>> = {
  kpop: "K-POP(케이팝 가수 · 그룹 · 음악 산업)",
  creator: "CREATOR(유튜버 · 스트리머 · 틱톡 등 온라인 크리에이터)",
  celeb: "CELEB(배우 · 방송인 · 가수 등 국내외 유명인 — 아이돌만 다루는 소식은 K-POP)",
};

/**
 * 지시문의 "분야:" 글자. kpop · creator · celeb 은 풀이 붙은 지금 글자, 새 분야는 카테고리 이름("K-DRAMA(케이드라마)"),
 * 이름을 못 받으면 id 대문자.
 */
export function pressCategoryLabel(category: ArticleCategory, name?: { ko?: string; en?: string } | null): string {
  if (Object.prototype.hasOwnProperty.call(KNOWN_CATEGORY_LABEL, category)) return KNOWN_CATEGORY_LABEL[category];
  const en = (name?.en ?? "").trim();
  const ko = (name?.ko ?? "").trim();
  if (!en) return category.toUpperCase();
  return ko && ko.toUpperCase() !== en.toUpperCase() ? `${en.toUpperCase()}(${ko})` : en.toUpperCase();
}

/**
 * 쓰기 한도 — 한국어 1,500자 기사 + JSON 이 잘리지 않게. 세 언어를 쓰던 때 16,000(PR 2a) → NEWS-10 한국어 하나라 8,000.
 * 검색 결과는 읽기 쪽이라 여기 안 든다.
 */
export const PRESS_MAX_TOKENS = 8_000;

export interface PressRewriteInput {
  oldTitle: string;
  oldText: string;
  oldSources: ArticleSource[];
  note: string;
}

const PRESS_OUTPUT_SPEC = [
  "출력은 JSON 객체 하나로만(앞뒤에 다른 글 없이):",
  "{",
  '  "ko": { "title": string, "subhead": string, "blocks": Block[] },',
  '  "sources": [ { "outlet": 매체 이름, "title": 기사 제목, "url": 주소 } ],',
  '  "photoKeyword": string,',
  '  "names": [ { "ko": 한글 이름, "official": 공식 영문 표기 } ]',
  "}",
  `Block 은 이 순서로만: 맨 앞 lead 1개 → paragraph 5~7개(사이에 infographic 0~${INFOGRAPHIC_MAX_PER_ARTICLE}개 — 숫자를 쓴 문단 뒤) → 맨 끝 closer 1개.`,
  '  { "type":"lead", "text": 훅 } · { "type":"paragraph", "text": 사실 } · { "type":"closer", "text": 끝 한 줄 }',
  ...FIGURE_SPEC_LINES,
  "  외신 그림 숫자는 출처에서 읽어 기사 글(문단)에 적은 숫자만 — 출처에서 읽었어도 글에 적지 않은 숫자 · 출처에 없는 숫자는 그림에 넣지 않는다.",
  "한국어로만 쓴다(영어 · 스페인어 판은 쓰지 않는다 — 발행 때 따로 번역한다). 고유명사는 영문 원형 그대로 둔다.",
  '"sources" 에는 이번에 웹 검색 결과로 실제로 읽은 기사의 주소만 넣는다. 검색 결과에 없던 주소를 지어내지 않는다.',
  '"names" 에는 기사에 나온 사람 · 그룹 · 채널 · 작품 이름의 공식 영문 표기를 읽은 출처에 나온 그대로 넣는다(발행 때 번역이 이 철자를 쓴다).',
  "  읽은 출처에 영문 표기가 없으면 넣지 않는다. 한글 이름을 소리 나는 대로 만들지 않는다.",
].join("\n");

/** 원장 D-153 — 초안 근거 칸에 남기는 주제 줄의 이름(승인 문구 "주제와 방향"). 다시 쓰기는 이 줄을 읽어 주제를 이어 간다. */
export const PRESS_TOPIC_EVIDENCE_LABEL = "주제와 방향";

export function buildPressPrompt(args: {
  category: ArticleCategory;
  /** "분야:" 글자 — 없으면 pressCategoryLabel(category). */
  categoryLabel?: string;
  /** 오늘(KST · YYYY-MM-DD). */
  todayKst: string;
  /** 4층 — config/newsPolicy 줄 전체(외신 · 전체 줄만 고르는 일은 buildTioPrompt 가 한다). */
  policyLines: readonly NewsPolicyLine[];
  rewrite?: PressRewriteInput;
  /**
   * 원장 D-153 — 발행인이 짚은 주제 한 줄(손 생성만). 비면 지시문은 지금과 한 글자도 다르지 않다(분야 전체).
   * 검색 상한 · 한 달 한도 · 매치 · 승패 금지 · "모자라면 짧게"는 주제가 있어도 그대로다.
   */
  topic?: string;
}): string {
  const keywords = pressKeywordsFor(args.category);
  const topic = (args.topic ?? "").trim();
  const task = [
    "[할 일]",
    `분야: ${args.categoryLabel ?? pressCategoryLabel(args.category)}`,
    ...(topic
      ? [
          `주제와 방향(발행인이 짚은 것): ${topic}`,
          "이번 일은 이 주제 하나에 집중한다. 검색어도 이 주제에서 고르고, 기사도 이 주제로 쓴다.",
          "이 주제로 찾은 사실이 모자라면 짧게 쓰고, 지어내지 않는다.",
        ]
      : []),
    `오늘 날짜(KST): ${args.todayKst} — 오늘 날짜 기준 최근 24시간 소식을 먼저 찾는다. 없으면 가장 최근의 큰 소식.`,
    '팬의 선택을 셀 때는 "선택"이라고 쓴다.',
  ];
  if (args.rewrite) {
    const r = args.rewrite;
    task.push(
      "",
      "이번 일은 다시 쓰기다. 아래 옛 초안을 발행인의 고칠 점에 맞춰 새로 쓴다. 필요하면 다시 검색해도 된다.",
      `옛 제목: ${r.oldTitle}`,
      "옛 본문:",
      r.oldText,
      "옛 출처:",
      ...r.oldSources.map((s) => `  - ${s.outlet} · ${s.title} · ${s.url}`),
      `발행인의 고칠 점: ${r.note}`,
      "옛 출처 주소를 다시 쓰려면 이번에 검색해 결과로 다시 읽어야 한다(검색 결과에 있는 주소만 남는다).",
      // NEWS-4 PR 4a(원장 D-137) — TIO 답: 뉴스데스크의 고칠 점 입력 칸 위에 보인다.
      'JSON 맨 바깥에 "rewriteReply": string 칸을 더한다 — 고칠 점을 받아 무엇을 어떻게 고쳤는지 발행인에게 한국어 한두 문장으로 답한다(300자 안 · 하지 못한 것이 있으면 그것도 적는다).',
    );
  }
  const data = [
    `사진 키워드: 아래 목록에서 하나만 골라 "photoKeyword" 에 넣는다. 괄호 안이 그 키워드의 뜻이다.`,
    `  ${keywords.map((k) => `${k}(${PRESS_KEYWORD_MEANING[k] ?? k})`).join(", ")}`,
    "  기사의 중심 소식(제목과 첫 문장이 말하는 일)과 뜻이 맞는 키워드를 고른다. 본문에 숫자나 낱말이 한 번 나온다고 그 키워드를 고르지 않는다.",
    "  중심 소식과 뜻이 맞는 키워드가 없으면 default 를 고른다.",
  ];
  return buildTioPrompt({
    kind: "press",
    task: task.join("\n"),
    policyLines: args.policyLines,
    data: data.join("\n"),
    outputSpec: PRESS_OUTPUT_SPEC,
  });
}
