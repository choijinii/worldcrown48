/**
 * NEWS-4 PR 4a(원장 D-137) — [템플릿 다시 적용]: 같은 초안을 그 템플릿으로 다시 쓴다.
 * 재료는 처음 근거 그대로(웹 검색 없음 · 외신은 처음 읽은 출처 그대로) · 초안 한 건에 3번 · 4번째는 AI 를 부르기 전에 거절.
 */
import { describe, expect, it, vi } from "vitest";
import { ReapplyError, buildReapplyPrompt, planReapply, reapplyTemplateCore, type ReapplyDeps } from "../core/newsReapplyCore";
import { TIO_KIND_SKILLS } from "../core/tioKnowledge";

const draft = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  slug: "20261211-a1b2c3",
  template: "result",
  origin: "event_deadline",
  status: "draft",
  title: { ko: "옛 제목", en: "Old", es: "Viejo" },
  subhead: { ko: "옛 부제", en: "", es: "" },
  body: { ko: [{ type: "lead", text: "옛 훅 812" }, { type: "closer", text: "옛 끝" }], en: [], es: [] },
  evidence: { asOf: "2026-12-11 09:15 KST", stats: [{ label: "CONTESTANTS", value: "48" }] },
  draftSeed: { kind: "result", data: "근거 데이터 (기준시각 X):\n  - 1위 가수 A Crown Score 812", names: [{ ko: "가수 A", en: "Singer A" }] },
  ...over,
});

function fakeAi(prompt: string): string {
  if (/번역/.test(prompt) && /\((en|es)\)/.test(prompt)) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({ title: `T-${l}`, subhead: `S-${l}`, body: [{ type: "lead", text: `812 ${l}` }, { type: "paragraph", text: `p-${l}` }, { type: "closer", text: `c-${l}` }] });
  }
  return JSON.stringify({ title: "새 제목", subhead: "새 부제", blocks: [{ type: "lead", text: "새 훅 812" }, { type: "paragraph", text: "킥" }, { type: "closer", text: "새 끝" }] });
}

function deps(article: Record<string, unknown> | null) {
  const updates: { slug: string; patch: Record<string, unknown>; guard?: { prevCount: number } }[] = [];
  const prompts: string[] = [];
  const d: ReapplyDeps = {
    getArticle: async () => article,
    createMessage: vi.fn(async (p: string) => {
      prompts.push(p);
      return fakeAi(p);
    }),
    loadPolicyLines: async () => [],
    update: async (slug, patch, guard) => {
      updates.push({ slug, patch, guard });
    },
    logError: () => {},
  };
  return { d, updates, prompts };
}

describe("planReapply — 판단", () => {
  it("없는 초안 · 초안이 아닌 기사 · 3번을 다 쓴 초안은 거절", () => {
    expect(() => planReapply(null)).toThrow(new ReapplyError("not-found"));
    expect(() => planReapply(draft({ status: "published" }))).toThrow(new ReapplyError("not-draft"));
    expect(() => planReapply(draft({ templateApplyCount: 3 }))).toThrow(new ReapplyError("reapply-limit"));
  });
  it("몇 번째인지 · 어느 종류 스킬인지", () => {
    expect(planReapply(draft())).toEqual({ kind: "result", count: 1 });
    expect(planReapply(draft({ templateApplyCount: 2 }))).toEqual({ kind: "result", count: 3 });
    expect(planReapply(draft({ template: "column", origin: "cron_press" })).kind).toBe("press");
    expect(planReapply(draft({ template: "column", origin: "manual_ai" })).kind).toBe("column");
  });
});

describe("buildReapplyPrompt — 같은 재료 · 지금 초안", () => {
  it("그 종류 스킬 · 처음 재료 · 지금 한국어 글 · 새 사실 금지 줄", () => {
    const p = buildReapplyPrompt({ kind: "result", article: draft(), policyLines: [] });
    expect(p).toContain(TIO_KIND_SKILLS.result);
    expect(p).toContain("1위 가수 A Crown Score 812");
    expect(p).toContain("옛 제목");
    expect(p).toContain("옛 훅 812");
    expect(p).toContain("새 사실 · 새 숫자를 더하지 않는다");
  });
  it("처음 재료가 없는 옛 초안은 근거 스냅샷 줄을 쓴다", () => {
    const p = buildReapplyPrompt({ kind: "result", article: draft({ draftSeed: undefined }), policyLines: [] });
    expect(p).toContain("CONTESTANTS: 48");
  });
  it("외신 — 처음 읽은 출처를 재료로 · 웹 검색 없음 · 그림 조각 없음", () => {
    const article = draft({ template: "column", origin: "cron_press", draftSeed: undefined, sources: [{ outlet: "Billboard", title: "Hot 100", url: "https://www.billboard.com/a", readAt: "2026-12-11" }] });
    const p = buildReapplyPrompt({ kind: "press", article, policyLines: [] });
    expect(p).toContain("Billboard · Hot 100 · https://www.billboard.com/a");
    expect(p).toContain("웹 검색을 하지 않는다");
    expect(p).toContain("그림 조각(infographic)은 만들지 않는다");
  });
});

describe("reapplyTemplateCore", () => {
  it("같은 문서의 글을 3언어로 바꾸고 횟수를 올리고 발행 전 검사를 다시 한다", async () => {
    const x = deps(draft());
    const r = await reapplyTemplateCore("20261211-a1b2c3", x.d);
    expect(r).toEqual({ slug: "20261211-a1b2c3", count: 1 });
    expect(x.updates).toHaveLength(1);
    const patch = x.updates[0].patch as { title: { ko: string; en: string }; body: { ko: unknown[]; en: unknown[] }; templateApplyCount: number; checkedText: unknown; checkBlocked: boolean; checkWarnings: unknown[] };
    expect(patch.title).toEqual({ ko: "새 제목", en: "T-en", es: "T-es" });
    expect(patch.body.ko).toHaveLength(3);
    expect(patch.body.en).toHaveLength(3);
    expect(patch.templateApplyCount).toBe(1);
    expect(patch.checkedText).toEqual({ title: patch.title, subhead: { ko: "새 부제", en: "S-en", es: "S-es" }, body: patch.body });
    expect(patch.checkBlocked).toBe(false);
    // 사진 · 출처 · 근거 · 상태는 건드리지 않는다
    for (const k of ["status", "photo", "sources", "evidence", "draftSeed", "publishedAt"]) expect(k in patch).toBe(false);
    // 번역에 이름 대응이 넘어간다
    expect(x.prompts.find((p) => /\(en\)/.test(p))).toContain("가수 A → Singer A");
  });
  it("4번째는 AI 를 부르기 전에 거절한다", async () => {
    const x = deps(draft({ templateApplyCount: 3 }));
    await expect(reapplyTemplateCore("20261211-a1b2c3", x.d)).rejects.toThrow(new ReapplyError("reapply-limit"));
    expect(x.d.createMessage).not.toHaveBeenCalled();
    expect(x.updates).toHaveLength(0);
  });
  it("AI 답이 깨지면 글도 횟수도 바꾸지 않는다", async () => {
    const x = deps(draft());
    x.d.createMessage = vi.fn(async () => "기사를 쓸 수 없습니다");
    await expect(reapplyTemplateCore("20261211-a1b2c3", x.d)).rejects.toThrow();
    expect(x.updates).toHaveLength(0);
  });
  it("외신 — 답에 그림 조각이 와도 뺀다", async () => {
    const x = deps(draft({ template: "column", origin: "cron_press", draftSeed: undefined, sources: [] }));
    x.d.createMessage = vi.fn(async (p: string) =>
      /번역/.test(p)
        ? JSON.stringify({ title: "T", subhead: "S", body: [{ type: "lead", text: "l" }, { type: "closer", text: "c" }] })
        : JSON.stringify({ title: "새 제목", subhead: "", blocks: [{ type: "lead", text: "훅" }, { type: "infographic", chart: "bar", title: "x", items: [{ label: "a", value: 1 }] }, { type: "closer", text: "끝" }] }),
    );
    await reapplyTemplateCore("20261211-a1b2c3", x.d);
    expect((x.updates[0].patch.body as { ko: { type: string }[] }).ko.map((b) => b.type)).toEqual(["lead", "closer"]);
  });
  // ── NEWS-5 — 대표가 넣은 그림 · 요약 띠는 다시 적용 뒤에도 남는다 ──
  it("NEWS-5 — 지금 판의 요약 띠 · 그림은 같은 자리에 남고 AI 의 새 그림은 버린다 · 영어 판은 그 판 글자", async () => {
    const band = { type: "hero", kicker: "CHART", title: "띠 제목", subtitle: "설명" };
    const fig = { type: "infographic", chart: "pie", title: "점수", items: [{ label: "A", value: 812, highlight: true }, { label: "B", value: 100 }] };
    const figEn = { ...fig, title: "Score" };
    const body = {
      ko: [band, { type: "lead", text: "옛 훅 812" }, fig, { type: "closer", text: "옛 끝" }],
      en: [{ ...band, title: "Band" }, { type: "lead", text: "old 812" }, figEn, { type: "closer", text: "end" }],
      es: [],
    };
    const x = deps(draft({ body }));
    x.d.createMessage = vi.fn(async (p: string) =>
      /번역/.test(p) && /\((en|es)\)/.test(p)
        ? fakeAi(p)
        : JSON.stringify({ title: "새 제목", subhead: "새 부제", blocks: [{ type: "lead", text: "새 훅 812" }, { type: "infographic", chart: "bar", title: "AI", items: [{ label: "x", value: 1 }, { label: "y", value: 2 }] }, { type: "paragraph", text: "킥" }, { type: "closer", text: "새 끝" }] }),
    );
    await reapplyTemplateCore("20261211-a1b2c3", x.d);
    const out = x.updates[0].patch.body as Record<string, { type: string; title?: string }[]>;
    expect(out.ko.map((b) => b.type)).toEqual(["hero", "lead", "infographic", "paragraph", "closer"]);
    expect(out.ko[2].title).toBe("점수");
    expect(out.en.map((b) => b.type)).toEqual(["hero", "lead", "infographic", "paragraph", "closer"]);
    expect(out.en[0].title).toBe("Band");
    expect(out.en[2]).toEqual(figEn);
    // 옛 판이 빈 스페인어는 한국어 조각으로
    expect(out.es[2].title).toBe("점수");
    // 발행 전 검사는 남긴 조각까지 본다(그림 숫자 100 은 새 글에 없다 → 빨강)
    expect(x.updates[0].patch.checkBlocked).toBe(true);
  });
  // ── 독립 검토 지적(2026-12-11) ──
  it("쓰는 순간의 지킴 — 읽을 때의 횟수를 함께 넘긴다(그 사이 또 눌렀거나 발행했으면 어댑터가 거절)", async () => {
    const x = deps(draft({ templateApplyCount: 1 }));
    await reapplyTemplateCore("20261211-a1b2c3", x.d);
    expect(x.updates[0].guard).toEqual({ prevCount: 1 });
  });
  it("번역이 한 언어라도 실패하면 글도 횟수도 바꾸지 않는다(멀쩡한 영어 · 스페인어 판을 한국어로 덮지 않는다)", async () => {
    const x = deps(draft());
    x.d.createMessage = vi.fn(async (p: string) => {
      if (/번역/.test(p) && p.includes("(es)")) throw new Error("overloaded");
      return fakeAi(p);
    });
    await expect(reapplyTemplateCore("20261211-a1b2c3", x.d)).rejects.toThrow();
    expect(x.updates).toHaveLength(0);
  });
  it("외신 — 근거 칸의 웹 검색 수 · 비용은 재료가 아니다", () => {
    const a = draft({ template: "column", origin: "cron_press", draftSeed: undefined, sources: [{ outlet: "Example", title: "t", url: "https://e.com/1" }], evidence: { asOf: "x", stats: [{ label: "웹 검색", value: "3" }, { label: "비용(USD)", value: "0.1234" }] } });
    const p = buildReapplyPrompt({ kind: "press", article: a, policyLines: [] });
    expect(p).not.toContain("0.1234");
    expect(p).not.toContain("비용(USD)");
    expect(p).toContain("Example · t · https://e.com/1");
  });
});
