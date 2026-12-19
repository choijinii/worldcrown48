/**
 * 원장 D-155 보충(대표 결정 2026-12-19) — 뉴스 한국어 본문의 모든 문장은 "-습니다 · -ㅂ니다"로 끝낸다.
 * 발행 전 검사 노랑 하나: 한국어 본문(리드 · 문단 · 클로저 · 요약 띠 설명 · 인포그래픽 설명)에 "-다."로 끝난 문장이 있으면 노랑
 * (발행은 막지 않음 — D-168). 제목 · 부제는 보지 않는다.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PROOF_REASON, findPlainEndings, politeEnding } from "../core/newsStyleCheck";
import { mergeProof, planProofResolve, runProofCheck } from "../core/newsProofCore";
import type { ArticleBlock } from "../_news/articleDoc";

const doc = (ko: ArticleBlock[], extra: Record<string, unknown> = {}) => ({
  title: { ko: "이즈나, 첫 차트 1위", en: "", es: "" },
  subhead: { ko: "팬이 고른 이름이 모였다", en: "", es: "" },
  body: { ko, en: [], es: [] },
  ...extra,
});

describe("politeEnding — '-다' 낱말을 '-습니다 · -ㅂ니다'로", () => {
  it.each([
    ["모였다.", "모였습니다."],
    ["있다.", "있습니다."],
    ["많다.", "많습니다."],
    ["먹는다.", "먹습니다."],
    ["한다.", "합니다."],
    ["된다.", "됩니다."],
    ["이다.", "입니다."],
    ["크다.", "큽니다."],
    ["아니다.", "아닙니다."],
    ["만들다.", "만듭니다."],
    ["1위였다.", "1위였습니다."],
    ["(최고였다.", "(최고였습니다."],
  ])("%s → %s", (from, to) => {
    expect(politeEnding(from)).toBe(to);
  });
});

describe("이유 줄", () => {
  it("대표 승인 문구", () => expect(STYLE_PROOF_REASON).toBe("기사 본문 문장은 '-습니다'로 끝냅니다"));
});

describe("findPlainEndings — 한국어 본문의 '-다.' 문장", () => {
  it("리드 · 문단 · 클로저에서 '-다.'로 끝난 문장을 문장마다 하나씩 잡는다", () => {
    const d = doc([
      { type: "lead", text: "이즈나가 첫 차트 1위에 올랐다. 팬들이 모였습니다." },
      { type: "paragraph", text: "Crown Score 는 812점이다. 선택율도 높았다." },
      { type: "closer", text: "다음 발표가 기다려진다." },
    ]);
    expect(findPlainEndings(d)).toEqual([
      { lang: "ko", field: "body.0", original: "올랐다.", suggestion: "올랐습니다.", reason: STYLE_PROOF_REASON },
      { lang: "ko", field: "body.1", original: "812점이다.", suggestion: "812점입니다.", reason: STYLE_PROOF_REASON },
      { lang: "ko", field: "body.1", original: "높았다.", suggestion: "높았습니다.", reason: STYLE_PROOF_REASON },
      { lang: "ko", field: "body.2", original: "기다려진다.", suggestion: "기다려집니다.", reason: STYLE_PROOF_REASON },
    ]);
  });
  it("'-습니다 · -ㅂ니다'로 끝난 문장 · 문장 가운데 '다' · 따옴표 안 '-다'(문장 끝 아님)는 잡지 않는다", () => {
    const d = doc([
      { type: "paragraph", text: "팬들은 \"사랑한다\"고 외쳤습니다. 다 함께 모였습니다. 다다른 곳입니다." },
      { type: "closer", text: "이제 시작입니다." },
    ]);
    expect(findPlainEndings(d)).toEqual([]);
  });
  it("문장 끝 '다.' 뒤에 닫는 따옴표 · 괄호가 와도 잡는다", () => {
    const d = doc([{ type: "paragraph", text: "한 팬은 \"끝까지 함께한다.\" 라고 남겼습니다." }]);
    expect(findPlainEndings(d)).toEqual([{ lang: "ko", field: "body.0", original: "함께한다.", suggestion: "함께합니다.", reason: STYLE_PROOF_REASON }]);
  });
  it("요약 띠 설명 · 인포그래픽 설명(제목 아래 · 그림 아래 · 목록 글)을 본다 · 요약 띠 머리 글자 · 제목 · 그림 제목 · 항목 이름은 보지 않는다", () => {
    const d = doc([
      { type: "hero", kicker: "핵심이다.", title: "세 가지가 달라졌다.", subtitle: "팬이 고른 이름이 모였다." },
      { type: "infographic", chart: "bar", title: "점수가 올랐다.", desc: "12월 발표 기준이다.", note: "점수는 0~1000이다.", items: [{ label: "이즈나다.", value: 812 }, { label: "IVE", value: 700 }] },
      { type: "infographic", chart: "list", title: "세 장면", items: [{ label: "첫째다.", text: "무대가 빛났다." }, { label: "둘째", text: "노래가 남았습니다." }] },
    ] as ArticleBlock[]);
    expect(findPlainEndings(d).map((f) => [f.field, f.original])).toEqual([
      ["body.0", "모였다."],
      ["body.1", "기준이다."],
      ["body.1", "0~1000이다."],
      ["body.2", "빛났다."],
    ]);
  });
  it("제목 · 부제 · 영어 · 스페인어 판은 보지 않는다", () => {
    const d = { ...doc([]), body: { ko: [], en: [{ type: "lead", text: "Lorem ipsum dolor sit amet, dictum est nunc da." }], es: [] } };
    expect(findPlainEndings(d)).toEqual([]);
  });
  it("같은 조각에 같은 문장 끝이 두 번이면 노랑은 하나", () => {
    const d = doc([{ type: "paragraph", text: "무대가 빛났다. 다시 봐도 빛났다." }]);
    expect(findPlainEndings(d)).toHaveLength(1);
  });
});

describe("노랑에 합치기 — AI 노랑과 함께 · AI 가 꺼져도", () => {
  const d = doc([{ type: "lead", text: "이즈나가 1위에 올랐다." }]);
  it("mergeProof — 한국어 판을 다시 볼 때 '-다.' 노랑을 더한다(남음 → proofBlocked 표시 · 발행은 D-168 대로 막지 않음)", () => {
    const p = mergeProof(d, ["ko"], [], 1);
    expect(p.proofItems.map((i) => [i.original, i.suggestion, i.state])).toEqual([["올랐다.", "올랐습니다.", "open"]]);
    expect(p.proofStatus).toBe("done");
  });
  it("AI 가 실패 · 꺼져도(unavailable) '-다.' 노랑은 남는다", () => {
    const p = mergeProof(d, ["ko"], null, 1);
    expect(p.proofStatus).toBe("unavailable");
    expect(p.proofItems.map((i) => i.original)).toEqual(["올랐다."]);
  });
  it("AI 가 같은 곳을 같은 제안으로 잡았으면 하나만", () => {
    const p = mergeProof(d, ["ko"], [{ lang: "ko", field: "body.0", original: "올랐다.", suggestion: "올랐습니다.", reason: "문체" }], 1);
    expect(p.proofItems).toHaveLength(1);
  });
  it("[그대로 두기] 한 '-다.' 노랑은 다시 검사에서도 kept", () => {
    const p = mergeProof({ ...d, proofKept: ["ko|올랐다.|올랐습니다."] }, ["ko"], [], 1);
    expect(p.proofItems[0].state).toBe("kept");
  });
  it("[제안대로 고치기] → 그 조각의 문장 끝이 '-습니다'로", () => {
    const p = mergeProof(d, ["ko"], [], 1);
    const plan = planProofResolve({ ...d, ...p }, { itemId: p.proofItems[0].id, action: "fix" }, "u", 2);
    expect(plan.ok && (plan.patch.body?.ko[0] as { text: string }).text).toBe("이즈나가 1위에 올랐습니다.");
  });
  it("runProofCheck — 시험 서버(AI 꺼짐 · 상한)에서도 '-다.' 노랑을 적는다", async () => {
    const p = await runProofCheck(d, { reserveCall: async () => false, createMessage: async () => "", nowMs: () => 1 });
    expect(p?.proofItems.map((i) => i.original)).toEqual(["올랐다."]);
  });
});
