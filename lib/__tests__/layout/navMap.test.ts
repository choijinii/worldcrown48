/**
 * NAV-1 Phase A — 메뉴 지도 (프롬프트 §3 · §0-B · 정본 GNB.jsx).
 *
 * 메뉴바·서랍·펼침 메뉴가 그리는 모든 항목은 lib/layout/navMap 한 곳에서 나온다.
 * 여기서 순서 · 관리자 The Lab 자리 · 스위치 · 흐린 항목 · 펼침 항목 · 3언어를 못 박는다.
 */
import { describe, expect, it } from "vitest";
import {
  LAB_PUBLIC,
  activeNavKey,
  activeSubKey,
  drawerAdminItems,
  drawerItems,
  dropdownItems,
  hasDropdown,
  isDimmed,
  menubarItems,
  NAV_ITEMS,
  newsroomSubs,
  closesDrawer,
  type NavSub,
} from "@/lib/layout/navMap";
import { MESSAGES } from "@/lib/i18n/messages";

const keys = (xs: { key: string }[]) => xs.map((x) => x.key);
const allSubs = (): NavSub[] => NAV_ITEMS.flatMap((n) => n.children ?? []);

describe("메뉴바 항목 (§0-B 1 · 10 · 정본 1 · 28)", () => {
  it("팬 = 5개, 이 순서", () => {
    expect(keys(menubarItems({ admin: false, labPublic: false }))).toEqual([
      "pitch",
      "arena",
      "records",
      "newsroom",
      "locker",
    ]);
  });

  it("관리자 + 스위치 꺼짐 = 6개, The Lab 은 The Arena 바로 다음", () => {
    expect(keys(menubarItems({ admin: true, labPublic: false }))).toEqual([
      "pitch",
      "arena",
      "lab",
      "records",
      "newsroom",
      "locker",
    ]);
  });

  it("스위치 켜짐 = 팬에게도 같은 자리에 The Lab", () => {
    expect(keys(menubarItems({ admin: false, labPublic: true }))).toEqual(
      keys(menubarItems({ admin: true, labPublic: false })),
    );
  });

  it("스위치 기본값은 꺼짐 — The Lab 유저 공개는 MVP 1.5(대표 결정)", () => {
    expect(LAB_PUBLIC).toBe(false);
  });

  it("CTA(참가하기)·Launch Pad·Policy Hub 는 메뉴바에 없다", () => {
    const k = keys(menubarItems({ admin: true, labPublic: true }));
    expect(k).not.toContain("launch");
    expect(k).not.toContain("policy");
    expect(k).not.toContain("cta");
  });

  it("▾ 는 Record Room 에만 — 고를 것이 둘 이상일 때만 펼친다(정본 v4 · 대표 눈검사 10/11)", () => {
    const withMenu = menubarItems({ admin: true, labPublic: false })
      .filter((n) => hasDropdown(n.key))
      .map((n) => n.key);
    expect(withMenu).toEqual(["records"]);
  });

  it("글자 자체의 주소 = 첫 화면 (§0-B 9 DoD)", () => {
    const href = Object.fromEntries(
      menubarItems({ admin: true, labPublic: false }).map((n) => [n.key, n.href]),
    );
    expect(href).toEqual({
      pitch: "/pitch", // LANDING-1 — 첫 화면(/)은 랜딩 페이지, 피치는 /pitch
      arena: "/arena",
      lab: "/admin/lab",
      records: "/records",
      newsroom: "/news",
      locker: "/account",
    });
  });
});

describe("펼침 메뉴 = 하위 메뉴만, 카테고리 없음 (§0-B 9 · 정본 v4 33–41)", () => {
  it("Record Room ▾ Charts · Hall of Fame 만 — The Arena · Newsroom 은 바로 가기", () => {
    expect(keys(dropdownItems("records"))).toEqual(["charts", "hallOfFame"]);
    expect(dropdownItems("arena")).toEqual([]);
    expect(dropdownItems("newsroom")).toEqual([]);
    expect(dropdownItems("pitch")).toEqual([]);
    expect(dropdownItems("locker")).toEqual([]);
  });

  it("펼침이 없어도 서랍의 하위 줄(사이트맵)은 그대로 남는다", () => {
    const byKey = Object.fromEntries(drawerItems({ labPublic: false }).map((n) => [n.key, keys(n.children ?? [])]));
    expect(byKey.arena).toEqual(["arenaHome", "kpop", "creator"]);
    expect(byKey.newsroom?.[0]).toBe("allArticles");
  });

  it("hasDropdown = 펼침 후보가 둘 이상", () => {
    expect(hasDropdown("records")).toBe(true);
    expect(hasDropdown("arena")).toBe(false);
    expect(hasDropdown("newsroom")).toBe(false);
    expect(hasDropdown("policy")).toBe(false);
  });
});

describe("서랍 (정본 4 · 5 · 8 · §3)", () => {
  it("팬 항목 순서 · Launch Pad 없음 · Policy Hub 는 서랍에만", () => {
    expect(keys(drawerItems({ labPublic: false }))).toEqual([
      "pitch",
      "arena",
      "records",
      "newsroom",
      "locker",
      "policy",
    ]);
  });

  it("하위 목록 — The Arena 3 · Record Room 2 · Newsroom 8(전체 + 분류 7개 · NEWS-4 결정 A) · Policy Hub 5", () => {
    const byKey = Object.fromEntries(drawerItems({ labPublic: false }).map((n) => [n.key, keys(n.children ?? [])]));
    expect(byKey.arena).toEqual(["arenaHome", "kpop", "creator"]);
    expect(byKey.records).toEqual(["charts", "hallOfFame"]);
    expect(byKey.newsroom).toEqual([
      "allArticles",
      "newsOpen",
      "newsChart",
      "newsWeekly",
      "newsIssue",
      "newsEditorial",
      "newsFeature",
      "newsWorld",
    ]);
    expect(byKey.policy).toEqual(["privacy", "terms", "community", "cookies", "crownScore"]);
    expect(byKey.pitch).toEqual([]);
    expect(byKey.locker).toEqual([]);
  });

  it("관리자 묶음 = The Lab · Admin Dashboard · News Desk — 관리자에게만", () => {
    expect(keys(drawerAdminItems({ admin: true, labPublic: false }))).toEqual([
      "lab",
      "adminDashboard",
      "newsDesk",
    ]);
    expect(drawerAdminItems({ admin: false, labPublic: false })).toEqual([]);
    expect(drawerAdminItems({ admin: false, labPublic: true })).toEqual([]);
  });

  it("스위치 켜짐 — The Lab 은 팬 항목(The Arena 다음)으로 옮기고 관리자 묶음에서 빠진다", () => {
    expect(keys(drawerItems({ labPublic: true })).slice(0, 3)).toEqual(["pitch", "arena", "lab"]);
    expect(keys(drawerAdminItems({ admin: true, labPublic: true }))).toEqual(["adminDashboard", "newsDesk"]);
  });

  it("관리자 주소", () => {
    expect(drawerAdminItems({ admin: true, labPublic: false }).map((a) => a.href)).toEqual([
      "/admin/lab",
      "/admin",
      "/admin/newsdesk",
    ]);
  });
});

describe("흐린 항목 (§0-B 2 · R3)", () => {
  it("정본 GNB.jsx 의 DIM 목록과 같다 — 판정은 키로", () => {
    const dimmed = allSubs().filter(isDimmed).map((s) => s.key);
    // ARENA-2 — K-POP · CREATOR 는 아레나 홈 카테고리 주소로 살아났다(NAV-1 인계 ④ · D-63).
    expect(dimmed).toEqual([
      "hallOfFame",
      // NEWS-4 — 서랍 분류 7줄은 흐린 글자(링크 없음). 링크 켜기는 따로 여는 서랍 고침 세션(대표 2026-12-09).
      "newsOpen",
      "newsChart",
      "newsWeekly",
      "newsIssue",
      "newsEditorial",
      "newsFeature",
      "newsWorld",
    ]);
  });

  it("흐린 항목에는 주소가 없고, 열린 항목에는 있다", () => {
    for (const s of allSubs()) {
      if (isDimmed(s)) expect(s.href).toBeNull();
      else expect(s.href).toMatch(/^\//);
    }
  });

  it("열린 하위 주소", () => {
    const href = Object.fromEntries(allSubs().filter((s) => !isDimmed(s)).map((s) => [s.key, s.href]));
    expect(href).toEqual({
      arenaHome: "/arena",
      kpop: "/arena?cat=kpop",
      creator: "/arena?cat=creator",
      charts: "/records",
      allArticles: "/news",
      privacy: "/policies/privacy",
      terms: "/policies/terms",
      community: "/policies/community",
      cookies: "/policies/cookies",
      crownScore: "/policies/crown-score",
    });
  });
});

describe("3개 언어 라벨", () => {
  it("모든 하위 항목 라벨 키가 카탈로그에 ko · en · es 로 있다", () => {
    for (const s of allSubs()) {
      const entry = MESSAGES[s.labelKey] as { ko?: string; en?: string; es?: string } | undefined;
      expect(entry, s.labelKey).toBeDefined();
      expect(entry?.ko, `${s.labelKey}.ko`).toBeTruthy();
      expect(entry?.en, `${s.labelKey}.en`).toBeTruthy();
      expect(entry?.es, `${s.labelKey}.es`).toBeTruthy();
    }
  });

  it("메뉴·브랜드 이름은 3언어 모두 영어 그대로 (§3)", () => {
    const brand = ["arenaHome", "kpop", "creator", "charts", "hallOfFame"];
    for (const s of allSubs().filter((x) => brand.includes(x.key))) {
      const e = MESSAGES[s.labelKey] as { ko: string; en: string; es: string };
      expect(e.ko).toBe(e.en);
      expect(e.es).toBe(e.en);
    }
    for (const n of NAV_ITEMS) expect(n.label).toMatch(/^[A-Za-z ]+$/);
  });
});

describe("현재 항목 판정", () => {
  it.each([
    ["/pitch", "pitch"],
    ["/", null], // LANDING-1 — 랜딩 페이지는 어느 메뉴에도 속하지 않는다
    ["/arena", "arena"],
    ["/arena/abc", "arena"],
    ["/arena/abc/champion", "arena"],
    ["/arena/abc/ranking", "records"],
    ["/records", "records"],
    ["/news", "newsroom"],
    ["/news/some-slug", "newsroom"],
    ["/account", "locker"],
    ["/admin/lab", "lab"],
    ["/admin/lab/new", "lab"],
    ["/admin", null],
    ["/policies/privacy", null],
    ["/launch", null],
    ["/arenas", null],
  ])("%s → %s", (path, key) => {
    expect(activeNavKey(path)).toBe(key);
  });

  it.each([
    ["/arena", "arenaHome"],
    ["/records", "charts"],
    ["/arena/abc/ranking", "charts"],
    ["/news", "allArticles"],
    ["/news/x", null],
    ["/news/section/issue", "newsIssue"],
    ["/news/section/world", "newsWorld"],
    ["/news/section/nope", null],
    ["/", null],
  ])("하위 %s → %s", (path, key) => {
    expect(activeSubKey(path)).toBe(key);
  });
});

describe("Newsroom 하위 = 전체 + 뉴스 분류 7개 (NEWS-4 결정 A)", () => {
  const subs = () => NAV_ITEMS.find((n) => n.key === "newsroom")?.children ?? [];
  it("글자는 지면 분류 이름(news.section.*) · 순서는 분류 순서", () => {
    expect(subs().slice(1).map((s) => s.labelKey)).toEqual([
      "news.section.open",
      "news.section.chart",
      "news.section.weekly",
      "news.section.issue",
      "news.section.editorial",
      "news.section.feature",
      "news.section.world",
    ]);
  });
  it("newsroomSubs — 기사 있는 분류만 링크 · 나머지는 주소 없는 흐린 줄 (DRAWER-FIX-1 · 대표 2026-12-12)", () => {
    expect(newsroomSubs(["weekly", "world"]).slice(1).map((s) => s.href)).toEqual([
      null,
      null,
      "/news/section/weekly",
      null,
      null,
      null,
      "/news/section/world",
    ]);
  });
  it("newsroomSubs — 7개 모두 기사가 있으면 7줄 모두 /news/section/{key}", () => {
    expect(newsroomSubs(["open", "chart", "weekly", "issue", "editorial", "feature", "world"]).slice(1).map((s) => s.href)).toEqual([
      "/news/section/open",
      "/news/section/chart",
      "/news/section/weekly",
      "/news/section/issue",
      "/news/section/editorial",
      "/news/section/feature",
      "/news/section/world",
    ]);
  });
  it("newsroomSubs([]) — 자료가 없으면 7줄 모두 흐림 · 전체 기사는 언제나 링크", () => {
    expect(newsroomSubs([]).slice(1).every((s) => s.href === null)).toBe(true);
    expect(newsroomSubs([])[0]).toMatchObject({ key: "allArticles", href: "/news" });
    expect(newsroomSubs(["open"])[0]).toMatchObject({ key: "allArticles", href: "/news" });
  });
  it("drawerItems — liveSections 를 주지 않으면 7줄 모두 흐림 · 주면 그 분류만 링크 · 다른 묶음은 그대로", () => {
    const subsOf = (items: ReturnType<typeof drawerItems>, key: string) => items.find((n) => n.key === key)?.children ?? [];
    const none = drawerItems({ labPublic: false });
    expect(subsOf(none, "newsroom").slice(1).every(isDimmed)).toBe(true);
    const some = drawerItems({ labPublic: false, liveSections: ["issue"] });
    expect(subsOf(some, "newsroom").filter((s) => !isDimmed(s)).map((s) => s.key)).toEqual(["allArticles", "newsIssue"]);
    expect(subsOf(some, "arena")).toEqual(subsOf(none, "arena"));
    expect(keys(drawerItems({ labPublic: true, liveSections: ["issue"] })).slice(0, 3)).toEqual(["pitch", "arena", "lab"]);
  });
  it("메뉴바는 분류 목록과 상관없다 — Newsroom 은 펼침 없이 바로 간다", () => {
    expect(hasDropdown("newsroom")).toBe(false);
    expect(NAV_ITEMS.find((n) => n.key === "newsroom")?.children?.slice(1).every(isDimmed)).toBe(true);
  });
});

describe("서랍 — 누르면 닫히는 줄 (DRAWER-FIX-1 · 대표 2026-12-12 · 원장 D-152 · D-47 일부 바뀜)", () => {
  it.each(["sub", "leaf", "admin", "signOut"] as const)("이동하는 줄 %s = 닫힘", (press) => {
    expect(closesDrawer(press)).toBe(true);
  });
  it.each(["parent", "dimmed", "langChip"] as const)("%s = 서랍 그대로", (press) => {
    expect(closesDrawer(press)).toBe(false);
  });
});

describe("The Arena 하위 CELEB — 카테고리가 공개(live)일 때만 (CELEB-1A · 대표 2026-12-27)", () => {
  const arena = (liveCategories?: readonly string[]) =>
    drawerItems({ labPublic: false, liveCategories }).find((n) => n.key === "arena")?.children ?? [];

  it("CELEB 공개 → CREATOR 바로 다음 · /arena?cat=celeb", () => {
    const subs = arena(["KPOP", "CREATOR", "CELEB"]);
    expect(keys(subs)).toEqual(["arenaHome", "kpop", "creator", "celeb"]);
    expect(subs[3]).toMatchObject({ labelKey: "nav.sub.celeb", href: "/arena?cat=celeb" });
  });
  it("공개 아님 · 자료 없음 → 줄이 없다(흐린 줄도 아님) · K-POP · CREATOR 는 그대로", () => {
    for (const live of [undefined, [], ["KPOP", "CREATOR"]]) {
      expect(keys(arena(live))).toEqual(["arenaHome", "kpop", "creator"]);
      expect(arena(live).some(isDimmed)).toBe(false);
    }
  });
  it("라벨은 3언어 모두 CELEB", () => {
    expect(MESSAGES["nav.sub.celeb" as keyof typeof MESSAGES]).toEqual({ ko: "CELEB", en: "CELEB", es: "CELEB" });
  });
  it("메뉴바의 The Arena 는 그대로 — 펼침 없음", () => expect(hasDropdown("arena")).toBe(false));
});
