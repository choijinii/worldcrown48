/** NEWS-15 가 — 엔트리의 한글 공식 이름 찾기(이미 한글 → 저장된 것 → 사전 → 웹 검색 → 없음). */
import { describe, expect, it, vi } from "vitest";
import { KO_NAME_RETRY_MS, fillKoFromDictionary, resolveKoNames, type KoNameDeps } from "../core/officialNames/koNameCore";

const NOW = 1_800_000_000_000;
function deps(over: Partial<KoNameDeps> = {}): KoNameDeps {
  return {
    loadSaved: vi.fn(async () => new Map()),
    save: vi.fn(async () => undefined),
    loadDictionary: vi.fn(async () => []),
    reserveSearches: vi.fn(async (n: number) => ({ allowed: n, reached: false })),
    alertBudget: vi.fn(async () => undefined),
    nowMs: () => NOW,
    ...over,
  };
}
const web = (title: string, description: string) => async () => ({ kind: "ok" as const, snippets: [{ title, description }] });
const pick = (ko: string, en: string) => async () => JSON.stringify({ names: [{ i: 1, ko, en, legalKo: "", legalEn: "" }] });
const baby = { id: "c1", name: "BABYMONSTER", nameEn: "BABYMONSTER" };

describe("resolveKoNames", () => {
  it("① 이름이 이미 한글이면 그대로 — 아무것도 부르지 않는다", async () => {
    const d = deps();
    expect(await resolveKoNames([{ id: "a", name: "뷔", nameEn: "V" }], d)).toEqual([{ id: "a", name: "뷔", ko: "뷔", en: "V", source: "entry" }]);
    expect(d.loadDictionary).not.toHaveBeenCalled();
    expect(d.loadSaved).not.toHaveBeenCalled();
  });
  it("② 사전의 한글 짝 — 소속이 맞는 줄 먼저 · 괄호 표기는 한글만", async () => {
    const rows = [{ ko: "뷔 (V)", en: "V", affiliation: "" }, { ko: "뷔", en: "V", affiliation: "BTS" }];
    const d = deps({ loadDictionary: async () => rows });
    expect((await resolveKoNames([{ id: "a", name: "V", affiliation: "BTS" }], d))[0]).toMatchObject({ ko: "뷔", en: "V", source: "dictionary" });
    expect((await resolveKoNames([{ id: "a", name: "V" }], d))[0]).toMatchObject({ ko: "뷔", source: "dictionary" });
  });
  it("사전에 한글 짝이 둘로 갈리거나 소속이 다르면 고르지 않는다", async () => {
    const rows = [{ ko: "민호", en: "Minho", affiliation: "" }, { ko: "리노", en: "Minho", affiliation: "" }, { ko: "한", en: "Han", affiliation: "Stray Kids" }];
    const d = deps({ loadDictionary: async () => rows });
    const r = await resolveKoNames([{ id: "a", name: "Minho" }, { id: "b", name: "Han", affiliation: "다른 팀" }], d);
    expect(r.map((x) => [x.ko, x.source])).toEqual([["", "none"], ["", "none"]]);
  });
  it("③ 웹 검색 — 한 결과 글에 두 이름이 나란히 있을 때만 · 찾으면 저장", async () => {
    const d = deps({ webSearch: web("베이비몬스터(BABYMONSTER) - 나무위키", "YG 걸그룹"), createMessage: pick("베이비몬스터", "BABYMONSTER") });
    expect((await resolveKoNames([baby], d))[0]).toMatchObject({ ko: "베이비몬스터", en: "BABYMONSTER", source: "web" });
    expect(d.save).toHaveBeenCalledWith([{ id: "c1", name: "BABYMONSTER", ko: "베이비몬스터", at: NOW }]);
  });
  it.each([
    ["나란히 있지 않음", "BABYMONSTER 무대", "베이비몬스터 신곡", "베이비몬스터", "BABYMONSTER"],
    ["결과에 없는 한글(지어냄)", "BABYMONSTER", "걸그룹", "베이비몬스터", "BABYMONSTER"],
    ["다른 대상", "블랙핑크(BLACKPINK)", "걸그룹", "블랙핑크", "BLACKPINK"],
  ])("④ 확인되지 않으면 빈칸: %s", async (_n, t, desc, ko, en) => {
    const d = deps({ webSearch: web(t, desc), createMessage: pick(ko, en) });
    expect((await resolveKoNames([baby], d))[0]).toMatchObject({ ko: "", source: "none" });
    expect(d.save).toHaveBeenCalledWith([{ id: "c1", name: "BABYMONSTER", ko: "", at: NOW }]);
  });
  it("저장된 것을 쓴다 — 이름이 바뀌었거나 못 찾은 지 30일이 지나면 다시 찾는다", async () => {
    const search = vi.fn(web("x", "y"));
    const run = (saved: { name: string; ko: string; at: number }) => resolveKoNames([baby], deps({ loadSaved: async () => new Map([["c1", saved]]), webSearch: search, createMessage: pick("", "") }));
    expect((await run({ name: "BABYMONSTER", ko: "베이비몬스터", at: 0 }))[0]).toMatchObject({ ko: "베이비몬스터", source: "saved" });
    await run({ name: "BABYMONSTER", ko: "", at: NOW - 1000 });
    expect(search).toHaveBeenCalledTimes(0);
    await run({ name: "옛 이름", ko: "옛", at: NOW });
    await run({ name: "BABYMONSTER", ko: "", at: NOW - KO_NAME_RETRY_MS - 1 });
    expect(search).toHaveBeenCalledTimes(2);
  });
  it("검색을 못 했으면(한도 · 오류) '못 찾음'으로 저장하지 않는다", async () => {
    const limited = deps({ webSearch: web("x", "y"), createMessage: pick("", ""), reserveSearches: async () => ({ allowed: 0, reached: true }) });
    await resolveKoNames([baby], limited);
    expect(limited.alertBudget).toHaveBeenCalled();
    expect(limited.save).not.toHaveBeenCalled();
    const broken = deps({ webSearch: async () => ({ kind: "error" }), createMessage: pick("", "") });
    await resolveKoNames([baby], broken);
    expect(broken.save).not.toHaveBeenCalled();
  });
  it("손이 모두 실패해도 던지지 않는다", async () => {
    const boom = async () => { throw new Error("x"); };
    const r = await resolveKoNames([baby], deps({ loadSaved: boom, loadDictionary: boom, webSearch: boom, createMessage: boom, reserveSearches: boom, save: boom }));
    expect(r[0]).toMatchObject({ ko: "", en: "BABYMONSTER", source: "none" });
  });
});

describe("fillKoFromDictionary — 외신 이름표", () => {
  it("한글이 없는 줄만 사전으로 채운다", () => {
    const rows = [{ ko: "방탄소년단", en: "BTS", affiliation: "HYBE Labels" }];
    expect(fillKoFromDictionary([{ ko: "BTS", en: "BTS" }, { ko: "뷔", en: "V" }, { ko: "MrBeast", en: "MrBeast" }], rows)).toEqual([
      { ko: "방탄소년단", en: "BTS" }, { ko: "뷔", en: "V" }, { ko: "MrBeast", en: "MrBeast" },
    ]);
  });
});
