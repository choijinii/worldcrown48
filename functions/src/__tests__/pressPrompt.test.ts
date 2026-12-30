/**
 * PRESS-1 PR 1 · 3-2 — TIO 지시문(킥 v0.1 4절 전문 · 기사 뼈대 · 금지 낱말 · 최근 24시간 · 키워드 목록 · 3언어 JSON).
 */
import { describe, expect, it } from "vitest";
import {
  PRESS_KEYWORD_MEANING,
  PRESS_LENGTH_RULE,
  PRESS_MAX_TOKENS,
  PRESS_WRITING_RULES,
  buildPressPrompt,
} from "../core/pressPrompt";
import { PRESS_PHOTO_KEYWORDS } from "../_news/articleDoc";
import { EXTRA_WAR_WORDS, FORBIDDEN_WAR_WORDS, TIO_KIND_SKILLS, TIO_LAYER_LIMITS, type NewsPolicyLine } from "../core/tioKnowledge";
import { PRESS_KIND_SKILL } from "../core/pressChapter";

const KICK_V01_SECTION4 = [
  "사실(누가 · 무엇 · 언제 · 몇 위)만 가져오고, 남의 문장 · 표현 · 구성은 옮기지 않는다.",
  '서로 다른 매체 두 곳 이상에서 확인된 사실로 쓴다. 한 곳에만 있으면 "○○ 보도에 따르면"으로 밝힌다.',
  "따옴표 인용은 기사당 1~2개, 한 줄 이내.",
  '차트 인용(빌보드 등)은 필요한 순위 몇 개만 "빌보드 ○○ 차트(○월 ○일자) ○위" + 원문 링크. 차트 전체를 옮겨 싣지 않는다.',
  "확인 안 된 것 · 소문 · 사생활 · 추측은 쓰지 않는다. 날짜와 숫자는 출처와 대조.",
  "중국발 출처는 검증을 거쳐서만 쓴다(대표 소통 규칙 10).",
  "월크48 낱말 규칙 · 기사 뼈대(1절 11 · 12) 그대로.",
];

/** 대표 결정 2026-12-03 — 되묻기 고침 네 줄(글자 그대로). */
const NO_ASK_LINES = [
  "소식이 모자라면 검색어를 바꿔 더 찾는다. 최근 24시간 → 최근 7일 → 가장 최근의 큰 소식 순서로 넓힌다.",
  "찾은 사실(이름 · 곡명 · 숫자)을 검색어로 한 번 더 검색해 배경과 맥락을 더 찾는다.",
  "확인된 사실은 구체적으로 쓴다(이름 · 날짜 · 숫자 · 곡명 · 순위). 조심하는 것은 확인 안 된 내용뿐이다. 확인된 내용을 줄이지 않는다. 이 일은 자동으로 돈다. 사람에게 묻지 않고 찾은 사실로 기사를 끝낸다.",
  "기사 뼈대 = 앞 훅(lead) → 가운데 사실(paragraph) → 배경 → 킥(마지막 paragraph — 반전 · 콜백 · 의외의 강조 중 하나) → 끝 한 줄(closer).",
];

describe("되묻기 고침(대표 2026-12-03)", () => {
  it("3층 외신 장에 네 줄을 글자 그대로 · 옛 뼈대 줄은 없다", () => {
    for (const line of NO_ASK_LINES) expect(PRESS_KIND_SKILL).toContain(line);
    expect(PRESS_KIND_SKILL).not.toContain("기사 뼈대 = 앞 훅(lead) · 가운데 사실(paragraph) · 끝 한 줄(closer).");
    expect(PRESS_KIND_SKILL.length).toBeLessThanOrEqual(TIO_LAYER_LIMITS.kind);
  });

  it("조립된 지시문(매일 · 다시 쓰기)에도 네 줄이 있다", () => {
    for (const rewrite of [undefined, { oldTitle: "옛", oldText: "옛 본문", oldSources: [], note: "더 길게" }]) {
      const p = buildPressPrompt({ category: "kpop", todayKst: "2026-12-04", policyLines: [], rewrite });
      for (const line of NO_ASK_LINES) expect(p).toContain(line);
    }
  });
});

describe("PRESS_WRITING_RULES", () => {
  it("킥 v0.1 4절 일곱 줄을 글자 그대로 담는다", () => {
    for (const line of KICK_V01_SECTION4) expect(PRESS_WRITING_RULES).toContain(line);
  });
});

describe("buildPressPrompt", () => {
  const p = buildPressPrompt({ category: "kpop", todayKst: "2026-11-27", policyLines: [] });

  it("쓰기 규칙 · 기사 뼈대(훅 · 사실 · 끝 한 줄) · 최근 24시간 · 오늘 날짜", () => {
    expect(p).toContain(PRESS_WRITING_RULES);
    expect(p).toMatch(/훅/);
    expect(p).toMatch(/끝 한 줄/);
    expect(p).toContain("최근 24시간");
    expect(p).toContain("2026-11-27");
  });

  it("금지 낱말(LANGUAGE.md) + 전투 은유 금지어를 모두 적는다", () => {
    for (const w of ["표", "투표", "참가자", "후보자", "48명", "FIFA", ...FORBIDDEN_WAR_WORDS, ...EXTRA_WAR_WORDS]) {
      expect(p).toContain(w);
    }
  });

  it("그 분야의 키워드 목록만 적고 하나만 고르라고 한다", () => {
    for (const k of PRESS_PHOTO_KEYWORDS.kpop) expect(p).toContain(`${k}(`);
    expect(p).not.toContain("revenue");
    expect(p).toMatch(/하나만/);
    const c = buildPressPrompt({ category: "creator", todayKst: "2026-11-27", policyLines: [] });
    for (const k of PRESS_PHOTO_KEYWORDS.creator) expect(c).toContain(`${k}(`);
    expect(c).not.toContain("reverse-run");
  });

  it("CELEB 분야 풀이(쪽지 D-184) — 아이돌만 다루는 소식은 K-POP · 사진 키워드는 default 만", () => {
    const c = buildPressPrompt({ category: "celeb", todayKst: "2026-12-29", policyLines: [] });
    expect(c).toContain("분야: CELEB(배우 · 방송인 · 가수 등 국내외 유명인 — 아이돌만 다루는 소식은 K-POP)");
    expect(c).toContain("default(맞는 키워드가 없을 때)");
    expect(c).not.toContain("comeback(");
  });

  it("사생활 주제는 고르지 않는다 — 대표 문장(2026-11-26) 글자 그대로", () => {
    const rule =
      "열애 · 결혼 · 이혼 · 건강 · 가족 같은 사생활 소식은 기사의 주제로 고르지 않는다. 음악 · 활동 · 기록 · 사업 소식을 주제로 고른다. 다만 그런 기사 안에서, 본인이 공개 발표한 사실을 배경 설명으로 한두 문장 언급하는 것은 된다.";
    expect(p).toContain(rule);
    expect(buildPressPrompt({ category: "creator", todayKst: "2026-11-27", policyLines: [] })).toContain(rule);
  });

  it("키워드마다 뜻(킥 v0.2 키워드 폴더 표)을 붙이고 · 기사 중심 소식과 맞을 때만 고르게 한다", () => {
    for (const cat of ["kpop", "creator"] as const) {
      const q = buildPressPrompt({ category: cat, todayKst: "2026-11-27", policyLines: [] });
      for (const k of PRESS_PHOTO_KEYWORDS[cat]) {
        expect(PRESS_KEYWORD_MEANING[k], `${k} 뜻 없음`).toBeTruthy();
        expect(q).toContain(`${k}(${PRESS_KEYWORD_MEANING[k]})`);
      }
    }
    expect(PRESS_KEYWORD_MEANING["reverse-run"]).toBe("역주행");
    expect(PRESS_KEYWORD_MEANING.record).toBe("조회수·기록");
    expect(p).toMatch(/중심 소식/);
    expect(p).toMatch(/default/);
  });

  it("NEWS-10 — 한국어(ko) JSON 하나와 출처(검색 결과 주소만)를 요구한다 · 영어 · 스페인어 판은 쓰지 않게", () => {
    for (const k of ['"ko"', '"sources"', '"photoKeyword"']) expect(p).toContain(k);
    for (const k of ['"en"', '"es"']) expect(p).not.toContain(k);
    expect(p).toContain("한국어로만 쓴다");
    expect(p).toMatch(/검색 결과/);
  });

  it("다시 쓰기면 옛 본문 · 옛 출처 · 고칠 점을 함께 준다", () => {
    const r = buildPressPrompt({
      category: "creator",
      todayKst: "2026-11-27",
      policyLines: [],
      rewrite: {
        oldTitle: "옛 제목",
        oldText: "옛 본문 한 줄",
        oldSources: [{ outlet: "BBC", title: "기사", url: "https://bbc.com/a", readAt: "2026-11-27" }],
        note: "첫 문장을 더 짧게",
      },
    });
    expect(r).toContain("옛 제목");
    expect(r).toContain("옛 본문 한 줄");
    expect(r).toContain("https://bbc.com/a");
    expect(r).toContain("첫 문장을 더 짧게");
  });
});

// ── PRESS-1 PR 2a — 길이(결정 B · 대표 2026-11-27) ──────────────────────────
describe("buildPressPrompt — 길이 1,500자 · 7~8단락(PR 2a)", () => {
  const NO_FABRICATION =
    "사실이 모자라면 짧게 써도 된다. 길이를 채우려고 같은 말을 되풀이하거나 확인 안 된 내용을 지어내지 않는다.";
  const daily = buildPressPrompt({ category: "kpop", todayKst: "2026-11-28", policyLines: [] });
  const rewrite = buildPressPrompt({
    category: "creator",
    todayKst: "2026-11-28",
    policyLines: [],
    rewrite: { oldTitle: "옛", oldText: "옛 본문", oldSources: [], note: "더 길게" },
  });

  it("뼈대 = lead 1 → paragraph 5~7 → closer 1 (옛 1~4 는 없다)", () => {
    for (const p of [daily, rewrite]) {
      expect(p).toContain("맨 앞 lead 1개 → paragraph 5~7개(사이에 infographic 0~2개 — 숫자를 쓴 문단 뒤) → 맨 끝 closer 1개");
      expect(p).not.toContain("paragraph 1~4개");
    }
  });

  it("목표 = 한국어 본문 1,500자 안팎", () => {
    for (const p of [daily, rewrite]) expect(p).toContain("한국어 본문(제목 · 부제 제외) 1,500자 안팎");
  });

  it("'지어내지 않는다' 문장을 글자 그대로(PRESS_LENGTH_RULE 에도)", () => {
    expect(PRESS_LENGTH_RULE).toContain(NO_FABRICATION);
    for (const p of [daily, rewrite]) expect(p).toContain(NO_FABRICATION);
  });

  it("쓰기 한도 = 8,000 토큰(NEWS-10 — 한국어 하나 · 세 언어 때 16,000)", () => {
    expect(PRESS_MAX_TOKENS).toBe(8_000);
  });
});

// ── PRESS-1 PR 2-1 — 지식 층 연결(추가지시1 §2-4 · 2-5) · 단락 길이(대표 2026-12-01) ──────────
describe("buildPressPrompt — TIO 기본 지식 층(PR 2-1)", () => {
  const policy: NewsPolicyLine[] = [
    { text: "외신에만 쓰는 줄", reason: "r", addedAt: "2026-12-01", kinds: ["press"] },
    { text: "모든 기사 줄", reason: "r", addedAt: "2026-12-01" },
    { text: "개막에만 쓰는 줄", reason: "r", addedAt: "2026-12-01", kinds: ["open"] },
  ];
  const p = buildPressPrompt({ category: "kpop", todayKst: "2026-12-01", policyLines: policy });

  it("1층 사실표 → 2층 문체 → 3층 외신 장 → 4층 편집 방침 → 출력 모양 순서", () => {
    const order = ["[1층", "[2층", "[3층 · 외신 종합]", "[4층", '"photoKeyword": string'].map((m) => p.indexOf(m));
    for (const i of order) expect(i).toBeGreaterThanOrEqual(0);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("3층 외신 장 = TIO_KIND_SKILLS.press · 상한 3,000자 안", () => {
    expect(TIO_KIND_SKILLS.press).toBe(PRESS_KIND_SKILL);
    expect(PRESS_KIND_SKILL.length).toBeLessThanOrEqual(TIO_LAYER_LIMITS.kind);
    expect(PRESS_KIND_SKILL).toContain(PRESS_WRITING_RULES);
    expect(PRESS_KIND_SKILL).toContain(PRESS_LENGTH_RULE);
  });

  it("단락 길이 한 줄(대표 2026-12-01) · '짧게 써도 된다' 문장은 그대로", () => {
    expect(PRESS_LENGTH_RULE).toContain("단락마다 한국어 180~250자.");
    expect(p).toContain("단락마다 한국어 180~250자.");
    expect(p).toContain("사실이 모자라면 짧게 써도 된다. 길이를 채우려고 같은 말을 되풀이하거나 확인 안 된 내용을 지어내지 않는다.");
  });

  it("편집 방침 — 외신 줄 · 전체 줄은 들어가고 개막 줄은 빠진다", () => {
    expect(p).toContain("- 외신에만 쓰는 줄");
    expect(p).toContain("- 모든 기사 줄");
    expect(p).not.toContain("개막에만 쓰는 줄");
  });

  it("전투 은유 '전쟁'(EXTRA_WAR_WORDS)도 외신 금지 낱말에", () => {
    expect(p).toContain("전쟁");
  });

  it("키워드 목록 없는 새 분야 — 라벨은 카테고리 이름 · 키워드는 default 만", () => {
    const q = buildPressPrompt({ category: "kdrama", categoryLabel: "K-DRAMA(케이드라마)", todayKst: "2026-12-01", policyLines: [] });
    expect(q).toContain("분야: K-DRAMA(케이드라마)");
    expect(q).toContain("default(");
    expect(q).not.toContain("comeback(");
  });

  it("라벨을 안 주면 kpop · creator 는 지금 글자 · 그 밖은 id 대문자", () => {
    expect(p).toContain("분야: K-POP(케이팝 가수 · 그룹 · 음악 산업)");
    expect(buildPressPrompt({ category: "kdrama", todayKst: "2026-12-01", policyLines: [] })).toContain("분야: KDRAMA");
  });
});

// ── 원장 D-153(대표 2026-12-12 18:45) — 외신 손 생성 = 분야 + 주제 한 줄 ─────────────
describe("주제와 방향 한 줄(D-153)", () => {
  const base = { category: "kpop" as const, todayKst: "2026-12-12", policyLines: [] };
  it("주제가 있으면 — 그 글자 그대로 · 검색과 기사를 그 주제에 집중 · 모자라면 짧게, 지어내지 않는다", () => {
    const p = buildPressPrompt({ ...base, topic: "블랙핑크 월드투어 서울 공연" });
    expect(p).toContain("주제와 방향(발행인이 짚은 것): 블랙핑크 월드투어 서울 공연");
    expect(p).toContain("이번 일은 이 주제 하나에 집중한다. 검색어도 이 주제에서 고르고, 기사도 이 주제로 쓴다.");
    expect(p).toContain("이 주제로 찾은 사실이 모자라면 짧게 쓰고, 지어내지 않는다.");
  });
  it("주제가 비면(없음 · 빈 글자) 지시문은 지금과 한 글자도 다르지 않다 — 분야 전체", () => {
    const plain = buildPressPrompt(base);
    expect(buildPressPrompt({ ...base, topic: "" })).toBe(plain);
    expect(buildPressPrompt({ ...base, topic: "   " })).toBe(plain);
    expect(plain).not.toContain("주제와 방향");
  });
  it("주제가 있어도 매치 · 승패 금지 줄은 그대로 실린다", () => {
    const p = buildPressPrompt({ ...base, topic: "결승전 승부" });
    const plain = buildPressPrompt(base);
    const ban = plain.split("\n").filter((l) => /승패/.test(l));
    expect(ban.length).toBeGreaterThan(0);
    for (const line of ban) expect(p).toContain(line);
  });
});

describe("buildPressPrompt — 이름 표(2026-12-19 이름 고침)", () => {
  it("출력 칸에 names(읽은 출처의 공식 영문 표기)가 있고, 소리 나는 대로 만들지 말라는 줄이 있다", () => {
    const p = buildPressPrompt({ category: "creator", todayKst: "2026-12-19", policyLines: [] });
    expect(p).toContain('"names": [ { "ko": 한글 이름, "official": 공식 영문 표기 } ]');
    expect(p).toContain("읽은 출처에 영문 표기가 없으면 넣지 않는다");
    expect(p).toContain("소리 나는 대로 만들지 않는다");
  });
});

describe("buildPressPrompt — 그림 조각(NEWS-12 · D-172)", () => {
  it("7모양 줄 · 출처로 글에 적은 숫자만 · 순서에 infographic 0~2개", async () => {
    const { FIGURE_SPEC_LINES } = await import("../core/tioKnowledge");
    const p = buildPressPrompt({ category: "kpop", todayKst: "2026-12-25", policyLines: [] });
    for (const l of FIGURE_SPEC_LINES) expect(p).toContain(l);
    expect(p).toContain("외신 그림 숫자는 출처에서 읽어 기사 글(문단)에 적은 숫자만");
    expect(p).toContain("infographic 0~2개");
  });
});
