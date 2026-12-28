/**
 * NEWS-10(원장 D-168) — [발행] · [다시 발행] = 서버 한 번: 한국어가 마지막 번역 뒤 바뀌었으면 번역 → 세 판 빨강 → 빨강 0 이면 발행.
 */
import { describe, expect, it } from "vitest";
import { prepareRepublishCore, publishNewsCore, type PublishCoreDeps } from "../core/newsPublishCore";

type Doc = Record<string, unknown>;
const L = (ko: string, en = "", es = "") => ({ ko, en, es });
const lead = (t: string) => [{ type: "lead", text: t }];
const draft = (over: Doc = {}): Doc => ({
  status: "draft",
  title: L("가수 A, 812점"),
  subhead: L("부제"),
  body: { ko: lead("팬 812명이 골랐습니다"), en: [], es: [] },
  draftSeed: { kind: "result", data: "x", names: [{ ko: "가수 A", en: "Singer A" }] },
  ...over,
});
const good = (input: { title: string; subhead: string; body: unknown[] }) => ({
  title: { ko: input.title, en: "Singer A, 812 points", es: "Singer A, 812 puntos" },
  subhead: { ko: input.subhead, en: "Sub", es: "Sub" },
  body: { ko: input.body, en: lead("812 fans picked"), es: lead("812 fans eligieron") },
});

function fake(article: Doc | null, opts: { aiOn?: boolean; translate?: PublishCoreDeps["translate"]; commitOk?: boolean } = {}) {
  const calls: { input: unknown }[] = [];
  const commits: { patch: Doc; publish: boolean }[] = [];
  const deps: PublishCoreDeps & { getArticle: (s: string) => Promise<Doc | null>; commit: (s: string, read: Doc, patch: Doc, publish: boolean) => Promise<boolean> } = {
    aiOn: opts.aiOn ?? true,
    translate: async (input) => {
      calls.push({ input });
      return opts.translate ? opts.translate(input) : good(input as never);
    },
    missingPhotoIds: async () => new Set(),
    getArticle: async () => article,
    commit: async (_s, _r, patch, publish) => {
      commits.push({ patch, publish });
      return opts.commitOk ?? true;
    },
  };
  return { deps, calls, commits };
}

describe("publishNewsCore", () => {
  it("처음 발행 — 한국어로 번역(엔트리 이름 표 넘김) → 세 판 검사 → 발행 · 번역 기록(translatedKo)을 남긴다", async () => {
    const f = fake(draft());
    expect(await publishNewsCore("s1", f.deps)).toEqual({ outcome: "published" });
    expect(f.calls).toHaveLength(1);
    expect((f.calls[0].input as { names: unknown }).names).toEqual([{ ko: "가수 A", en: "Singer A" }]);
    const { patch, publish } = f.commits[0];
    expect(publish).toBe(true);
    expect((patch.title as Doc).en).toBe("Singer A, 812 points");
    expect(patch.translatedKo).toEqual({ title: "가수 A, 812점", subhead: "부제", body: lead("팬 812명이 골랐습니다") });
    expect(patch.checkBlocked).toBe(false);
    expect(patch.checkedText).toEqual({ title: patch.title, subhead: patch.subhead, body: patch.body });
  });

  it("한국어를 고치지 않았으면 번역 호출 0번(내린 기사 다시 발행)", async () => {
    const t = good({ title: "가수 A, 812점", subhead: "부제", body: lead("팬 812명이 골랐습니다") });
    const f = fake(draft({ status: "archived", ...t, translatedKo: { title: "가수 A, 812점", subhead: "부제", body: lead("팬 812명이 골랐습니다") } }));
    expect(await publishNewsCore("s1", f.deps)).toEqual({ outcome: "published" });
    expect(f.calls).toHaveLength(0);
    expect(f.commits[0].patch.translatedKo).toBeUndefined();
  });

  it("한국어를 한 글자라도 고쳤으면 다시 번역", async () => {
    const t = good({ title: "가수 A, 812점!", subhead: "부제", body: lead("팬 812명이 골랐습니다") });
    const f = fake(draft({ ...t, translatedKo: { title: "가수 A, 812점", subhead: "부제", body: lead("팬 812명이 골랐습니다") } }));
    await publishNewsCore("s1", f.deps);
    expect(f.calls).toHaveLength(1);
  });

  it("번역본에서 빨강 → 발행하지 않고 번역 · 검사 칸 · 기록만 적는다(blocked)", async () => {
    const f = fake(draft(), { translate: async (input) => ({ ...good(input as never), title: { ko: "", en: "Singer A, 700 points", es: "Singer A, 812 puntos" }, body: { ko: (input as { body: unknown[] }).body, en: lead("700 fans picked"), es: lead("812 fans eligieron") } }) as never });
    expect(await publishNewsCore("s1", f.deps)).toEqual({ outcome: "blocked" });
    expect(f.commits).toHaveLength(1);
    expect(f.commits[0].publish).toBe(false);
    expect(f.commits[0].patch.checkBlocked).toBe(true);
    expect((f.commits[0].patch.checkWarnings as { lang: string }[]).some((w) => w.lang === "en")).toBe(true);
    expect(f.commits[0].patch.translatedKo).toBeDefined();
  });

  it("이미 푼 같은 빨강([경고 풀기])은 다시 잠그지 않는다", async () => {
    const f = fake(
      draft({ clearedWarnings: [{ rule: "lang_mismatch", lang: "en", field: "article", match: "812", by: "u", at: 1 }] }),
      { translate: async (input) => ({ ...good(input as never), title: { ko: "", en: "Singer A", es: "Singer A, 812 puntos" }, body: { ko: (input as { body: unknown[] }).body, en: lead("fans picked"), es: lead("812 fans eligieron") } }) as never },
    );
    expect(await publishNewsCore("s1", f.deps)).toEqual({ outcome: "published" });
  });

  it("번역이 한 언어라도 실패하면 아무것도 쓰지 않는다", async () => {
    const f = fake(draft(), { translate: async () => null });
    expect(await publishNewsCore("s1", f.deps)).toEqual({ outcome: "translate-failed" });
    expect(f.commits).toHaveLength(0);
  });

  it("번역하는 사이 글이 바뀌었으면(commit false) changed", async () => {
    const f = fake(draft(), { commitOk: false });
    expect(await publishNewsCore("s1", f.deps)).toEqual({ outcome: "changed" });
  });

  it("영어 판이 비어 있으면 기록이 같아도 번역한다(빈 판으로 나가지 않게)", async () => {
    const k = { title: "가수 A, 812점", subhead: "부제", body: lead("팬 812명이 골랐습니다") };
    const f = fake(draft({ translatedKo: k }));
    await publishNewsCore("s1", f.deps);
    expect(f.calls).toHaveLength(1);
  });

  it("AI 꺼짐(시험 서버) — 번역 없이 빈 언어 판을 한국어 그대로 채워 검사 · 발행 · translatedKo 는 적지 않는다", async () => {
    const f = fake(draft(), { aiOn: false });
    expect(await publishNewsCore("s1", f.deps)).toEqual({ outcome: "published" });
    expect(f.calls).toHaveLength(0);
    const p = f.commits[0].patch;
    expect(p.title).toEqual({ ko: "가수 A, 812점", en: "가수 A, 812점", es: "가수 A, 812점" });
    expect((p.body as Record<string, unknown[]>).es).toEqual(lead("팬 812명이 골랐습니다"));
    expect(p.translatedKo).toBeUndefined();
  });
  it("AI 꺼짐 — 이미 있는 영어 · 스페인어 판은 그대로 둔다", async () => {
    const f = fake(draft({ title: { ko: "가수 A, 812점", en: "Singer A, 812", es: "Cantante A, 812" }, body: { ko: lead("팬 812명"), en: lead("812 fans"), es: lead("812 fans") } }), { aiOn: false });
    await publishNewsCore("s1", f.deps);
    expect((f.commits[0].patch.title as Record<string, string>).en).toBe("Singer A, 812");
  });

  it("한국어 판 빨강은 그대로 막는다 · 없는 기사 · 발행된 기사", async () => {
    expect(await publishNewsCore("s1", fake(draft({ title: L("애정 전쟁") })).deps)).toEqual({ outcome: "blocked" });
    expect(await publishNewsCore("s1", fake(null).deps)).toEqual({ outcome: "not-found" });
    expect(await publishNewsCore("s1", fake(draft({ status: "published" })).deps)).toEqual({ outcome: "not-draft" });
  });
});

describe("prepareRepublishCore — [다시 발행] 앞 단계(고친 판에 번역 · 세 판 검사)", () => {
  const live = (over: Doc = {}): Doc => ({ ...draft(), status: "published", ...good({ title: "가수 A, 812점", subhead: "부제", body: lead("팬 812명이 골랐습니다") }), ...over });
  function rf(article: Doc | null, revision: Doc | null, opts: { translate?: PublishCoreDeps["translate"]; writeOk?: boolean } = {}) {
    const calls: unknown[] = [];
    const writes: Doc[] = [];
    const deps = {
      aiOn: true,
      translate: async (input: never) => {
        calls.push(input);
        return opts.translate ? opts.translate(input) : good(input);
      },
      missingPhotoIds: async () => new Set<string>(),
      getBoth: async () => ({ article, revision }),
      writeRevision: async (_s: string, _read: Doc, patch: Doc) => {
        writes.push(patch);
        return opts.writeOk ?? true;
      },
    };
    return { deps, calls, writes };
  }

  it("한국어를 고친 고친 판 — 번역 → 세 판 검사 칸 · 번역 기록을 고친 판에", async () => {
    const r = rf(live(), { title: L("가수 A, 812점 새", "old", "old"), subhead: L("부제"), body: { ko: lead("팬 812명이 골랐습니다"), en: lead("old 812"), es: lead("vieja 812") } });
    expect(await prepareRepublishCore("s1", r.deps)).toBe("ready");
    expect(r.calls).toHaveLength(1);
    expect((r.writes[0].title as Doc).en).toBe("Singer A, 812 points");
    expect((r.writes[0].translatedKo as Doc).title).toBe("가수 A, 812점 새");
    expect(r.writes[0].checkBlocked).toBe(false);
  });
  it("영어 판만 고친 고친 판(옛 기사 · 기록 없음) — 번역 0번 · 대표가 고친 영어 그대로 · 세 판 검사", async () => {
    const r = rf(live(), { title: L("가수 A, 812점", "Singer A — 812 pts", "Singer A, 812 puntos"), subhead: L("부제", "Sub", "Sub"), body: { ko: lead("팬 812명이 골랐습니다"), en: lead("812 fans picked"), es: lead("812 fans eligieron") } });
    expect(await prepareRepublishCore("s1", r.deps)).toBe("ready");
    expect(r.calls).toHaveLength(0);
    expect((r.writes[0].title as Doc).en).toBe("Singer A — 812 pts");
  });
  it("사진만 고친 판 · 고친 판 없음 → 할 일 없음(nothing — 다시 발행 판단에 맡김)", async () => {
    expect(await prepareRepublishCore("s1", rf(live(), { photo: null }).deps)).toBe("nothing");
    expect(await prepareRepublishCore("s1", rf(live(), null).deps)).toBe("nothing");
  });
  it("번역 실패 → 쓰지 않음 · 쓰는 사이 바뀜 → changed", async () => {
    const t = { title: L("새 제목", "x", "x"), subhead: L("부제"), body: { ko: lead("팬 812명이 골랐습니다"), en: [], es: [] } };
    const a = rf(live(), t, { translate: async () => null });
    expect(await prepareRepublishCore("s1", a.deps)).toBe("translate-failed");
    expect(a.writes).toHaveLength(0);
    expect(await prepareRepublishCore("s1", rf(live(), t, { writeOk: false }).deps)).toBe("changed");
  });

  /**
   * 2026-12-19 실측(20261210-d138a6) — translatedKo 가 없던 옛 외신에 본문 사진 한 장만 넣고 [다시 발행] → 전부 다시 번역되어
   * 대표가 넣은 스페인어 제목이 덮이고 RESCENE → Lisenne · Won-i → Wonyi 로 망가졌다.
   */
  const photo = { type: "photo", photo: { photoId: "p1", url: "u", credit: "c" } };
  const twoKo = [{ type: "lead", text: "리센느 원이의 채널이 1위입니다." }, { type: "closer", text: "끝입니다." }];
  const oldPress = (): Doc => ({
    status: "published",
    origin: "cron_press",
    title: L("안녕하세요원이입니다, 1위", "'안녕하세요원이입니다잘부탁드립니다' Named Top", "'안녕하세요원이입니다잘부탁드립니다', el canal más popular"),
    subhead: L("부제", "RESCENE member Won-i", "Won-i de RESCENE"),
    body: { ko: twoKo, en: [{ type: "lead", text: "RESCENE's Won-i is first." }, { type: "closer", text: "End." }], es: [{ type: "lead", text: "Won-i de RESCENE es primera." }, { type: "closer", text: "Fin." }] },
    press: { category: "creator", sources: [] },
  });
  it("옛 기사(기록 없음)에 사진만 넣은 고친 판 — 번역 0번 · 대표가 넣은 영어 · 스페인어 그대로", async () => {
    const a = oldPress();
    const b = a.body as { ko: unknown[]; en: unknown[]; es: unknown[] };
    const r = rf(a, { title: a.title, subhead: a.subhead, body: { ko: [b.ko[0], photo, b.ko[1]], en: [b.en[0], photo, b.en[1]], es: [b.es[0], photo, b.es[1]] } });
    expect(await prepareRepublishCore("s1", r.deps)).toBe("ready");
    expect(r.calls).toHaveLength(0);
    expect((r.writes[0].title as Doc).es).toBe("'안녕하세요원이입니다잘부탁드립니다', el canal más popular");
    expect((r.writes[0].body as Doc).en).toEqual([b.en[0], photo, b.en[1]]);
  });
  it("사진이 한국어 판에만 있으면 번역하지 않고 영어 · 스페인어 판의 같은 자리에 넣는다", async () => {
    const a = oldPress();
    const b = a.body as { ko: unknown[]; en: unknown[]; es: unknown[] };
    const r = rf(a, { title: a.title, subhead: a.subhead, body: { ko: [b.ko[0], photo, b.ko[1]], en: b.en, es: b.es } });
    expect(await prepareRepublishCore("s1", r.deps)).toBe("ready");
    expect(r.calls).toHaveLength(0);
    expect((r.writes[0].body as Doc).es).toEqual([b.es[0], photo, b.es[1]]);
  });
  it("한국어를 실제로 고쳐 다시 번역할 때 — 이름 표(외신 sourceNames + 엔트리) · 직전 영어 · 스페인어 판을 번역에 넘긴다", async () => {
    const a = { ...oldPress(), sourceNames: [{ ko: "리센느", en: "RESCENE" }, { ko: "원이", en: "Won-i" }] };
    const b = a.body as { ko: unknown[]; en: unknown[]; es: unknown[] };
    const r = rf(a, { title: a.title, subhead: a.subhead, body: { ko: [{ type: "lead", text: "리센느 원이의 채널이 1위에 올랐습니다." }, b.ko[1]], en: b.en, es: b.es } });
    expect(await prepareRepublishCore("s1", r.deps)).toBe("ready");
    expect(r.calls).toHaveLength(1);
    const input = r.calls[0] as { names: unknown; previous: { en: { title: string; body: unknown[] }; es: { title: string } } };
    expect(input.names).toEqual([{ ko: "리센느", en: "RESCENE" }, { ko: "원이", en: "Won-i" }]);
    expect(input.previous.en.title).toBe("'안녕하세요원이입니다잘부탁드립니다' Named Top");
    expect(input.previous.en.body).toEqual(b.en);
    expect(input.previous.es.title).toBe("'안녕하세요원이입니다잘부탁드립니다', el canal más popular");
  });
});

describe("publishNewsCore — 이름 표 합치기 · 빈 직전 판", () => {
  it("엔트리 이름 표와 외신 이름 표를 합친다(같은 한글 이름은 한 번) · 영어 · 스페인어가 빈 초안은 직전 판을 넘기지 않는다", async () => {
    const f = fake(draft({ sourceNames: [{ ko: "가수 A", en: "SINGER A" }, { ko: "리센느", en: "RESCENE" }] }));
    await publishNewsCore("s1", f.deps);
    const input = f.calls[0].input as { names: unknown; previous?: unknown };
    expect(input.names).toEqual([{ ko: "가수 A", en: "Singer A" }, { ko: "리센느", en: "RESCENE" }]);
    expect(input.previous).toBeUndefined();
  });
});

// ── TIOZ-CHECK-1(2026-12-22) — 발행 때 대회 공식 이름(en · es)을 이름표 맨 앞에 ─────────────────────
describe("publishNewsCore — 대회 공식 이름", () => {
  const LOVE = { ko: "러브 옵션", en: "Love Options", es: "Opciones de amor" };
  it("tournamentId 가 있으면 대회 문서에서 읽은 이름이 이름표 맨 앞(facts 없는 옛 기사도)", async () => {
    const f = fake(draft({ tournamentId: "t1" }));
    const asked: string[] = [];
    const deps = { ...f.deps, loadTournamentNames: async (tid: string) => (asked.push(tid), LOVE) };
    expect(await publishNewsCore("s1", deps)).toEqual({ outcome: "published" });
    expect(asked).toEqual(["t1"]);
    expect((f.calls[0].input as { names: unknown }).names).toEqual([LOVE, { ko: "가수 A", en: "Singer A" }]);
  });
  it("영어 이름이 빈 대회는 넣지 않는다 · 읽기가 실패해도 이름 없이 발행한다", async () => {
    const f1 = fake(draft({ tournamentId: "t1" }));
    await publishNewsCore("s1", { ...f1.deps, loadTournamentNames: async () => ({ ko: "러브 옵션", en: "", es: "" }) });
    expect((f1.calls[0].input as { names: unknown }).names).toEqual([{ ko: "가수 A", en: "Singer A" }]);
    const f2 = fake(draft({ tournamentId: "t1" }));
    expect(await publishNewsCore("s1", { ...f2.deps, loadTournamentNames: async () => { throw new Error("down"); } })).toEqual({ outcome: "published" });
    expect((f2.calls[0].input as { names: unknown }).names).toEqual([{ ko: "가수 A", en: "Singer A" }]);
  });
  it("대회 이름과 같은 한글 엔트리 이름은 대회 쪽 하나", async () => {
    const f = fake(draft({ tournamentId: "t1", draftSeed: { kind: "streak", data: "x", names: [{ ko: "러브 옵션", en: "LOVE OPTION" }] } }));
    await publishNewsCore("s1", { ...f.deps, loadTournamentNames: async () => LOVE });
    expect((f.calls[0].input as { names: unknown }).names).toEqual([LOVE]);
  });
  it("tournamentId 가 없으면 읽지 않는다", async () => {
    const f = fake(draft());
    let n = 0;
    await publishNewsCore("s1", { ...f.deps, loadTournamentNames: async () => (n++, LOVE) });
    expect(n).toBe(0);
  });
});

describe("대표 2026-12-21 — 사진 출처 글만 고친 고친 판은 다시 번역하지 않는다(#268 규칙 그대로)", () => {
  const ph = (credit: string) => ({ type: "photo", photo: { photoId: "kpop_카리나_a", url: "https://firebasestorage.googleapis.com/v0/b/b/o/news-default%2Fkpop%2Fx%2F_d%2Fa.jpg?alt=media", kind: "folder", licenseName: "", author: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, credit } });
  const pub = (): Doc => ({
    status: "published",
    title: L("제목입니다", "Title", "Título"),
    subhead: L("부제", "Sub", "Sub"),
    body: { ko: [{ type: "lead", text: "첫 문장입니다." }, ph("")], en: [{ type: "lead", text: "First." }, ph("")], es: [{ type: "lead", text: "Primera." }, ph("")] },
    translatedKo: { title: "제목입니다", subhead: "부제", body: [{ type: "lead", text: "첫 문장입니다." }, ph("")] },
  });
  function rf(article: Doc, revision: Doc) {
    const calls: unknown[] = [];
    const writes: Doc[] = [];
    const deps = {
      aiOn: true,
      translate: async (input: never) => {
        calls.push(input);
        return null;
      },
      missingPhotoIds: async () => new Set<string>(),
      getBoth: async () => ({ article, revision }),
      writeRevision: async (_s: string, _read: Doc, patch: Doc) => {
        writes.push(patch);
        return true;
      },
    };
    return { deps, calls, writes };
  }
  it("본문 사진 출처를 한국어 판에서만 고쳐도 번역 0번 · 영어 · 스페인어 판 같은 사진에 같은 출처 · 빨강 0", async () => {
    const a = pub();
    const b = a.body as Record<string, unknown[]>;
    const r = rf(a, { title: a.title, subhead: a.subhead, body: { ko: [b.ko[0], ph("팬페이지 A")], en: b.en, es: b.es } });
    expect(await prepareRepublishCore("s1", r.deps)).toBe("ready");
    expect(r.calls).toHaveLength(0);
    const body = r.writes[0].body as Record<string, { photo?: { credit: string } }[]>;
    for (const l of ["ko", "en", "es"]) expect(body[l][1].photo?.credit).toBe("팬페이지 A");
    expect((r.writes[0].title as Doc).en).toBe("Title");
    expect(r.writes[0].checkBlocked).toBe(false);
  });
  it("출처를 비운 본문 사진 · 고친 판 첫 사진이 빈칸 → 번역 0번 · 빨강으로 막힘", async () => {
    const a = pub();
    const r = rf(a, { title: a.title, subhead: a.subhead, body: a.body, photo: ph("").photo });
    expect(await prepareRepublishCore("s1", r.deps)).toBe("ready");
    expect(r.calls).toHaveLength(0);
    expect(r.writes[0].checkBlocked).toBe(true);
    expect((r.writes[0].checkWarnings as { field: string }[]).map((w) => w.field)).toEqual(["body.1", "body.1", "body.1", "photo"]);
  });
  it("첫 사진 출처만 고친 고친 판(글 고침 없음) → 번역 단계 자체가 없다(nothing)", async () => {
    expect(await prepareRepublishCore("s1", rf(pub(), { photo: ph("팬페이지 A").photo }).deps)).toBe("nothing");
  });
});
