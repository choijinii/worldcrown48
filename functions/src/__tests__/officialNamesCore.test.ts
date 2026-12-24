import { describe, it, expect, vi } from "vitest";
import { lookupOfficialNamesCore, type LookupDeps, type LookupEntry } from "../core/officialNames/lookupCore";
import { buildNamePickPrompt, parseNamePick, matchesPerson } from "../core/officialNames/webPick";

// ENTRY-NAME-2 (원장 D-170) — 공식 이름 찾기 본체. 사전 → 위키데이터(그룹만) → 웹 검색 + AI 읽기 → 맞대기 → 못 찾음.

const SNIP = {
  leeseo: [{ title: "Leeseo (IVE) Profile", description: "Stage Name: Leeseo (이서) Birth Name: Lee Hyun Seo (이현서)" }],
  eric: [{ title: "에릭(더보이즈) - 나무위키", description: "Stage Name: Eric (에릭) Birth Name: Sohn Young-jae" }],
};

function deps(over: Partial<LookupDeps> = {}): LookupDeps {
  return {
    loadDictionary: async () => [],
    reserveSearches: async (want) => ({ allowed: want, reached: false }),
    alertBudget: vi.fn(async () => undefined),
    ...over,
  };
}

const ai = (name: string, aff: string, kw: string, extra: Partial<LookupEntry> = {}): LookupEntry => ({
  name,
  affiliation: aff,
  imageSearchKeyword: kw,
  nameSource: "ai",
  ...extra,
});

describe("webPick", () => {
  it("지시문에 칸 번호 · 이름 · 검색 결과가 실리고, 근거에 없는 이름은 비우라고 한다", () => {
    const p = buildNamePickPrompt([{ i: 1, name: "장리인", affiliation: "IVE", snippets: SNIP.leeseo }]);
    expect(p).toContain("1. 장리인");
    expect(p).toContain("Stage Name: Leeseo (이서)");
    expect(p).toMatch(/글자 그대로/);
  });

  it("응답 읽기 — 번호로 맞추고 이상한 줄은 버린다", () => {
    const m = parseNamePick('```json\n{"names":[{"i":1,"ko":"이서","en":"Leeseo"},{"i":"x"},{"i":2,"ko":"","en":"Eric"}]}\n```');
    expect(m.get(1)).toEqual({ ko: "이서", en: "Leeseo" });
    expect(m.get(2)).toEqual({ ko: "", en: "Eric" });
    expect(parseNamePick("엉뚱한 글").size).toBe(0);
  });

  it("맞대기 — 그림 검색어나 영상 제목에 찾은 이름이 있어야, 재료가 없으면 통과", () => {
    expect(matchesPerson({ ko: "이서", en: "Leeseo" }, { imageSearchKeyword: "IVE Leeseo stage performance" })).toBe(true);
    expect(matchesPerson({ ko: "이서", en: "Leeseo" }, { videoTitle: "아이브 이서 'Looks Can Kill' 직캠" })).toBe(true);
    expect(matchesPerson({ ko: "장리인", en: "Zhang Liyin" }, { imageSearchKeyword: "IVE Leeseo stage performance" })).toBe(false);
    expect(matchesPerson({ ko: "이서", en: "Leeseo" }, {})).toBe(true);
  });
});

describe("lookupOfficialNamesCore", () => {
  it("AI 칸 — 웹 검색 근거로 한글까지 공식 이름으로 바꾸고 원래 AI 이름을 남긴다(장리인 → 이서)", async () => {
    const webSearch = vi.fn(async () => ({ kind: "ok" as const, snippets: SNIP.leeseo }));
    const createMessage = vi.fn(async () => '{"names":[{"i":1,"ko":"이서","en":"Leeseo"}]}');
    const r = await lookupOfficialNamesCore(
      { entries: [ai("장리인", "IVE", "IVE Leeseo stage performance")], entryUnit: "individual" },
      deps({ webSearch, createMessage }),
    );
    expect(webSearch).toHaveBeenCalledWith("IVE Leeseo 프로필");
    expect(r.results[0]).toEqual({ ko: "이서", en: "Leeseo", status: "found", source: "web", renamed: true, aiName: "장리인" });
  });

  it("AI 가 근거에 없는 이름을 고르면 쓰지 않는다(지어내기 차단)", async () => {
    const r = await lookupOfficialNamesCore(
      { entries: [ai("장리인", "IVE", "IVE Leeseo stage performance")], entryUnit: "individual" },
      deps({
        webSearch: async () => ({ kind: "ok", snippets: SNIP.leeseo }),
        createMessage: async () => '{"names":[{"i":1,"ko":"레이","en":"Rei"}]}',
      }),
    );
    expect(r.results[0]).toMatchObject({ ko: "장리인", en: "", status: "check", source: "none", reason: "not-found" });
  });

  // 한글이 다르면 영어도 주지 않는다 — "은상" 칸에 "Eric" 이 붙으면 두 언어가 다른 사람을 가리킨다.
  it("링크 붙여넣기 · 사람이 쓴 칸은 이름을 덮지 않는다 — 한글이 같을 때만 영어를 주고, 다르면 확인 필요", async () => {
    const d = deps({
      webSearch: async () => ({ kind: "ok", snippets: SNIP.eric }),
      createMessage: async () => '{"names":[{"i":1,"ko":"에릭","en":"Eric"},{"i":2,"ko":"에릭","en":"Eric"}]}',
    });
    const r = await lookupOfficialNamesCore(
      {
        entries: [
          ai("은상", "THE BOYZ", "THE BOYZ Eric stage performance", { nameSource: "paste" }),
          ai("에릭", "THE BOYZ", "THE BOYZ Eric stage performance", { nameSource: "manual" }),
        ],
        entryUnit: "individual",
      },
      d,
    );
    expect(r.results[0]).toEqual({ ko: "은상", en: "", status: "check", source: "web", reason: "kept-name", found: { ko: "에릭", en: "Eric" } });
    expect(r.results[1]).toEqual({ ko: "에릭", en: "Eric", status: "found", source: "web" });
  });

  it("찾은 이름이 그림 검색어 · 영상 제목의 사람과 다르면 쓰지 않고 확인 필요", async () => {
    const r = await lookupOfficialNamesCore(
      { entries: [ai("이서", "IVE", "", { videoTitle: "더보이즈 에릭 직캠" })], entryUnit: "individual" },
      deps({ loadDictionary: async () => [{ ko: "이서", en: "Leeseo", affiliation: "IVE" }] }),
    );
    expect(r.results[0]).toMatchObject({ ko: "이서", en: "", status: "check", reason: "mismatch" });
  });

  it("사전에 있으면 검색하지 않는다", async () => {
    const webSearch = vi.fn();
    const r = await lookupOfficialNamesCore(
      { entries: [ai("방탄소년단", "HYBE Labels", "BTS stage")], entryUnit: "group" },
      deps({ loadDictionary: async () => [{ ko: "방탄소년단", en: "BTS", affiliation: "" }], webSearch }),
    );
    expect(webSearch).not.toHaveBeenCalled();
    expect(r.results[0]).toEqual({ ko: "방탄소년단", en: "BTS", status: "found", source: "dictionary" });
  });

  it("위키데이터는 그룹 단위에서만 — 개인 대회는 부르지 않는다", async () => {
    const wikidata = vi.fn(async () => [{ labels: { ko: { value: "방탄소년단" }, en: { value: "BTS" } } }]);
    const g = await lookupOfficialNamesCore({ entries: [ai("방탄소년단", "", "BTS stage")], entryUnit: "group" }, deps({ wikidata }));
    expect(g.results[0]).toMatchObject({ en: "BTS", source: "wikidata" });
    wikidata.mockClear();
    await lookupOfficialNamesCore({ entries: [ai("방탄소년단", "", "BTS stage")], entryUnit: "individual" }, deps({ wikidata }));
    expect(wikidata).not.toHaveBeenCalled();
  });

  it("이미 로마자인 이름은 그대로 두 언어에(검색 없음)", async () => {
    const webSearch = vi.fn();
    const r = await lookupOfficialNamesCore({ entries: [ai("IVE", "", "IVE stage")], entryUnit: "group" }, deps({ webSearch }));
    expect(r.results[0]).toEqual({ ko: "IVE", en: "IVE", status: "found", source: "as-is" });
    expect(webSearch).not.toHaveBeenCalled();
  });

  it("월 한도 — 허락된 수만 검색하고, 닿으면 알리고 나머지는 못 찾음", async () => {
    const webSearch = vi.fn(async () => ({ kind: "ok" as const, snippets: SNIP.leeseo }));
    const alertBudget = vi.fn(async () => undefined);
    const r = await lookupOfficialNamesCore(
      {
        entries: [ai("장리인", "IVE", "IVE Leeseo stage performance"), ai("은상", "THE BOYZ", "THE BOYZ Eric")],
        entryUnit: "individual",
      },
      deps({
        webSearch,
        createMessage: async () => '{"names":[{"i":1,"ko":"이서","en":"Leeseo"}]}',
        reserveSearches: async () => ({ allowed: 1, reached: true }),
        alertBudget,
      }),
    );
    expect(webSearch).toHaveBeenCalledTimes(1);
    expect(alertBudget).toHaveBeenCalledTimes(1);
    expect(r.budgetReached).toBe(true);
    expect(r.results[0]).toMatchObject({ ko: "이서", status: "found" });
    expect(r.results[1]).toMatchObject({ ko: "은상", en: "", status: "check", reason: "not-found" });
  });

  it("검색 · AI 가 없거나 실패해도 던지지 않는다 — 모두 못 찾음", async () => {
    const r = await lookupOfficialNamesCore(
      { entries: [ai("장리인", "IVE", "IVE Leeseo")], entryUnit: "individual" },
      deps({ webSearch: async () => ({ kind: "error" }), createMessage: async () => { throw new Error("x"); } }),
    );
    expect(r.results[0]).toMatchObject({ ko: "장리인", en: "", status: "check", reason: "not-found" });
    expect(r.budgetReached).toBe(false);
  });

  it("빈 이름 칸은 건드리지 않는다", async () => {
    const r = await lookupOfficialNamesCore({ entries: [ai("", "", "")], entryUnit: "individual" }, deps());
    expect(r.results[0]).toEqual({ ko: "", en: "", status: "check", source: "none", reason: "not-found" });
  });
  // 2026-12-21 실제 검색 31칸 시험에서 나온 세 가지.
  it("맞대기 — 영어 이름의 머리글자가 검색어 낱말과 같아도 같은 사람(TXT = Tomorrow X Together)", () => {
    expect(matchesPerson({ ko: "투모로우바이투게더", en: "Tomorrow X Together" }, { imageSearchKeyword: "TXT stage" })).toBe(true);
    expect(matchesPerson({ ko: "장리인", en: "Zhang Liyin" }, { imageSearchKeyword: "IVE Leeseo stage" })).toBe(false);
  });

  it("찾은 이름이 쓴 이름 안에 들어 있으면(뉴진스 해린 ⊃ 해린) 한글은 그대로, 영어만", async () => {
    const out = await lookupOfficialNamesCore(
      { entries: [ai("뉴진스 해린", "NewJeans", "NewJeans Haerin stage performance")], entryUnit: "individual" },
      deps({ loadDictionary: async () => [{ ko: "해린", en: "Haerin", affiliation: "NewJeans" }] }),
    );
    expect(out.results[0]).toEqual({ ko: "뉴진스 해린", en: "Haerin", status: "found", source: "dictionary" });
  });

  it("엔트리 단위 '그 외' 대회는 이름을 바꾸지 않는다 — 다르면 확인 필요", async () => {
    const out = await lookupOfficialNamesCore(
      { entries: [ai("Nana 및 Vespera Dance", "", "")], entryUnit: "other" },
      deps({
        webSearch: async () => ({ kind: "ok", snippets: [{ title: "나나 Nana", description: "나나 Nana" }] }),
        createMessage: async () => JSON.stringify({ names: [{ i: 1, ko: "나나", en: "Nana" }] }),
      }),
    );
    expect(out.results[0]).toMatchObject({ ko: "Nana 및 Vespera Dance", en: "", status: "check", reason: "kept-name" });
  });
  it("이름 바꾸기는 그림 검색어 · 영상 제목이 있을 때만 — 재료가 없으면 바꾸지 않고 확인 필요", async () => {
    const out = await lookupOfficialNamesCore(
      { entries: [ai("Nana 및 Vespera Dance", "", "")], entryUnit: "group" },
      deps({
        webSearch: async () => ({ kind: "ok", snippets: [{ title: "나나 Nana", description: "나나 Nana" }] }),
        createMessage: async () => JSON.stringify({ names: [{ i: 1, ko: "나나", en: "Nana" }] }),
      }),
    );
    expect(out.results[0]).toMatchObject({ ko: "Nana 및 Vespera Dance", en: "", status: "check", reason: "kept-name" });
  });
  // 대표 2026-12-22 — 본명과 예명은 둘 다 맞는 이름. 이미 들어 있는 이름이 둘 중 하나면 바꾸지 않는다.
  describe("본명 · 예명 둘 다 인정", () => {
    const WY = [{ title: "Wonyoung (IVE) Profile", description: "Stage Name: Wonyoung (원영) Birth Name: Jang Won-young (장원영)" }];
    const pickWY = async () => JSON.stringify({ names: [{ i: 1, ko: "원영", en: "Wonyoung", legalKo: "장원영", legalEn: "Jang Won-young" }] });
    const web = (snips: typeof WY) => async () => ({ kind: "ok" as const, snippets: snips });

    it("한글 이름이 본명(장원영)이고 영어 칸이 본명(Jang Wonyoung)이면 둘 다 그대로", async () => {
      const out = await lookupOfficialNamesCore(
        { entries: [ai("장원영", "IVE", "IVE Wonyoung stage performance", { currentEn: "Jang Wonyoung" })], entryUnit: "individual" },
        deps({ webSearch: web(WY), createMessage: pickWY }),
      );
      expect(out.results[0]).toEqual({ ko: "장원영", en: "Jang Wonyoung", status: "found", source: "web" });
    });

    it("한글 이름이 본명이고 영어 칸이 비었으면 예명 영어를 붙인다 — 한글은 바꾸지 않는다", async () => {
      const out = await lookupOfficialNamesCore(
        { entries: [ai("장원영", "IVE", "IVE Wonyoung stage performance")], entryUnit: "individual" },
        deps({ webSearch: web(WY), createMessage: pickWY }),
      );
      expect(out.results[0]).toEqual({ ko: "장원영", en: "Wonyoung", status: "found", source: "web" });
    });

    it("영어 칸이 예명 · 본명 어느 쪽도 아니면(소리 나는 대로 적은 이름) 찾은 예명으로", async () => {
      const out = await lookupOfficialNamesCore(
        { entries: [ai("원영", "IVE", "IVE Wonyoung stage performance", { currentEn: "Wonyeong" })], entryUnit: "individual" },
        deps({ webSearch: web(WY), createMessage: pickWY }),
      );
      expect(out.results[0]).toEqual({ ko: "원영", en: "Wonyoung", status: "found", source: "web" });
    });

    it("링크로 들어온 이름이 본명이어도 같은 사람 — 확인 필요가 아니다", async () => {
      const out = await lookupOfficialNamesCore(
        { entries: [{ name: "장원영", affiliation: "IVE", imageSearchKeyword: "IVE Wonyoung", nameSource: "paste" }], entryUnit: "individual" },
        deps({ webSearch: web(WY), createMessage: pickWY }),
      );
      expect(out.results[0]).toEqual({ ko: "장원영", en: "Wonyoung", status: "found", source: "web" });
    });

    const pickLS = async () => JSON.stringify({ names: [{ i: 1, ko: "이서", en: "Leeseo", legalKo: "이현서", legalEn: "Lee Hyun-seo" }] });
    const paste = { name: "이현서", affiliation: "IVE", imageSearchKeyword: "IVE Leeseo", nameSource: "paste" as const };

    it("링크로 들어온 이름이 근거에 나온 본명(이현서)이면 같은 사람 — 영어 예명만 붙인다", async () => {
      const out = await lookupOfficialNamesCore({ entries: [paste], entryUnit: "individual" }, deps({ webSearch: web(SNIP.leeseo), createMessage: pickLS }));
      expect(out.results[0]).toEqual({ ko: "이현서", en: "Leeseo", status: "found", source: "web" });
    });

    it("근거에 없는 본명은 버린다 — 본명으로 인정하지 않는다", async () => {
      const noLegal = [{ title: "Leeseo (IVE) Profile", description: "Stage Name: Leeseo (이서)" }];
      const out = await lookupOfficialNamesCore({ entries: [paste], entryUnit: "individual" }, deps({ webSearch: web(noLegal), createMessage: pickLS }));
      expect(out.results[0]).toMatchObject({ ko: "이현서", en: "", status: "check", reason: "kept-name" });
    });
  });
});

// ENTRY-NAME-4 (대표 2026-12-23) — 영상 제목을 먼저 본다. 그림 검색어는 틀린 한글 이름으로 만들어졌을 수 있다(4·5세대 14번 지원 · 영상은 지우).
describe("맞대기 — 영상 제목 먼저", () => {
  const JIWOO = "[안방1열 직캠4K] 엔믹스 지우 '긴 소원' (NMIXX JIWOO 'Birthday Wish' FanCam)";
  const SHINEE = "[4K/공간음향] 샤이니 - 셜록, HARD, Lucifer, 링딩동 (현장중계 풀버전) / SHINEE";

  it("영상 제목이 있으면 그림 검색어가 맞아도 제목에 없는 이름은 다른 사람", () => {
    expect(matchesPerson({ ko: "지원", en: "Jiwon" }, { imageSearchKeyword: "NMIXX 지원 stage", videoTitle: JIWOO })).toBe(false);
    expect(matchesPerson({ ko: "지우", en: "Jiwoo" }, { imageSearchKeyword: "NMIXX 지원 stage", videoTitle: JIWOO })).toBe(true);
  });

  it("그룹 무대 영상 — 제목에 사람 이름이 없으면 확인 필요 쪽", () => {
    expect(matchesPerson({ ko: "키", en: "Key" }, { imageSearchKeyword: "SHINee Key", videoTitle: SHINEE })).toBe(false);
  });

  it("영상이 없으면 그림 검색어로 본다", () => {
    expect(matchesPerson({ ko: "키", en: "Key" }, { imageSearchKeyword: "SHINee Key stage" })).toBe(true);
    expect(matchesPerson({ ko: "지원", en: "Jiwon" }, { imageSearchKeyword: "NMIXX 지원 stage", videoTitle: "  " })).toBe(true);
  });

  it("한 글자 · 짧은 이름은 낱말 하나로 따로 있을 때만(V of BTS ○ · Lovesick Girls ×)", () => {
    expect(matchesPerson({ ko: "뷔", en: "V" }, { videoTitle: "V of BTS: Tiny Desk Korea" })).toBe(true);
    expect(matchesPerson({ ko: "뷔", en: "V" }, { videoTitle: "BLACKPINK - 'Lovesick Girls' M/V" })).toBe(false);
    expect(matchesPerson({ ko: "키", en: "Key" }, { videoTitle: "[입덕직캠] 샤이니 키 직캠 4K (SHINee KEY FanCam)" })).toBe(true);
    expect(matchesPerson({ ko: "키", en: "Key" }, { videoTitle: "Monkey 스트레이 키즈 직캠" })).toBe(false);
    expect(matchesPerson({ ko: "아이엔", en: "I.N" }, { videoTitle: "Stray Kids I.N FanCam" })).toBe(true);
    // 줄표로 붙은 낱말도 낱말 하나(BTS JIN-EPIPHANY) — 빗금(M/V)은 아니다.
    expect(matchesPerson({ ko: "진", en: "Jin" }, { videoTitle: "BTS JIN-EPIPHANY live performance | english lyrics" })).toBe(true);
  });

  it("사전에 틀린 짝이 있어도 영상 제목과 다르면 이름을 쓰지 않고 이름 확인 필요", async () => {
    const r = await lookupOfficialNamesCore(
      { entries: [ai("지원", "NMIXX", "NMIXX 지원 stage", { videoTitle: JIWOO })], entryUnit: "individual" },
      deps({ loadDictionary: async () => [{ ko: "지원", en: "Jiwon", affiliation: "NMIXX" }] }),
    );
    expect(r.results[0]).toMatchObject({ ko: "지원", en: "", status: "check", reason: "mismatch" });
  });
});
