/** NEWS-16(대표 2027-01-02) — 개인 대회 기사의 "48명"(쪽지 D-191) · 세 비율 이름의 율 · 률(쪽지 D-192). */
import { describe, expect, it, vi } from "vitest";
import { findForbidden, findRateClaims, findRateNames, findWrongNumbers } from "../core/newsCheck";
import { checkPatchFor, recheckPatch } from "../core/newsCheckState";
import { isRateLabel } from "../core/newsDraftAssembly";
import { runInterimDraft, runOpenDraft, runResultDraft, runWeeklyDrafts } from "../core/newsDraftRunners";
import { PERSON_COUNT_LINE, isPersonTournament, loadPersonEntries } from "../core/newsPersonEntries";
import { buildPlanningSystem, runPlanningDraft, type PlanningDoc } from "../core/newsPlanningCore";
import { buildProofPrompt, parseProofReply } from "../core/newsProofCore";
import { publishNewsCore } from "../core/newsPublishCore";
import { reapplyTemplateCore } from "../core/newsReapplyCore";
import { revisionCheckStep } from "../core/newsRevisionCore";
import { rewriteNewsDraftCore } from "../core/newsRewriteCore";

type Doc = Record<string, any>;
const one = (ko: string): Doc => ({ title: { ko: "제목", en: "", es: "" }, subhead: { ko: "", en: "", es: "" }, body: { ko: [{ type: "lead", text: ko }], en: [], es: [] } });
const red = (d: Doc) => (d.checkWarnings as Doc[]).map((w) => `${w.rule}:${w.match}`);

describe("가 — 48명", () => {
  it("엔트리 단위가 개인일 때만 사람 대회 — 팀 · 그 외 · 값 없음 · 대회 없음은 아니다", () => {
    expect(isPersonTournament({ entryUnit: "individual" })).toBe(true);
    for (const t of [{ entryUnit: "group" }, { entryUnit: "other" }, {}, undefined, null]) expect(isPersonTournament(t)).toBe(false);
  });
  it("개인 대회 — 금지 낱말 쪽 · 틀린 숫자 쪽 모두 통과", () => {
    expect(findForbidden("ko", "48명 가운데 한 사람", true)).toEqual([]);
    expect(findWrongNumbers("48명 가운데 한 사람", true)).toEqual([]);
    expect(red(checkPatchFor(one("48명 가운데 한 사람입니다."), undefined, { personEntries: true }))).toEqual([]);
  });
  it("그 밖의 대회 · 대회 없는 기사 — 두 쪽 모두 걸린다", () => {
    expect(findForbidden("ko", "48명 가운데")).toEqual(["48명"]);
    expect(findWrongNumbers("48명 가운데")).toEqual(["48명"]);
    for (const opts of [{}, { personEntries: false }]) expect(red(checkPatchFor(one("48명 가운데입니다."), undefined, opts))).toEqual(["forbidden_word:48명", "wrong_number:48명"]);
  });
  it("개인 대회여도 다른 금지 낱말 · 틀린 짝은 그대로 걸린다", () => {
    expect(findForbidden("ko", "참가자 48명의 투표", true)).toEqual(["참가자", "투표"]);
    expect(findWrongNumbers("48명이 16경기로", true)).toEqual(["48명이 16경기"]);
  });
  it("글이 그대로여도 낡은 빨강이 남은 초안은 다시 검사한다 · 한 번으로 끝난다", () => {
    const d = { ...one("48명 가운데입니다.") };
    const old = { ...d, ...checkPatchFor(d) };
    expect(recheckPatch(old)).toBeNull();
    const next = recheckPatch(old, undefined, { personEntries: true })!;
    expect(next.checkBlocked).toBe(false);
    expect(recheckPatch({ ...old, ...next }, undefined, { personEntries: true })).toBeNull();
  });
  it("대회 읽기 — 이어진 대회의 단위 · 대회 없음과 읽기 실패는 아님", async () => {
    const db = (unit?: string) => ({ doc: (p: string) => ({ get: async () => ({ data: () => (p === "tournaments/t1" ? { entryUnit: unit } : undefined) }) }) }) as never;
    expect(await loadPersonEntries(db("individual"), { tournamentId: "t1" })).toBe(true);
    expect(await loadPersonEntries(db("group"), { tournamentId: "t1" })).toBe(false);
    expect(await loadPersonEntries(db("individual"), {})).toBe(false);
    const log = vi.fn();
    expect(await loadPersonEntries({ doc: () => ({ get: async () => { throw new Error("x"); } }) } as never, { tournamentId: "t1" }, log)).toBe(false);
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe("가 — 지시문과 모든 길", () => {
  const NOW = Date.parse("2027-01-02T12:00:00+09:00");
  const reply = JSON.stringify({ title: "마지막 장면", subhead: "", body: [{ type: "lead", text: "48명 가운데 한 사람이 남았습니다." }, { type: "closer", text: "이야기는 이어집니다." }] });
  const row = (rank: number, name: string) => ({ rank, contestantId: `c${rank}`, name, crownScore: 900 - rank * 200, placementRate: 0.2, winRate: 0.1, shareRate: 0.6 });
  function run(unit: string | undefined, deadline = NOW - 1000) {
    const prompts: string[] = [];
    const drafts: Doc[] = [];
    const t: Doc = { title: "대회", status: "active", category: "KPOP", tournamentDeadline: deadline, ...(unit ? { entryUnit: unit } : {}) };
    const cache = { rankings: [row(1, "가온"), row(2, "나래")], runsTotal: 40, generatedAtMs: NOW };
    const gens = Array.from({ length: 20 }, (_, i) => ({ generatedAtMs: NOW - i, rankings: cache.rankings, rows: cache.rankings, top: cache.rankings }));
    const deps: Doc = {
      createMessage: async (p: string) => (prompts.push(p), reply), writeNewsDraft: async (d: Doc) => void drafts.push(d),
      newSlug: () => "20270102-aaaaaa", kstDay: () => "2027-01-02", stamp: () => "지금", nowMs: () => NOW, logError: vi.fn(), logInfo: vi.fn(),
      loadPolicyLines: async () => [], existingDraftKeys: async () => [], loadTournament: async () => t, loadRankingCache: async () => cache,
      loadActiveTournaments: async () => [{ id: "t1", data: t }], loadRankingCaches: async () => [{ id: "t1", data: cache }], loadWeeklyArticles: async () => [],
      loadArchiveGens: async () => gens, loadInterimSettings: async () => ({ streakPublishes: 2, runawayPublishes: 2, runawayGap: 10 }),
    };
    return { deps: deps as never, prompts, drafts, t };
  }
  const kinds: [string, (r: ReturnType<typeof run>) => Promise<unknown>, number][] = [
    ["개막", (r) => runOpenDraft("t1", r.t, r.deps), NOW + 1e9],
    ["마감", (r) => runResultDraft("t1", r.deps), NOW - 1000],
    ["주간", (r) => runWeeklyDrafts(r.deps), NOW + 1e9],
    ["장기 1위", (r) => runInterimDraft("streak", "t1", r.t, r.deps), NOW + 1e9],
    ["1위 독주", (r) => runInterimDraft("runaway", "t1", r.t, r.deps), NOW + 1e9],
  ];
  it.each(kinds)("%s 초안 — 개인은 줄 있음 · 빨강 0 / 팀 · 그 외 · 값 없음은 줄 없음 · 빨강", async (_n, go, deadline) => {
    const person = run("individual", deadline);
    await go(person);
    expect(person.drafts).toHaveLength(1);
    expect(person.prompts[0]).toContain(PERSON_COUNT_LINE);
    expect(red(person.drafts[0])).toEqual([]);
    for (const unit of ["group", "other", undefined]) {
      const r = run(unit, deadline);
      await go(r);
      expect(r.prompts[0]).not.toContain(PERSON_COUNT_LINE);
      expect(red(r.drafts[0])).toEqual(["forbidden_word:48명", "wrong_number:48명"]);
    }
  });
  it("지시문 줄 — 지시서 글자 그대로", () => {
    expect(PERSON_COUNT_LINE).toBe("이 대회의 엔트리는 사람이다. 엔트리를 셀 때 '명'으로 쓴다(예: 48명 가운데).");
  });
  const draft = (): Doc => ({ slug: "20270102-aaaaaa", status: "draft", origin: "event_deadline", template: "result", tournamentId: "t1", ...one("글입니다."), evidence: { asOf: "지금", stats: [] } });
  it.each([true, false])("[템플릿 다시 적용] · [다시 쓰기] — 개인 %s", async (person) => {
    const seen: string[] = [];
    const out: Doc[] = [];
    const base: Doc = { getArticle: async () => draft(), createMessage: async (p: string) => (seen.push(p), reply), loadPolicyLines: async () => [], personEntries: async () => person, logError: vi.fn() };
    await reapplyTemplateCore("20270102-aaaaaa", { ...base, update: async (_s: string, p: Doc) => void out.push(p) } as never);
    await rewriteNewsDraftCore("20270102-aaaaaa", "고쳐 주세요", { ...base, newSlug: () => "20270102-bbbbbb", commit: async (d: Doc) => void out.push(d), copyPhoto: async () => undefined } as never);
    expect(seen.map((p) => p.includes(PERSON_COUNT_LINE))).toEqual([person, person]);
    expect(out.map((d) => d.checkBlocked)).toEqual([!person, !person]);
  });
  it("기획 대화 · 초안 — 개인 대회 하나를 골랐을 때만", async () => {
    const doc: PlanningDoc = { kind: "feature", category: "", tournamentIds: ["t1"], brief: "주제", messages: [], status: "open", createdBy: "u", createdAt: 0 };
    expect(buildPlanningSystem(doc, "", true, true)).toContain(PERSON_COUNT_LINE);
    expect(buildPlanningSystem(doc, "", true)).not.toContain(PERSON_COUNT_LINE);
    for (const person of [true, false]) {
      const seen: string[] = [];
      const d = (await runPlanningDraft(doc, { slug: "20270102-aaaaaa", data: "", policyLines: [], personEntries: person, createMessage: async (p) => (seen.push(p), reply) })) as unknown as Doc;
      expect(seen[0].includes(PERSON_COUNT_LINE)).toBe(person);
      expect(d.checkBlocked).toBe(!person);
    }
  });
  it.each([true, false])("[발행] 세 판 검사 · 고친 판 검사 — 개인 %s", async (person) => {
    const a = { ...draft(), ...one("48명 가운데입니다.") };
    const r = await publishNewsCore("20270102-aaaaaa", { aiOn: false, translate: async () => null, missingPhotoIds: async () => new Set<string>(), personEntries: async () => person, crownLocked: async () => true, getArticle: async () => a, commit: async () => true } as never);
    expect(r.outcome).toBe(person ? "published" : "blocked");
    const text = one("48명 가운데입니다.");
    const step = await revisionCheckStep({ ...draft(), status: "published" }, null, text, { proof: { reserveCall: async () => false, createMessage: async () => "", nowMs: () => 1 }, personEntries: person });
    expect(step!.patch.checkBlocked).toBe(!person);
  });
});

describe("나 — 율 · 률", () => {
  it.each(["선택률", "우승률", "순위점수률", "선택율", "우승율", "순위점수율"])("%s — 걸리지 않는다(순위 문장에서도)", (n) => {
    expect(findRateNames("ko", `${n} 72.8%`)).toEqual([]);
    expect(findRateClaims("ko", `${n}이 순위를 결정했습니다.`)).toEqual([]);
    expect(isRateLabel(n)).toBe(true);
  });
  it.each([["점유율", "점유율"], ["점유률", "점유률"], ["승률", "승률"], ["1등 비율", "1등 비율"], ["선택 비율", "선택 비율"], ["득표율", "득표율"]])("%s — 그대로 걸린다", (n, hit) => {
    expect(findRateNames("ko", `${n} 15%`)).toEqual([hit]);
  });
  it("우승률과 승률이 함께 있으면 승률만", () => {
    expect(findRateNames("ko", "우승률 15.0%, 승률 20%")).toEqual(["승률"]);
  });
  it("옛 규칙으로 적힌 률 빨강은 다시 검사에서 사라진다", () => {
    const d = one("선택률 72.8%입니다.");
    const old = { ...d, ...checkPatchFor(d), checkWarnings: [{ rule: "rate_name", lang: "ko", field: "body.0", match: "선택률" }], checkBlocked: true };
    expect(recheckPatch(old)).toMatchObject({ checkWarnings: [], checkBlocked: false });
  });
  it("노랑 — 지시문의 찾지 말 것 · 율 ↔ 률만 바꾸라는 답은 버린다 · 다른 고침은 남긴다", () => {
    const dont = buildProofPrompt(one("글"), ["ko"]).split("\n").find((l) => l.startsWith("찾지 말 것"))!;
    expect(dont).toContain("세 비율 이름의 끝 글자 율 · 률");
    const item = (original: string, suggestion: string) => ({ lang: "ko", field: "body.0", original, suggestion, reason: "맞춤법" });
    const r = parseProofReply(JSON.stringify({ items: [item("선택율", "선택률"), item("우승률 15%", "우승율 15%"), item("순위점수율", "순위점수률"), item("됬다", "됐다"), item("조회율", "조회률")] }), ["ko"])!;
    expect(r.map((f) => f.original)).toEqual(["됬다", "조회율"]);
  });
});
