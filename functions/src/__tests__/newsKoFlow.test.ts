/** NEWS-15 — 한글 이름 · 크라운 카드 잠금이 초안 → 노랑 → 고치기 → 다시 쓰기 · 다시 적용 · 사설까지 이어지는가. */
import { describe, expect, it, vi } from "vitest";
import { runInterimDraft, runOpenDraft, runResultDraft, runWeeklyDrafts } from "../core/newsDraftRunners";
import { mergeProof, planProofResolve, type ProofItem } from "../core/newsProofCore";
import { reapplyTemplateCore } from "../core/newsReapplyCore";
import { rewriteNewsDraftCore } from "../core/newsRewriteCore";
import { runPlanningDraft, type PlanningDoc } from "../core/newsPlanningCore";
import { TIO_LAYER_LIMITS, TIO_STYLE_SKILL } from "../core/tioKnowledge";
import type { KoName } from "../core/officialNames/koNameCore";

type Doc = Record<string, any>;
const NOW = Date.parse("2027-01-02T09:15:00+09:00");
const row = (i: number, name: string, en: string) => ({ rank: i, contestantId: `c${i}`, name, nameI18n: { ko: name, en, es: en }, crownScore: 400 - i, placementRate: 0.2, winRate: 0.1, shareRate: 0.6 });
const reply = (title: string, text: string) => JSON.stringify({ title, subhead: "", body: [{ type: "lead", text }, { type: "infographic", chart: "ribbon", title: "상위 3", items: [{ label: "V", value: 399, highlight: true }, { label: "Jinyoung", value: 398 }] }, { type: "closer", text: "끝입니다." }] });
const KO: Record<string, string> = { V: "뷔", Jinyoung: "진영" };
const koNames = vi.fn(async (_t: string, es: { id: string; name: string; nameEn?: string }[]): Promise<KoName[]> =>
  es.map((e) => (/[가-힣]/.test(e.name) ? { id: e.id, name: e.name, ko: e.name, en: e.nameEn ?? "", source: "entry" } : { id: e.id, name: e.name, ko: KO[e.name] ?? "", en: e.name, source: KO[e.name] ? "dictionary" : "none" })),
);
function base(text: string, rankings: Doc[], over: Doc = {}) {
  const out: { prompts: string[]; drafts: Doc[] } = { prompts: [], drafts: [] };
  const t = { title: "남자 아티스트", status: "active", category: "KPOP", tournamentDeadline: NOW - 1000 };
  const deps: Doc = {
    createMessage: async (p: string) => (out.prompts.push(p), reply("V, 크라운을 쓰다", text)),
    writeNewsDraft: async (d: Doc) => void out.drafts.push(d),
    newSlug: () => "20270102-aaaaaa", kstDay: () => "2027-01-02", stamp: () => "지금", nowMs: () => NOW, logError: vi.fn(), logInfo: vi.fn(),
    loadPolicyLines: async () => [], existingDraftKeys: async () => [], loadTournament: async () => t,
    loadRankingCache: async () => ({ rankings, runsTotal: 40, generatedAtMs: NOW }), koNames, ...over,
  };
  return { deps: deps as any, out, t };
}
const ROMAN = [row(1, "V", "V"), row(2, "Jinyoung", "Jinyoung"), row(3, "RM", "RM")];

describe("초안", () => {
  it("결과 기사 — 로마자 이름 엔트리도 재료 · 글 · 그림이 한글 이름 · 이름표는 번역용으로 남는다", async () => {
    const { deps, out } = base("V가 1위(399), Jinyoung이 2위(398), RM이 3위입니다. TV에도 나왔습니다.", ROMAN);
    expect(await runResultDraft("t1", deps)).toBe("written");
    const p = out.prompts[0];
    expect(p).toContain("1위 뷔 (영어 · 스페인어 기사 이름: V) Crown Score 399");
    expect(p).toContain("3위 RM (한글 이름 확인 안 됨 — 영어 그대로)");
    expect(p).toContain('Champion은 "뷔"이다');
    const d = out.drafts[0];
    expect(d.title.ko).toBe("뷔, 크라운을 쓰다");
    expect(d.body.ko[0].text).toBe("뷔가 1위(399), 진영이 2위(398), RM이 3위입니다. TV에도 나왔습니다.");
    expect(d.body.ko[1].items.map((i: Doc) => i.label)).toEqual(["뷔", "진영"]);
    expect(d.draftSeed.names).toEqual([{ ko: "뷔", en: "V" }, { ko: "진영", en: "Jinyoung" }]);
    expect(d.draftSeed.koMissing).toEqual(["RM"]);
  });
  it("이름 찾기가 실패해도 초안은 만들어진다 — 영어 그대로 · 확인 안 됨", async () => {
    const { deps, out } = base("V가 1위입니다.", ROMAN, { koNames: async () => { throw new Error("x"); } });
    expect(await runResultDraft("t1", deps)).toBe("written");
    expect(out.drafts[0].title.ko).toBe("V, 크라운을 쓰다");
    expect(out.drafts[0].draftSeed.koMissing).toEqual(["V", "Jinyoung", "RM"]);
  });
  it("장기 1위 — 할 일 줄의 이름도 한글", async () => {
    const gens = Array.from({ length: 14 }, (_, i) => ({ runsTotal: 40, seq: 14 - i, rows: ROMAN }));
    const { deps, out, t } = base("글입니다.", ROMAN, { loadArchiveGens: async () => gens, loadInterimSettings: async () => ({ streakPublishes: 14, runawayGap: 100, runawayPublishes: 4, minRuns: 10 }) });
    const r = await runInterimDraft("streak", "t1", { ...t, tournamentDeadline: NOW + 86_400_000 }, deps);
    expect(r).toBe("written");
    expect(out.prompts[0]).toContain('"뷔"이(가) 차트 발표');
  });
  it("주간 — 같은 규칙", async () => {
    const { deps, out, t } = base("V가 1위입니다.", ROMAN, { loadWeeklyArticles: async () => [] });
    const open = { ...t, tournamentDeadline: NOW + 9 * 86_400_000 };
    const r = await runWeeklyDrafts({ ...deps, loadActiveTournaments: async () => [{ id: "t1", data: open }], loadRankingCaches: async () => [{ id: "t1", data: { rankings: ROMAN, runsTotal: 40 } }] });
    expect(r.written).toEqual(["t1"]);
    expect(out.drafts[0].title.ko).toBe("뷔, 크라운을 쓰다");
  });
  it("개막 — 대회 엔트리 이름표로 바로잡는다 · 못 읽어도 만든다", async () => {
    const { deps, out, t } = base("V가 나옵니다.", [], { openNames: async () => [{ ko: "뷔", en: "V" }] });
    expect(await runOpenDraft("t1", t, deps)).toBe("written");
    expect(out.drafts[0].body.ko[0].text).toBe("뷔가 나옵니다.");
    expect(out.drafts[0].draftSeed.names).toEqual([{ ko: "뷔", en: "V" }]);
    const b = base("글", [], { openNames: async () => { throw new Error("x"); } });
    expect(await runOpenDraft("t1", t, b.deps)).toBe("written");
  });
  it("대회 제목 속 영어 이름은 바꾸지 않는다", async () => {
    const { deps, out } = base("'V 팬 대회'에서 V가 1위입니다.", ROMAN);
    await runResultDraft("t1", { ...deps, loadTournament: async () => ({ title: "V 팬 대회", status: "active", tournamentDeadline: NOW - 1 }) });
    expect(out.drafts[0].body.ko[0].text).toBe("'V 팬 대회'에서 뷔가 1위입니다.");
  });
  it("크라운 카드 — 잠긴 동안 빨강 · 풀리면 없음", async () => {
    const crown = async (locked: boolean) => {
      const { deps, out } = base("Crown Card가 퍼집니다.", ROMAN, { loadCrownLocked: async () => locked });
      await runResultDraft("t1", deps);
      return out.drafts[0].checkWarnings.filter((w: Doc) => w.rule === "crown_card").length;
    };
    expect([await crown(true), await crown(false)]).toEqual([1, 0]);
  });
  it("문체 층에 한글 이름 줄 · 3,000자 안", () => {
    expect(TIO_STYLE_SKILL).toContain("한국어판의 엔트리 이름은 재료의 한글 이름만 쓴다");
    expect(TIO_STYLE_SKILL.length).toBeLessThanOrEqual(TIO_LAYER_LIMITS.style);
  });
});

const ko = (title: string, blocks: Doc[]) => ({ slug: "20270102-aaaaaa", title: { ko: title, en: "", es: "" }, subhead: { ko: "", en: "", es: "" }, body: { ko: blocks, en: [], es: [] } });
const seed = { kind: "result", data: "근거", names: [{ ko: "뷔", en: "V" }], koMissing: ["RM"] };

describe("노랑 · 고치기", () => {
  const d: Doc = { ...ko("TV 속 V", [{ type: "lead", text: "TV의 V와 V, RM도." }, { type: "infographic", chart: "ribbon", title: "상위", items: [{ label: "V", value: 1, highlight: true }, { label: "가", value: 2 }] }]), draftSeed: seed };
  const items = mergeProof(d, ["ko"], null, NOW).proofItems;
  it("영어 이름 → 한글 이름 · 한글 없는 이름 · 자리마다", () => {
    expect(items.map((i) => [i.field, i.original, i.suggestion, i.name])).toEqual([
      ["title", "V", "뷔", { en: "V", ko: "뷔" }],
      ["body.0", "V", "뷔", { en: "V", ko: "뷔" }],
      ["body.0", "RM", "RM", { en: "RM", ko: "" }],
      ["body.1", "V", "뷔", { en: "V", ko: "뷔" }],
    ]);
    expect(items[0].reason).toBe("한국어판에 영어 이름이 쓰였습니다: V → 뷔");
    expect(items[2].reason).toBe("한글 이름을 확인하지 못했습니다: RM");
  });
  const fix = (it: ProofItem) => planProofResolve({ ...d, proofItems: items }, { itemId: it.id, action: "fix" }, "u", NOW) as Doc;
  it("[제안대로 고치기] — 그 칸의 V 를 모두, TV 는 그대로 · 그림 글자도", () => {
    expect(fix(items[0]).patch.title.ko).toBe("TV 속 뷔");
    expect(fix(items[1]).patch.body.ko[0].text).toBe("TV의 뷔와 뷔, RM도.");
    expect(fix(items[3]).patch.body.ko[1].items[0].label).toBe("뷔");
  });
  it("낱말로 쓰인 V 가 이미 없으면 TV 를 건드리지 않고 거절", () => {
    const gone = { ...d, title: { ko: "TV 이야기", en: "", es: "" }, proofItems: items };
    expect(planProofResolve(gone, { itemId: items[0].id, action: "fix" }, "u", NOW)).toEqual({ ok: false, code: "text-changed" });
  });
  it("[그대로 두기] 한 이름은 다시 검사에서도 그대로", () => {
    const k = planProofResolve({ ...d, proofItems: items }, { itemId: items[2].id, action: "keep" }, "u", NOW) as Doc;
    const again = mergeProof({ ...d, ...k.patch }, ["ko"], null, NOW).proofItems;
    expect(again.find((i) => i.original === "RM")?.state).toBe("kept");
  });
  it("외신 이름표(sourceNames)도 본다 · 이름표가 없는 옛 기사는 노랑 없음", () => {
    expect(mergeProof({ ...ko("V 소식", []), sourceNames: [{ ko: "뷔", en: "V" }] }, ["ko"], null, NOW).proofItems).toHaveLength(1);
    expect(mergeProof(ko("V 소식", []), ["ko"], null, NOW).proofItems).toEqual([]);
  });
});

describe("다시 쓰기 · 다시 적용 · 사설", () => {
  const old: Doc = { ...ko("V의 날", [{ type: "lead", text: "V입니다." }]), status: "draft", origin: "event_deadline", template: "result", tournamentId: "t1", evidence: { asOf: "", stats: [] }, draftSeed: { kind: "result", data: "근거 V" } };
  const table = async () => ({ names: [{ ko: "뷔", en: "V" }], koMissing: ["RM"] });
  it("옛 초안(이름표 없음)도 이름표를 찾아 지시문 · 글 · 재료 칸에 넣는다", async () => {
    let prompt = "";
    const create = async (p: string) => ((prompt = p), reply("V의 밤", "V와 Crown Card입니다."));
    const update = vi.fn();
    await reapplyTemplateCore("20270102-aaaaaa", { getArticle: async () => old, createMessage: create, loadPolicyLines: async () => [], update, logError: vi.fn(), koNames: table, crownLocked: async () => false } as any);
    expect(prompt).toContain("  - 뷔 (영어 · 스페인어 기사 이름: V)");
    expect(prompt).toContain("  - RM (한글 이름 확인 안 됨 — 영어 그대로)");
    const patch = update.mock.calls[0][1];
    expect(patch.title.ko).toBe("뷔의 밤");
    expect(patch.draftSeed).toEqual({ kind: "result", data: "근거 V", names: [{ ko: "뷔", en: "V" }], koMissing: ["RM"] });
    expect(patch.checkWarnings.some((w: Doc) => w.rule === "crown_card")).toBe(false);

    const commit = vi.fn();
    await rewriteNewsDraftCore("20270102-aaaaaa", "고칠 점", { getArticle: async () => old, createMessage: create, loadPolicyLines: async () => [], newSlug: () => "20270102-bbbbbb", commit, copyPhoto: vi.fn(), logError: vi.fn(), koNames: table, crownLocked: async () => true } as any);
    const doc = commit.mock.calls[0][0];
    expect(doc.title.ko).toBe("뷔의 밤");
    expect(doc.draftSeed.names).toEqual([{ ko: "뷔", en: "V" }]);
    expect(doc.checkWarnings.some((w: Doc) => w.rule === "crown_card")).toBe(true);
  });
  it("이름표 읽기가 실패해도 다시 쓴다", async () => {
    const update = vi.fn();
    await reapplyTemplateCore("20270102-aaaaaa", { getArticle: async () => old, createMessage: async () => reply("V", "글"), loadPolicyLines: async () => [], update, logError: vi.fn(), koNames: async () => { throw new Error("x"); } } as any);
    expect(update).toHaveBeenCalledTimes(1);
  });
  it("사설 · 기획 — 고른 대회들의 이름표", async () => {
    const doc = { kind: "editorial", category: "", tournamentIds: ["t1"], brief: "b", messages: [], status: "open" } as unknown as PlanningDoc;
    const d = (await runPlanningDraft(doc, { slug: "20270102-aaaaaa", data: "근거", policyLines: [], createMessage: async () => reply("V", "V입니다."), names: [{ ko: "뷔", en: "V" }], koMissing: [], crownLocked: true })) as Doc;
    expect(d.title.ko).toBe("뷔");
    expect(d.draftSeed.names).toEqual([{ ko: "뷔", en: "V" }]);
  });
});
