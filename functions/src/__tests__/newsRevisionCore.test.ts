/**
 * NEWS-7 ③ — 발행된 기사의 글 · 그림 고친 판(원장 D-133 남은 몫).
 * [저장] → 고친 판(news_revisions/{slug}) · 지면은 옛 판 그대로 · 고친 판 글을 서버가 검사(그림 글자 번역 → 빨강 · 노랑).
 */
import { describe, expect, it, vi } from "vitest";
import { RevisionError, parseRevisionInput, revisionCheckStep, saveRevisionTextCore, type RevisionStoreDeps } from "../core/newsRevisionCore";
import type { FigureTranslateDeps } from "../core/newsFigureTranslateCore";
import type { ProofRunDeps } from "../core/newsProofCore";

const L = (ko: string, en = `${ko} en`, es = `${ko} es`) => ({ ko, en, es });
const body = (t: string) => ({ ko: [{ type: "lead", text: t }], en: [{ type: "lead", text: `${t} en` }], es: [{ type: "lead", text: `${t} es` }] });
const text = (title: string, lead = "팬이 모였습니다") => ({ title: L(title), subhead: L(""), body: body(lead) });
type T = ReturnType<typeof text>;
const proofed = (t: T) => Object.fromEntries((["ko", "en", "es"] as const).map((l) => [l, { title: t.title[l], subhead: t.subhead[l], body: t.body[l] }]));
const live = (over: Record<string, unknown> = {}) => ({
  status: "published",
  ...text("옛 제목"),
  checkedText: text("옛 제목"),
  checkWarnings: [],
  checkBlocked: false,
  proofItems: [],
  proofBlocked: false,
  proofStatus: "done",
  proofCheckedText: proofed(text("옛 제목")),
  ...over,
});

describe("parseRevisionInput", () => {
  it("slug · 제목 · 부제 · 본문(세 언어)을 받는다", () => {
    expect(parseRevisionInput({ slug: "20261214-abcdef", ...text("새 제목") })).toEqual({ slug: "20261214-abcdef", text: text("새 제목") });
  });
  it("모양이 틀리면 bad-request", () => {
    expect(() => parseRevisionInput({ slug: "a/b", ...text("x") })).toThrow(RevisionError);
    expect(() => parseRevisionInput({ slug: "s", title: "x", subhead: L(""), body: body("x") })).toThrow(RevisionError);
    expect(() => parseRevisionInput({ slug: "s", ...text("x"), body: { ko: [], en: [], es: [] } })).toThrow(RevisionError);
    expect(() => parseRevisionInput({ slug: "s", ...text("x"), body: { ...body("x"), en: [{ type: "lead", text: "" }] } })).toThrow(RevisionError);
  });
  it("그림 3개 · 띠 2개는 bad-request(편집기와 같은 상한)", () => {
    const fig = { type: "infographic", chart: "bar", title: "그림", items: [{ label: "a", value: 1 }, { label: "b", value: 2 }] };
    const band = { type: "hero", kicker: "", title: "띠", subtitle: "" };
    const three = { ko: [fig, fig, fig], en: [fig, fig, fig], es: [fig, fig, fig] };
    expect(() => parseRevisionInput({ slug: "s", ...text("x"), body: three })).toThrow(RevisionError);
    const bands = { ko: [band, band], en: [band, band], es: [band, band] };
    expect(() => parseRevisionInput({ slug: "s", ...text("x"), body: bands })).toThrow(RevisionError);
  });
});

function store(article: Record<string, unknown> | null): RevisionStoreDeps & { set: ReturnType<typeof vi.fn>; clear: ReturnType<typeof vi.fn> } {
  const set = vi.fn(async () => undefined);
  const clear = vi.fn(async () => undefined);
  return { getArticle: async () => article, setRevisionText: set, clearRevisionText: clear, set, clear };
}

describe("saveRevisionTextCore", () => {
  it("발행된 기사 — 고친 판에 글을 적고 지면은 건드리지 않는다", async () => {
    const s = store(live());
    expect(await saveRevisionTextCore({ slug: "s", text: text("새 제목") }, s)).toEqual({ outcome: "saved" });
    expect(s.set).toHaveBeenCalledWith("s", text("새 제목"));
  });
  it("지면과 같은 글로 되돌리면 고친 판의 글을 지운다", async () => {
    const s = store(live());
    expect(await saveRevisionTextCore({ slug: "s", text: text("옛 제목") }, s)).toEqual({ outcome: "cleared" });
    expect(s.clear).toHaveBeenCalledWith("s");
  });
  it("발행된 기사가 아니면 not-published · 없으면 not-found", async () => {
    await expect(saveRevisionTextCore({ slug: "s", text: text("x") }, store({ status: "draft" }))).rejects.toMatchObject({ code: "not-published" });
    await expect(saveRevisionTextCore({ slug: "s", text: text("x") }, store(null))).rejects.toMatchObject({ code: "not-found" });
  });
});

describe("revisionCheckStep — 고친 판 저장 뒤 서버 검사 한 단계", () => {
  const noAi: FigureTranslateDeps = { reserveCall: async () => false, createMessage: async () => "" };
  const proof = (findings = "[]"): ProofRunDeps => ({ reserveCall: async () => true, createMessage: async () => JSON.stringify({ items: JSON.parse(findings) }), nowMs: () => 1 });

  it("글 고친 판이 없으면 null", async () => {
    expect(await revisionCheckStep(live(), null, { photo: null }, { figure: noAi, proof: proof() })).toBeNull();
  });
  it("지면 기사가 발행 상태가 아니면 null", async () => {
    expect(await revisionCheckStep(live({ status: "archived" }), null, text("새 제목"), { figure: noAi, proof: proof() })).toBeNull();
  });
  it("고친 판 글을 검사해 검사 칸을 고친 판에 적는다(지면 기사 칸이 아니다)", async () => {
    const step = await revisionCheckStep(live(), null, text("애정 전쟁의 시작"), { figure: noAi, proof: proof() });
    expect(step?.kind).toBe("check");
    expect(step!.patch.checkBlocked).toBe(true);
    expect(step!.patch.checkWarnings).toContainEqual({ rule: "forbidden_word", lang: "ko", field: "title", match: "전쟁" });
    expect(step!.patch.checkedText).toEqual(text("애정 전쟁의 시작"));
  });
  it("이미 검사한 글이면 다시 쓰지 않는다(자기 쓰기)", async () => {
    const rev = { ...text("새 제목"), checkedText: text("새 제목"), checkWarnings: [], checkBlocked: false, proofCheckedText: proofed(text("새 제목")) };
    expect(await revisionCheckStep(live(), rev, rev, { figure: noAi, proof: proof() })).toBeNull();
  });
  it("그림을 넣었으면 먼저 그 글자를 옮기고(translate) 검사는 다음 단계로", async () => {
    const fig = { type: "infographic", chart: "bar", title: "구독자", items: [{ label: "가", value: 812 }, { label: "나", value: 640 }] };
    const b = { ko: [...body("팬 812명").ko, fig], en: [...body("팬 812명").en, fig], es: [...body("팬 812명").es, fig] };
    const figure: FigureTranslateDeps = { reserveCall: async () => true, createMessage: async (p) => JSON.stringify(p.includes("English") ? ["Subscribers", "A", "B"] : ["Suscriptores", "A", "B"]) };
    const step = await revisionCheckStep(live(), null, { ...text("새 제목"), body: b }, { figure, proof: proof() });
    expect(step?.kind).toBe("translate");
    expect((step!.patch.body as typeof b).en[1]).toMatchObject({ title: "Subscribers", items: [{ label: "A", value: 812 }, { label: "B", value: 640 }] });
    expect(step!.patch.figureAuto).toEqual({ en: ["Subscribers", "A", "B"], es: ["Suscriptores", "A", "B"] });
  });
});

describe("NEWS-11 — 고친 판의 본문 사진", () => {
  const noAi: FigureTranslateDeps = { reserveCall: async () => false, createMessage: async () => "" };
  const proof: ProofRunDeps = { reserveCall: async () => true, createMessage: async () => JSON.stringify({ items: [] }), nowMs: () => 1 };
  const photo = { url: "https://firebasestorage.googleapis.com/v0/b/b/o/" + encodeURIComponent("news-default/kpop/chart/_d/a.jpg") + "?alt=media", author: "A", licenseName: "CC BY 2.0", licenseUrl: "", sourcePageUrl: "", isDefault: true, kind: "folder", photoId: "kpop_chart_a" };
  const withPhoto = (n: number) => {
    const t = text("새 제목");
    const ph = Array.from({ length: n }, () => ({ type: "photo", photo }));
    return { ...t, body: { ko: [...t.body.ko, ...ph], en: [...t.body.en, ...ph], es: [...t.body.es, ...ph] } };
  };
  it("사진 4장 고친 판은 받지 않는다 · 3장은 받는다", () => {
    expect(() => parseRevisionInput({ slug: "20261214-abcdef", ...withPhoto(4) })).toThrow(new RevisionError("bad-request"));
    expect(parseRevisionInput({ slug: "20261214-abcdef", ...withPhoto(3) }).slug).toBe("20261214-abcdef");
  });
  it("내린 폴더 사진이 든 고친 판은 빨강 photo 로 잠긴다(missingPhotoIds 로 읽어 넘김)", async () => {
    const asked: unknown[] = [];
    const step = await revisionCheckStep(live({ slug: "20261214-abcdef" }), null, withPhoto(1), {
      figure: noAi,
      proof,
      missingPhotoIds: async (b) => {
        asked.push(b);
        return new Set(["kpop_chart_a"]);
      },
    });
    expect(asked).toHaveLength(1);
    expect(step?.kind).toBe("check");
    const patch = step!.patch as { checkBlocked: boolean; checkWarnings: { rule: string }[] };
    expect(patch.checkBlocked).toBe(true);
    expect(patch.checkWarnings.filter((w) => w.rule === "photo")).toHaveLength(3);
  });
});
