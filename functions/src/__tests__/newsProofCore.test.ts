/**
 * NEWS-3 PR 3b · 결정 Q(대표 승인 2026-11-30) — 발행 전 검사: 맞춤법 · 다국어 번역 감사.
 *   빨강(발행 잠금) = 세 언어 판의 숫자 · 이름 불일치(lang_mismatch · 코드가 맞대 봄)
 *   노랑(확인 필요) = 맞춤법 · 띄어쓰기 · 철자 · 번역 뜻 차이(AI) — [제안대로 고치기] 또는 [그대로 두기]로 처리돼야 발행
 */
import { describe, expect, it } from "vitest";
import { checkDraftText, findLangMismatch } from "../core/newsCheck";
import {
  PROOF_DAILY_LIMIT,
  buildProofPrompt,
  mergeProof,
  parseProofReply,
  planProofResolve,
  proofLangsToRun,
  proofItemId,
} from "../core/newsProofCore";
import type { ArticleBlock } from "../_news/articleDoc";

const L = (ko: string, en: string, es: string) => ({ ko, en, es });
const B = (ko: string, en: string, es: string): { ko: ArticleBlock[]; en: ArticleBlock[]; es: ArticleBlock[] } => ({
  ko: [{ type: "lead", text: ko }],
  en: [{ type: "lead", text: en }],
  es: [{ type: "lead", text: es }],
});
const art = (ko: string, en: string, es: string) => ({ title: L("제목", "Title", "Título"), subhead: L("", "", ""), body: B(ko, en, es) });

describe("빨강 — 세 언어 판 숫자 · 이름 맞대기(lang_mismatch)", () => {
  it("숫자가 한 판에 없으면 잡힌다 · 천 단위 · 소수점 표기 차이는 같은 수", () => {
    expect(findLangMismatch(art("Crown Score 812 · 선택율 64.2%", "Crown Score 812 and Picks 64.2%", "Crown Score 812 y Elecciones 64,2 %"))).toEqual([]);
    expect(findLangMismatch(art("참여 팬 1,204명", "1,204 fans", "1.204 fans"))).toEqual([]);
    expect(findLangMismatch(art("Crown Score 812", "Crown Score 821", "Crown Score 812"))).toEqual([{ rule: "lang_mismatch", lang: "en", field: "article", match: "812" }]);
  });
  it("한국어 판의 영문 이름(엔트리 · 대회)이 다른 판에 없으면 잡힌다", () => {
    expect(findLangMismatch(art("IVE의 Wonyoung 이 1위", "IVE's Wonyoung leads", "Wonyoung de IVE lidera"))).toEqual([]);
    expect(findLangMismatch(art("IVE의 Wonyoung 이 1위", "IVE leads", "Wonyoung de IVE lidera"))).toEqual([{ rule: "lang_mismatch", lang: "en", field: "article", match: "Wonyoung" }]);
  });
  // 2026-12-06 K-POP 외신 초안(20261206-262bd1) — 빨강 다섯 줄 "soon'" · "IT'" · "2027" 이 잘못 걸렸다
  it("따옴표로 감싼 영문 이름 — 끝 따옴표를 떼고 맞댄다('coming soon' · 'RUN IT'은)", () => {
    expect(
      findLangMismatch(
        art(
          "공식 채널에 'coming soon' 문구가 떴고, 월드투어 'RUN IT'은 이어진다",
          'The channels posted a "coming soon" image as the RUN IT tour goes on',
          'Publicaron una imagen de "coming soon" y la gira RUN IT continúa',
        ),
      ),
    ).toEqual([]);
  });
  it("이름 끝 하이픈 · & 도 떼고 맞댄다", () => {
    expect(findLangMismatch(art("BTS-정국 · Kids&친구", "BTS and Jungkook, Kids and friends", "BTS y Jungkook, Kids y amigos"))).toEqual([]);
  });
  it("따옴표 안 이름이 정말 없으면 따옴표 없는 이름으로 잡힌다", () => {
    expect(findLangMismatch(art("공식 채널에 'coming soon' 문구가 떴다", "The channels posted a coming image", 'Publicaron una imagen de "coming soon"'))).toEqual([{ rule: "lang_mismatch", lang: "en", field: "article", match: "soon" }]);
  });
  it("수 바로 뒤에 쉼표 · 마침표가 와도 같은 수로 읽는다(2, 2027, at · No. 178.)", () => {
    expect(findLangMismatch(art("2027년 1월 1일과 2일 공연", "concerts on January 1 and 2, 2027, at Gocheok Sky Dome", "los días 1 y 2 de enero de 2027."))).toEqual([]);
    expect(findLangMismatch(art("'BREAK EVEN'이 178위", "'BREAK EVEN' ranked No. 178.", "'BREAK EVEN' ocupó el puesto 178."))).toEqual([]);
    expect(findLangMismatch(art("Crown Score 405를 기록 · 선택율 75.0%", "a Crown Score of 405, with a Pick rate of 75.0%.", "un Crown Score de 405, con 75,0 %."))).toEqual([]);
  });
  it("문장 끝의 수도 다르면 잡힌다", () => {
    expect(findLangMismatch(art("Crown Score는 812.", "Crown Score of 821.", "Crown Score de 812."))).toEqual([{ rule: "lang_mismatch", lang: "en", field: "article", match: "812" }]);
  });
  it("checkDraftText 가 함께 적는다(빨강)", () => {
    const w = checkDraftText(art("Crown Score 812", "Crown Score 821", "Crown Score 812"));
    expect(w).toContainEqual({ rule: "lang_mismatch", lang: "en", field: "article", match: "812" });
  });
});

const doc = (ko: string, extra: Record<string, unknown> = {}) => ({ ...art(ko, "The fans chose", "Los fans eligieron"), ...extra });

describe("노랑 — 어느 판을 다시 볼지 · AI 지시 · 답 읽기", () => {
  it("NEWS-10(D-168) — 한국어 판만 본다 · 검사한 판과 같으면 다시 부르지 않음 · 영어 · 스페인어가 바뀌어도 부르지 않음", () => {
    const d = doc("팬들이 골랐다");
    expect(proofLangsToRun(d)).toEqual(["ko"]);
    const m = mergeProof(d, ["ko"], [], 1);
    const after = { ...d, ...m };
    expect(proofLangsToRun(after)).toEqual([]);
    expect(proofLangsToRun({ ...after, body: { ...after.body, en: [{ type: "lead", text: "Fans chose" }] } })).toEqual([]);
    expect(proofLangsToRun({ ...after, title: { ...(after.title as object), ko: "새 제목" } })).toEqual(["ko"]);
  });
  it("AI 지시 — 그 판들의 글 · 한국어 원문 · 답 모양(JSON)", () => {
    const p = buildProofPrompt(doc("팬들이 골랐다"), ["en"]);
    expect(p).toContain("The fans chose");
    expect(p).toContain("팬들이 골랐다");
    expect(p).toContain('"items"');
  });
  it("답 읽기 — 모양이 틀린 줄은 버리고 요청한 판만", () => {
    const items = parseProofReply(
      JSON.stringify({ items: [
        { lang: "ko", field: "body.0", original: "골랐다", suggestion: "골랐다.", reason: "마침표" },
        { lang: "en", field: "title", original: "Tilte", suggestion: "Title", reason: "철자" },
        { lang: "ko", field: "body.0" },
      ] }),
      ["ko"],
    );
    expect(items).toEqual([{ lang: "ko", field: "body.0", original: "골랐다", suggestion: "골랐다.", reason: "마침표" }]);
    expect(parseProofReply("엉망", ["ko"])).toBeNull();
  });
});

describe("노랑 — 합치기 · 처리 · 잠금", () => {
  const item = { lang: "ko" as const, field: "body.0", original: "골랐다", suggestion: "골랐습니다", reason: "높임" };
  it("새 노랑은 남음(open) → 잠김 · 바뀌지 않은 판의 노랑은 그대로", () => {
    const d = doc("팬들이 골랐다");
    const m1 = mergeProof(d, ["ko", "en", "es"], [item, { ...item, lang: "en", original: "chose", suggestion: "picked" }], 1);
    expect(m1.proofBlocked).toBe(true);
    expect(m1.proofItems.map((i) => [i.lang, i.state])).toEqual([["ko", "open"], ["en", "open"]]);
    const m2 = mergeProof({ ...d, ...m1 }, ["ko"], [], 2);
    expect(m2.proofItems.map((i) => i.lang)).toEqual(["en"]);
  });
  it("[그대로 두기] → kept · 기록 · 다시 검사에서 같은 노랑이 나와도 kept", () => {
    const d = doc("팬들이 골랐다");
    const m1 = mergeProof(d, ["ko", "en", "es"], [item], 1);
    const id = proofItemId(item);
    const r = planProofResolve({ ...d, ...m1 }, { itemId: id, action: "keep" }, "op", 5);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.proofItems![0]).toMatchObject({ state: "kept", by: "op", at: 5 });
    expect(r.patch.proofBlocked).toBe(false);
    const m2 = mergeProof({ ...d, ...m1, ...r.patch, body: { ...d.body, ko: [{ type: "lead", text: "팬들이 골랐다 !" }] } }, ["ko"], [item], 6);
    expect(m2.proofItems[0].state).toBe("kept");
    expect(m2.proofBlocked).toBe(false);
  });
  it("[제안대로 고치기] → 본문에 바른 글 · 같은 글이 여러 곳이면 all 로 모두", () => {
    const d = { ...doc("골랐다. 또 골랐다"), title: L("골랐다", "Title", "Título") };
    const m1 = mergeProof(d, ["ko", "en", "es"], [item], 1);
    const one = planProofResolve({ ...d, ...m1 }, { itemId: proofItemId(item), action: "fix" }, "op", 5);
    expect(one.ok && one.patch.body!.ko[0]).toEqual({ type: "lead", text: "골랐습니다. 또 골랐다" });
    const all = planProofResolve({ ...d, ...m1 }, { itemId: proofItemId(item), action: "fix", all: true }, "op", 5);
    expect(all.ok && all.patch.body!.ko[0]).toEqual({ type: "lead", text: "골랐습니다. 또 골랐습니다" });
    expect(all.ok && all.patch.title).toEqual(L("골랐습니다", "Title", "Título"));
    expect(all.ok && all.patch.proofItems![0]).toMatchObject({ state: "fixed", by: "op" });
  });
  it("없는 노랑 · 이미 처리된 노랑 · 원래 글이 이제 없음 → 거절", () => {
    const d = doc("팬들이 골랐다");
    const m1 = mergeProof(d, ["ko", "en", "es"], [item], 1);
    expect(planProofResolve({ ...d, ...m1 }, { itemId: "x", action: "keep" }, "op", 1)).toEqual({ ok: false, code: "not-found" });
    const kept = planProofResolve({ ...d, ...m1 }, { itemId: proofItemId(item), action: "keep" }, "op", 1);
    if (!kept.ok) throw new Error("x");
    expect(planProofResolve({ ...d, ...m1, ...kept.patch }, { itemId: proofItemId(item), action: "keep" }, "op", 1)).toEqual({ ok: false, code: "already-resolved" });
    const gone = { ...d, ...m1, body: { ...d.body, ko: [{ type: "lead", text: "새 글" }] } };
    expect(planProofResolve(gone, { itemId: proofItemId(item), action: "fix" }, "op", 1)).toEqual({ ok: false, code: "text-changed" });
  });
  it("NEWS-5 — 노랑 지시에 그림 · 요약 띠 글자가 들어간다(번역 안 된 그림 글자를 잡는다) · 숫자는 넣지 않는다", () => {
    const fig = { type: "infographic", chart: "bar", title: "점수", desc: "12월", items: [{ label: "가수 A", value: 812 }, { label: "가수 B", value: 640 }] } as ArticleBlock;
    const d = { title: L("제목", "Title", "Título"), subhead: L("", "", ""), body: { ko: [fig], en: [fig], es: [fig] } };
    const p = buildProofPrompt(d, ["en"]);
    expect(p).toContain("body.0: 점수 / 12월 / 가수 A / 가수 B");
  });
  it("NEWS-5 — [제안대로 고치기]가 그림의 제목 · 항목 이름도 고친다(숫자 · 종류 · 강조는 그대로)", () => {
    const fig = { type: "infographic", chart: "pie", title: "점수", items: [{ label: "가수 A", value: 812, highlight: true }, { label: "가수 B", value: 640 }] } as ArticleBlock;
    const d = { title: L("제목", "Title", "Título"), subhead: L("", "", ""), body: { ko: [fig], en: [fig], es: [fig] } };
    const en = { lang: "en" as const, field: "body.0", original: "가수 A", suggestion: "Singer A", reason: "번역" };
    const m1 = mergeProof(d, ["en"], [en], 1);
    const r = planProofResolve({ ...d, ...m1 }, { itemId: proofItemId(en), action: "fix" }, "op", 5);
    expect(r.ok && r.patch.body!.en[0]).toEqual({ ...fig, items: [{ label: "Singer A", value: 812, highlight: true }, { label: "가수 B", value: 640 }] });
    expect(r.ok && r.patch.body!.ko[0]).toEqual(fig);
  });
  it("하루 상한 200번", () => {
    expect(PROOF_DAILY_LIMIT).toBe(200);
  });
});

// ── 노랑 실행(주입식 · AI 가짜) ─────────────────────────────────────────────
import { runProofCheck } from "../core/newsProofCore";

describe("runProofCheck — 바뀐 판만 · 하루 상한 · AI 실패", () => {
  const reply = JSON.stringify({ items: [{ lang: "en", field: "body.0", original: "chose", suggestion: "picked", reason: "뜻" }] });
  it("바뀐 판이 없으면 AI 를 부르지 않고 null", async () => {
    const d0 = doc("팬들이 골랐다");
    const d = { ...d0, ...mergeProof(d0, ["ko", "en", "es"], [], 1) };
    let calls = 0;
    expect(await runProofCheck(d, { reserveCall: async () => true, createMessage: async () => { calls += 1; return reply; }, nowMs: () => 2 })).toBeNull();
    expect(calls).toBe(0);
  });
  it("처음 → 한 번 불러 노랑을 넣는다 · 남음 → 잠김 · 영어 노랑이 와도 버린다(한국어 판만 · D-168)", async () => {
    const prompts: string[] = [];
    const koReply = JSON.stringify({ items: [{ lang: "ko", field: "body.0", original: "골랐다", suggestion: "골랐다.", reason: "문장부호" }, { lang: "en", field: "body.0", original: "chose", suggestion: "picked", reason: "뜻" }] });
    const p = await runProofCheck(doc("팬들이 골랐다"), { reserveCall: async () => true, createMessage: async (q) => { prompts.push(q); return koReply; }, nowMs: () => 2 });
    expect(prompts).toHaveLength(1);
    expect(p!.proofItems.map((i) => [i.lang, i.state])).toEqual([["ko", "open"]]);
    expect(p!.proofBlocked).toBe(true);
    expect(p!.proofStatus).toBe("done");
  });
  it("하루 상한에 닿으면 부르지 않고 unavailable — 노랑 없이 지나간다(빨강은 그대로)", async () => {
    let calls = 0;
    const p = await runProofCheck(doc("팬들이 골랐다"), { reserveCall: async () => false, createMessage: async () => { calls += 1; return reply; }, nowMs: () => 2 });
    expect(calls).toBe(0);
    expect(p).toMatchObject({ proofStatus: "unavailable", proofBlocked: false, proofItems: [] });
  });
  it("AI 답이 엉망이거나 오류면 unavailable", async () => {
    expect(await runProofCheck(doc("x"), { reserveCall: async () => true, createMessage: async () => "엉망", nowMs: () => 2 })).toMatchObject({ proofStatus: "unavailable", proofBlocked: false });
    expect(await runProofCheck(doc("x"), { reserveCall: async () => true, createMessage: async () => { throw new Error("down"); }, nowMs: () => 2 })).toMatchObject({ proofStatus: "unavailable" });
  });
});

// ── NEWS-6 — 노랑이 새 모양의 글자(가로 칸 · 선 이름 · 목록 글)도 읽고 고친다 ──────────────
describe("NEWS-6 — 노랑 · 새 모양", () => {
  const L6 = (ko: string, en: string, es: string) => ({ ko, en, es });
  const line = { type: "infographic", chart: "line", title: "흐름", points: ["1주", "2주"], series: [{ label: "가수 A", values: [500, 812], highlight: true }] } as ArticleBlock;
  const list = { type: "infographic", chart: "list", title: "요약", items: [{ label: "가수 A 1위", text: "812점", highlight: true }, { label: "둘째" }] } as ArticleBlock;
  it("지시에 가로 칸 · 선 이름 · 목록 제목 · 덧붙이는 글이 들어간다(숫자 자료는 넣지 않는다)", () => {
    const d = { title: L6("제목", "Title", "Título"), subhead: L6("", "", ""), body: { ko: [line, list], en: [line, list], es: [line, list] } };
    const p = buildProofPrompt(d, ["en"]);
    expect(p).toContain("body.0: 흐름 / 1주 / 2주 / 가수 A");
    expect(p).toContain("body.1: 요약 / 가수 A 1위 / 812점 / 둘째");
    expect(p).not.toContain("500");
  });
  it("[제안대로 고치기]가 선 이름 · 목록 글을 고친다(숫자 · 강조 그대로)", () => {
    const d = { title: L6("제목", "Title", "Título"), subhead: L6("", "", ""), body: { ko: [line, list], en: [line, list], es: [line, list] } };
    const a = { lang: "en" as const, field: "body.0", original: "가수 A", suggestion: "Singer A", reason: "번역" };
    const m = mergeProof(d, ["en"], [a], 1);
    const r = planProofResolve({ ...d, ...m }, { itemId: proofItemId(a), action: "fix" }, "op", 5);
    expect(r.ok && r.patch.body!.en[0]).toEqual({ ...line, series: [{ label: "Singer A", values: [500, 812], highlight: true }] });
    const b = { lang: "en" as const, field: "body.1", original: "812점", suggestion: "812 points", reason: "번역" };
    const m2 = mergeProof(d, ["en"], [b], 1);
    const r2 = planProofResolve({ ...d, ...m2 }, { itemId: proofItemId(b), action: "fix" }, "op", 5);
    expect(r2.ok && r2.patch.body!.en[1]).toEqual({ ...list, items: [{ label: "가수 A 1위", text: "812 points", highlight: true }, { label: "둘째" }] });
  });
});

// ── TIOZ-CHECK-1(2026-12-22) — 노랑 지시문에 [TIOZ 사실 확인] 장 ───────────────────────────────
describe("TIOZ-CHECK-1 — 사실 확인 장", () => {
  const base = { title: { ko: "제목", en: "", es: "" }, subhead: { ko: "부제", en: "", es: "" }, body: { ko: [{ type: "lead", text: "본문입니다." }], en: [], es: [] } };
  const OLD = "당신은 WorldCrown48 뉴스데스크의 교정 기자다. 아래 기사 판을 읽고 고칠 곳만 찾는다.\n찾을 것: 맞춤법 · 띄어쓰기 · 철자 · 문법, 그리고 번역 판(en · es)이 한국어 원문과 뜻이 달라진 곳.\n찾지 말 것: 문체 취향 · 더 좋은 표현 제안 · 고유명사(엔트리 · 대회 이름 · WorldCrown48 · Tournament · Contestant · Match · Champion · Crown Score)의 표기 · 세 비율 이름의 끝 글자 율 · 률(선택율 = 선택률 · 우승율 = 우승률 · 순위점수율 = 순위점수률 — 둘 다 맞다).\noriginal 은 글에 있는 그대로의 짧은 부분(한 낱말 ~ 한 구절), suggestion 은 그 자리에 들어갈 바른 글.\n\n[한국어 원문 — 뜻 비교 기준]\ntitle: 제목\nsubhead: 부제\nbody.0: 본문입니다.\n\n[검사할 판 · 한국어 (ko)]\ntitle: 제목\nsubhead: 부제\nbody.0: 본문입니다.\n\n출력은 JSON 하나로만: { \"items\": [{ \"lang\": \"ko\"|\"en\"|\"es\", \"field\": \"title\"|\"subhead\"|\"body.N\", \"original\": string, \"suggestion\": string, \"reason\": string }] }\n고칠 곳이 없으면 { \"items\": [] }. JSON 외 텍스트 금지.";
  it("facts 도 근거 글도 없는 기사(옛 기사) — 지시문이 글자까지 그대로", () => {
    expect(buildProofPrompt(base, ["ko"])).toBe(OLD);
    expect(buildProofPrompt({ ...base, draftSeed: { kind: "column", data: "  " , facts: [] } }, ["ko"])).toBe(OLD);
  });
  it("facts 가 있으면 사실 확인 장 · 사실 줄 · 근거 글이 들어간다", () => {
    const d = {
      ...base,
      draftSeed: { kind: "streak", data: "근거 데이터 (기준시각 X):\n  - 1위 ULINE DANCE Crown Score 700", facts: ['장기 1위: "ULINE DANCE" — 차트 발표 14번 연속 1위 = 7일'] },
    };
    const p = buildProofPrompt(d, ["ko"]);
    expect(p).toContain("[TIOZ 사실 확인]");
    expect(p).toContain('장기 1위: "ULINE DANCE" — 차트 발표 14번 연속 1위 = 7일');
    expect(p).toContain("1위 ULINE DANCE Crown Score 700");
    expect(p).toContain("분명히 어긋날 때만");
    expect(p).toContain("자료에 없는 사실은 틀렸다고 하지 않는다");
    expect(p).toContain("다른 대회로 읽히는");
    expect(p).toContain("줄여 쓴 것");
    // 옛 지시문 줄은 그대로 남는다(찾지 말 것 · 답 모양)
    for (const line of OLD.split("\n").filter((l: string) => l.startsWith("찾지 말 것") || l.startsWith("출력은"))) expect(p).toContain(line);
  });
  it("근거 글만 있는 초안(facts 없는 옛 자동 초안)도 사실 확인 장을 받는다", () => {
    const p = buildProofPrompt({ ...base, draftSeed: { kind: "result", data: "근거 데이터: 1위 A Crown Score 812" } }, ["ko"]);
    expect(p).toContain("[TIOZ 사실 확인]");
    expect(p).toContain("1위 A Crown Score 812");
    expect(p).not.toContain("[확인할 사실]");
  });
});
