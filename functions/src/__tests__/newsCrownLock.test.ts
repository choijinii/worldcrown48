/** NEWS-15 나 — 크라운 카드 언급 잠금(대표 2027-01-01). */
import { describe, expect, it } from "vitest";
import { CROWN_CARD_BAN_LINE, CROWN_CARD_LAST_CHECK, countPublicTournaments, countSignedInFans, crownLockFrom, findCrownCard, nextCrownLock, withCrownBan } from "../core/newsCrownLock";
import { buildTioPrompt, TIO_KIND_SKILLS, type NewsKind } from "../core/tioKnowledge";
import { checkPatchFor, recheckPatch } from "../core/newsCheckState";

const NOW = Date.parse("2027-01-02T00:05:00+09:00");

describe("판정 — 1,000명을 넘고 100개를 넘을 때만", () => {
  for (const fans of [999, 1000, 1001]) {
    for (const tournaments of [99, 100, 101]) {
      const open = fans === 1001 && tournaments === 101;
      it(`팬 ${fans} · 대회 ${tournaments} → ${open ? "풀림" : "잠김"}`, () => {
        const s = nextCrownLock(crownLockFrom(undefined), { fans, tournaments }, NOW);
        expect(s).toEqual({ locked: !open, fans, tournaments, unlockedAt: open ? NOW : null, countedAt: NOW });
      });
    }
  }
  it("한 번 풀리면 수가 줄어도 다시 잠기지 않는다 · 풀린 날도 그대로", () => {
    const open = nextCrownLock(crownLockFrom(undefined), { fans: 1001, tournaments: 101 }, NOW);
    expect(nextCrownLock(crownLockFrom(open), { fans: 1, tournaments: 1 }, NOW + 1)).toMatchObject({ locked: false, unlockedAt: NOW });
  });
  it.each([undefined, {}, { locked: "no" }, { locked: false }, { locked: null, unlockedAt: 5 }])("문서가 없거나 깨지면 잠김: %j", (d) => {
    expect(crownLockFrom(d as never).locked).toBe(true);
  });
});

describe("세기", () => {
  it("최근 30일 로그인 · 익명 제외", () => {
    const at = (days: number) => new Date(NOW - days * 86_400_000).toUTCString();
    const u = (providers: number, last?: string) => ({ providerData: Array(providers).fill({}), metadata: { lastSignInTime: last } });
    expect(countSignedInFans([u(1, at(1)), u(1, at(29)), u(1, at(31)), u(0, at(1)), u(1), u(2, at(0))], NOW)).toBe(3);
  });
  it("공개 대회 — 숨김 · 임시 저장 · 시험 대회 제외 · 마감한 대회 포함", () => {
    expect(
      countPublicTournaments([
        { status: "active", title: "가" }, { status: "active", title: "마감", tournamentDeadline: 1 }, { status: "hidden", title: "나" }, { status: "draft", title: "다" },
        { status: "active", title: "라", e2e: true }, { status: "active", title: "E2E Tournament #1" }, { status: "active", title: "마", hostUid: "seed-operator" },
      ]),
    ).toBe(2);
  });
});

describe("검사 — 세 언어 · 변형", () => {
  it.each(["크라운 카드", "크라운카드를", "Crown Card가", "crown cards", "CROWNCARD", "Crown-Card", "Tarjeta Crown", "tarjetas crown", "Tarjeta de Crown"])("걸린다: %s", (t) => {
    expect(findCrownCard(`앞 ${t} 뒤`)).toHaveLength(1);
  });
  it.each(["크라운을 쓰다", "마감과 최종 크라운", "Crown Score 372", "WorldCrown48", "the crown", "카드 섹션"])("통과: %s", (t) => {
    expect(findCrownCard(t)).toEqual([]);
  });
  const doc = (title: string, en = "") => ({ slug: "20270102-aaaaaa", title: { ko: title, en, es: "" }, subhead: { ko: "", en: "", es: "" }, body: { ko: [{ type: "closer", text: "Crown Card가 퍼집니다." }], en: [], es: [] } });
  const crown = (p: { checkWarnings: { rule: string; lang: string; field: string; match: string }[] }) => p.checkWarnings.filter((w) => w.rule === "crown_card").map((w) => `${w.lang}:${w.field}:${w.match}`);
  it("잠긴 동안 빨강 · 발행을 막는다 · 모르면 잠김", () => {
    const p = checkPatchFor(doc("크라운 카드", "Crown Card"), new Set(), { crownLocked: true });
    expect(crown(p)).toEqual(["ko:title:크라운 카드", "ko:body.0:Crown Card", "en:title:Crown Card"]);
    expect(p.checkBlocked).toBe(true);
    expect(crown(checkPatchFor(doc("제목")))).toEqual(["ko:body.0:Crown Card"]);
  });
  it("풀리면 걸리지 않고, 같은 글이라도 남은 잠금 경고를 다시 검사해 없앤다", () => {
    expect(crown(checkPatchFor(doc("제목"), new Set(), { crownLocked: false }))).toEqual([]);
    const d = { ...doc("제목"), ...checkPatchFor(doc("제목")) };
    expect(recheckPatch(d)).toBeNull();
    expect(recheckPatch(d, new Set(), { crownLocked: false })?.checkBlocked).toBe(false);
  });
});

describe("지시문 줄", () => {
  const prompt = (kind: NewsKind, locked: boolean) => buildTioPrompt({ kind, task: "할 일", policyLines: withCrownBan([], locked), data: "데이터" });
  it("잠긴 동안 모든 종류에 금지 줄 · 풀리면 없음", () => {
    for (const kind of Object.keys(TIO_KIND_SKILLS) as NewsKind[]) {
      expect(prompt(kind, true), kind).toContain(CROWN_CARD_BAN_LINE);
      // 가운데 한 번만 적으면 AI 가 놓쳤다(2027-01-02 실자료 2번 중 1번) — 맨 끝 줄에서 다시 확인시킨다.
      expect(prompt(kind, true).split("\n").at(-1), kind).toBe(CROWN_CARD_LAST_CHECK);
      expect(prompt(kind, false), kind).not.toContain(CROWN_CARD_BAN_LINE);
      expect(prompt(kind, false), kind).not.toContain(CROWN_CARD_LAST_CHECK);
    }
  });
});
