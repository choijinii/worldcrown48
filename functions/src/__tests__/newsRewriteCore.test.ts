/**
 * NEWS-8 PR 2 ⑤ — [다시 쓰기]를 외신이 아닌 초안에도: 한 초안에 2번 · 새 초안 + 옛 초안 보관 · TIO 답 ·
 * 재료 = draftSeed(없으면 근거 스냅샷 줄) + 지금 한국어 글 · 웹 검색 없음 · 대표가 넣은 그림 · 띠 남김.
 */
import { describe, expect, it, vi } from "vitest";
import { NewsRewriteError, buildNewsRewritePrompt, planNewsRewrite, rewriteNewsDraftCore, type NewsRewriteDeps } from "../core/newsRewriteCore";

const FIG = { type: "infographic", chart: "bar", title: "대표 그림", items: [{ label: "A", value: 812, highlight: true }, { label: "B", value: 640 }] };
const BAND = { type: "hero", kicker: "CHART", title: "대표 띠", subtitle: "" };
const draft = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  slug: "20261215-a1b2c3",
  template: "result",
  origin: "event_deadline",
  status: "draft",
  tournamentId: "t1",
  title: { ko: "옛 제목", en: "Old", es: "Viejo" },
  subhead: { ko: "옛 부제", en: "", es: "" },
  body: {
    ko: [{ type: "lead", text: "옛 훅 812" }, BAND, { type: "paragraph", text: "옛 데이터" }, FIG, { type: "closer", text: "옛 끝" }],
    en: [{ type: "lead", text: "old 812" }, BAND, { type: "paragraph", text: "old" }, FIG, { type: "closer", text: "end" }],
    es: [{ type: "lead", text: "viejo 812" }, BAND, { type: "paragraph", text: "viejo" }, FIG, { type: "closer", text: "fin" }],
  },
  evidence: { asOf: "2026-12-15 09:00 KST", stats: [{ label: "엔트리", value: "48" }] },
  draftSeed: { kind: "result", data: "근거 데이터: 1위 가수 A Crown Score 812" },
  rewriteCount: 0,
  templateApplyCount: 2,
  proofItems: [{ id: "x" }],
  ...over,
});

function fakeAi(prompt: string): string {
  if (/번역/.test(prompt) && /\((en|es)\)/.test(prompt)) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({ title: `T-${l}`, subhead: `S-${l}`, body: [{ type: "lead", text: `812 ${l}` }, { type: "paragraph", text: `p-${l}` }, { type: "closer", text: `c-${l}` }] });
  }
  return JSON.stringify({ title: "새 제목", subhead: "새 부제", blocks: [{ type: "lead", text: "새 훅 812" }, { type: "paragraph", text: "새 데이터" }, { type: "closer", text: "새 끝" }], rewriteReply: "리드를 짧게 고쳤습니다." });
}

function deps(article: Record<string, unknown> | null) {
  const saved: { doc: Record<string, unknown>; from: string; prevCount: number }[] = [];
  const photos: [string, string][] = [];
  const prompts: string[] = [];
  const d: NewsRewriteDeps = {
    getArticle: async () => article,
    createMessage: vi.fn(async (p: string) => {
      prompts.push(p);
      return fakeAi(p);
    }),
    loadPolicyLines: async () => [],
    newSlug: () => "20261215-ffffff",
    commit: async (doc, from, prevCount) => {
      saved.push({ doc, from, prevCount });
    },
    copyPhoto: async (a, b) => {
      photos.push([a, b]);
    },
    logError: () => {},
  };
  return { d, saved, photos, prompts };
}

describe("planNewsRewrite — 판단(AI 를 부르기 전)", () => {
  it("없는 초안 · 초안 아님 · 외신(따로 있는 길) · 2번 다 씀 · 고칠 점 없음/너무 김은 거절", () => {
    expect(() => planNewsRewrite(null, "x")).toThrow(new NewsRewriteError("not-found"));
    expect(() => planNewsRewrite(draft({ status: "published" }), "x")).toThrow(new NewsRewriteError("not-draft"));
    expect(() => planNewsRewrite(draft({ origin: "cron_press", template: "column" }), "x")).toThrow(new NewsRewriteError("use-press"));
    expect(() => planNewsRewrite(draft({ rewriteCount: 2 }), "x")).toThrow(new NewsRewriteError("rewrite-limit"));
    expect(() => planNewsRewrite(draft(), "  ")).toThrow(new NewsRewriteError("bad-note"));
    expect(() => planNewsRewrite(draft(), "가".repeat(301))).toThrow(new NewsRewriteError("bad-note"));
  });
  it("종류 스킬 · 몇 번째", () => {
    expect(planNewsRewrite(draft(), " 리드를 짧게 ")).toEqual({ kind: "result", count: 1, note: "리드를 짧게" });
    expect(planNewsRewrite(draft({ rewriteCount: 1, template: "column", origin: "manual_ai" }), "x")).toMatchObject({ kind: "column", count: 2 });
  });
});

describe("buildNewsRewritePrompt — 재료 · 고칠 점 · 검색 없음", () => {
  it("draftSeed 와 지금 한국어 글 · 고칠 점 · TIO 답 칸 · 웹 검색 하지 않음", () => {
    const p = buildNewsRewritePrompt({ kind: "result", article: draft(), note: "리드를 짧게", policyLines: [] });
    expect(p).toContain("근거 데이터: 1위 가수 A Crown Score 812");
    expect(p).toContain("옛 데이터");
    expect(p).toContain("리드를 짧게");
    expect(p).toContain("rewriteReply");
    expect(p).toContain("웹 검색을 하지 않는다");
  });
  it("draftSeed 가 없는 옛 초안은 근거 스냅샷 줄", () => {
    const p = buildNewsRewritePrompt({ kind: "result", article: draft({ draftSeed: undefined }), note: "x", policyLines: [] });
    expect(p).toContain("엔트리: 48");
  });
});

describe("rewriteNewsDraftCore — 새 초안 + 옛 초안 보관", () => {
  it("새 초안: 새 글 세 언어 · 다시 쓰기 칸 · TIO 답 · 대표 그림 · 띠 그 자리 · 사진 넘김 · 재료 칸 그대로", async () => {
    const f = deps(draft());
    const r = await rewriteNewsDraftCore("20261215-a1b2c3", "리드를 짧게", f.d);
    expect(r).toEqual({ outcome: "created", slug: "20261215-ffffff" });
    expect(f.saved).toHaveLength(1);
    const { doc, from, prevCount } = f.saved[0];
    expect(from).toBe("20261215-a1b2c3");
    expect(prevCount).toBe(0);
    expect(doc).toMatchObject({
      slug: "20261215-ffffff",
      status: "draft",
      template: "result",
      origin: "event_deadline",
      tournamentId: "t1",
      rewriteCount: 1,
      rewriteOf: "20261215-a1b2c3",
      rewriteNote: "리드를 짧게",
      rewriteReply: "리드를 짧게 고쳤습니다.",
      draftSeed: { kind: "result", data: "근거 데이터: 1위 가수 A Crown Score 812" },
    });
    expect((doc.title as Record<string, string>).ko).toBe("새 제목");
    const ko = (doc.body as Record<string, { type: string }[]>).ko.map((b) => b.type);
    expect(ko).toContain("infographic");
    expect(ko).toContain("hero");
    // NEWS-10(D-168) — 새 초안은 한국어만 · 번역 호출 없음
    expect((doc.body as Record<string, { type: string }[]>).en).toEqual([]);
    expect((doc.title as Record<string, string>).es).toBe("");
    expect(f.prompts.filter((p) => /\((en|es)\)/.test(p))).toHaveLength(0);
    expect(doc).not.toHaveProperty("proofItems");
    expect(doc).not.toHaveProperty("templateApplyCount");
    expect(doc).toHaveProperty("checkedText");
    expect(f.photos).toEqual([["20261215-a1b2c3", "20261215-ffffff"]]);
    expect(f.prompts.some((p) => p.includes("웹 검색"))).toBe(true);
  });
  it("2번 다 쓴 초안은 AI 를 부르지 않고 거절", async () => {
    const f = deps(draft({ rewriteCount: 2 }));
    await expect(rewriteNewsDraftCore("20261215-a1b2c3", "x", f.d)).rejects.toThrow(new NewsRewriteError("rewrite-limit"));
    expect(f.d.createMessage).not.toHaveBeenCalled();
  });
});

describe("NEWS-11 — 직접 넣은 본문 사진은 새 초안 자리로 파일을 복사한다(빨강 '남의 자리'가 안 뜨게)", () => {
  it("upload 본문 사진은 새 slug 자리 · 한 번만 복사 · 폴더 사진은 그대로(NEWS-10 — 새 초안은 한국어 판만)", async () => {
    const up = { url: "https://img.test/news-photos/articles/old/1.jpg", thumbUrl: "https://img.test/t.jpg", author: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, kind: "upload", credit: "c", storagePath: "news-photos/articles/20261214-aaaaaa/1.jpg" };
    const folder = { url: "https://img.test/news-default/kpop/x/_d/a.jpg", author: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, kind: "folder", credit: "f", photoId: "kpop_x_a" };
    const withPhotos = (l: string) => [
      { type: "lead", text: `L-${l}` },
      { type: "photo", photo: up },
      { type: "paragraph", text: `P-${l}` },
      { type: "photo", photo: folder },
      { type: "closer", text: `C-${l}` },
    ];
    const w = deps(draft({ body: { ko: withPhotos("ko"), en: withPhotos("en"), es: withPhotos("es") } }));
    const copied: string[] = [];
    w.d.copyUploadFiles = async (storagePath, toSlug) => {
      copied.push(`${storagePath}>${toSlug}`);
      return { url: `https://img.test/news-photos/articles/${toSlug}/c.jpg`, thumbUrl: `https://img.test/news-photos/articles/${toSlug}/c_t.jpg`, storagePath: `news-photos/articles/${toSlug}/c.jpg` };
    };
    await rewriteNewsDraftCore("20261214-aaaaaa", "고쳐 주세요", w.d);
    expect(copied).toEqual(["news-photos/articles/20261214-aaaaaa/1.jpg>20261215-ffffff"]);
    const body = w.saved[0].doc.body as Record<string, { type: string; photo?: { storagePath?: string; photoId?: string } }[]>;
    const ph = body.ko.filter((b) => b.type === "photo");
    expect(ph.map((b) => b.photo?.storagePath ?? b.photo?.photoId)).toEqual(["news-photos/articles/20261215-ffffff/c.jpg", "kpop_x_a"]);
    expect(body.en).toEqual([]);
  });
});

describe("TIOZ-CHECK-1 — [다시 쓰기]를 지나도 사실 줄(draftSeed.facts)이 남는다", () => {
  it("새 초안의 draftSeed.facts = 옛 초안 그대로", async () => {
    const facts = ['대회 공식 이름: 한국어 "러브 옵션" · 영어 "Love Options"', '장기 1위: "A" — 차트 발표 14번 연속 1위 = 7일'];
    const f = deps(draft({ draftSeed: { kind: "streak", data: "근거 데이터: 1위 A", facts } }));
    await rewriteNewsDraftCore("20261215-a1b2c3", "리드를 짧게", f.d);
    expect((f.saved[0].doc.draftSeed as { facts?: string[] }).facts).toEqual(facts);
  });
});
