/**
 * SEO-1 — sitemap.xml 에 공개 페이지만 들어가는지 못 박는다.
 *
 * 핵심 두 가지(인계 완료 기준): ① 비공개 대회(draft·ended·시드)가 들어가지 않는다
 * ② /admin 이 들어가지 않는다. robots.txt 의 Sitemap 줄도 함께 확인한다.
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  POLICY_LANGS,
  SITE_URL,
  buildSitemapEntries,
  isPrivatePath,
  isPublicTournament,
  type SitemapArticle,
  type SitemapTournament,
} from "@/lib/seo/sitemapEntries";
import robots from "@/app/robots";

const TOURNAMENTS: SitemapTournament[] = [
  { id: "public-active", status: "active", hostUid: "operator-uid", updatedAtMs: 1_790_000_000_000 },
  { id: "draft-one", status: "draft", hostUid: "operator-uid" },
  { id: "ended-one", status: "ended", hostUid: "operator-uid" },
  { id: "e2e-seed", status: "active", hostUid: "seed-operator" },
  { id: "chart-preview-eyecheck", status: "active", hostUid: "seed-chart-preview" },
];

const ARTICLES: SitemapArticle[] = [
  {
    slug: "first-story",
    status: "published",
    publishedAtMs: 1_790_000_000_000,
    title: { ko: "첫 기사", en: "First story", es: "" },
  },
  { slug: "draft-story", status: "draft" },
  { slug: "pulled-story", status: "archived" },
];

function urls(): string[] {
  return buildSitemapEntries({ tournaments: TOURNAMENTS, articles: ARTICLES, deployEnv: "production" }).map((e) => e.url);
}

describe("SEO-1 sitemap — 공개 페이지만", () => {
  it("공개(active) 대회의 아레나·차트 주소를 싣는다", () => {
    const u = urls();
    expect(u).toContain(`${SITE_URL}/arena/public-active`);
    expect(u).toContain(`${SITE_URL}/arena/public-active/ranking`);
  });

  it("비공개 대회(draft·ended)는 싣지 않는다", () => {
    const joined = urls().join("\n");
    expect(joined).not.toContain("draft-one");
    expect(joined).not.toContain("ended-one");
  });

  it("시험·시드 대회(hostUid seed-*)는 active 여도 싣지 않는다", () => {
    const joined = urls().join("\n");
    expect(joined).not.toContain("e2e-seed");
    expect(joined).not.toContain("chart-preview-eyecheck");
    expect(isPublicTournament({ id: "x", status: "active", hostUid: "seed-operator" }, "preview")).toBe(false);
  });

  // OPS-FIX-1 · 원장 D-66 — 시험 표시(e2e: true) 대회는 실서비스에서만 뺀다.
  // 미리보기·로컬에서는 시험이 자기 대회를 봐야 하므로 그대로 둔다.
  it("e2e: true 대회는 production 에서만 빠지고 preview·development 에서는 남는다", () => {
    const marked = { id: "t-e2e", status: "active", hostUid: "uid-1", e2e: true };
    expect(isPublicTournament(marked, "production")).toBe(false);
    expect(isPublicTournament(marked, "preview")).toBe(true);
    expect(isPublicTournament(marked, "development")).toBe(true);
  });

  it("표시가 없거나 true 가 아닌 대회는 production 에서도 남는다", () => {
    expect(isPublicTournament({ id: "real", status: "active", hostUid: "uid-1" }, "production")).toBe(true);
    expect(isPublicTournament({ id: "real", status: "active", hostUid: "uid-1", e2e: false }, "production")).toBe(true);
    expect(isPublicTournament({ id: "real", status: "active", hostUid: "uid-1", e2e: "true" }, "production")).toBe(true);
  });

  it("production 사이트맵에 e2e 대회 주소가 없다 · preview 에는 있다", () => {
    const tournaments = [
      { id: "real-one", status: "active", hostUid: "uid-1" },
      { id: "marked-one", status: "active", hostUid: "uid-1", e2e: true },
    ];
    const prod = buildSitemapEntries({ tournaments, articles: [], deployEnv: "production" }).map((e) => e.url).join("\n");
    const prev = buildSitemapEntries({ tournaments, articles: [], deployEnv: "preview" }).map((e) => e.url).join("\n");
    expect(prod).toContain("real-one");
    expect(prod).not.toContain("marked-one");
    expect(prev).toContain("marked-one");
  });

  it("/admin 과 /account 는 어떤 경우에도 싣지 않는다", () => {
    for (const url of urls()) {
      const path = url.slice(SITE_URL.length) || "/";
      expect(path.startsWith("/admin")).toBe(false);
      expect(path.startsWith("/account")).toBe(false);
    }
    expect(isPrivatePath("/admin")).toBe(true);
    expect(isPrivatePath("/admin/lab")).toBe(true);
    expect(isPrivatePath("/account")).toBe(true);
    expect(isPrivatePath("/arena/x")).toBe(false);
  });

  it("개인 크라운 카드 자리(/champion)와 보관 경로(/launch)는 싣지 않는다", () => {
    const joined = urls().join("\n");
    expect(joined).not.toContain("/champion");
    expect(joined).not.toContain("/launch");
  });

  it("발행된 기사만 싣는다 (초안·내린 기사 제외)", () => {
    const u = urls();
    expect(u).toContain(`${SITE_URL}/news/first-story`);
    expect(u.join("\n")).not.toContain("draft-story");
    expect(u.join("\n")).not.toContain("pulled-story");
  });

  it("고정 공개 페이지(홈·뉴스·정책 5종 — Crown Score 산정 기준 포함)는 데이터가 없어도 싣는다", () => {
    const u = buildSitemapEntries({ tournaments: [], articles: [], deployEnv: "production" }).map((e) => e.url);
    for (const path of ["/", "/news", "/policies/cookies", "/policies/community", "/policies/terms", "/policies/privacy", "/policies/crown-score"]) {
      expect(u).toContain(`${SITE_URL}${path}`);
    }
  });

  it("모든 주소는 https://www.worldcrown48.com 으로 시작하고 중복이 없다", () => {
    const u = urls();
    expect(u.every((x) => x.startsWith(`${SITE_URL}/`))).toBe(true);
    expect(u.every((x) => !x.includes("&"))).toBe(true);
    expect(new Set(u).size).toBe(u.length);
  });
});

describe("NAV-1 · ARENA-2 — /records 와 /arena 아레나 홈을 싣는다", () => {
  it("/records(Charts 대회 목록)는 데이터가 없어도 ko·en·es 언어판과 함께 싣는다", () => {
    const u = buildSitemapEntries({ tournaments: [], articles: [], deployEnv: "production" }).map((e) => e.url);
    for (const q of ["", "?lang=ko", "?lang=en", "?lang=es"]) expect(u).toContain(`${SITE_URL}/records${q}`);
  });

  it("ARENA-2 — /arena 아레나 홈은 데이터가 없어도 ko·en·es 언어판과 함께 싣는다 (D-42) · /arena/{id} 는 그대로", () => {
    const u = buildSitemapEntries({ tournaments: [], articles: [], deployEnv: "production" }).map((e) => e.url);
    for (const q of ["", "?lang=ko", "?lang=en", "?lang=es"]) expect(u).toContain(`${SITE_URL}/arena${q}`);
    expect(urls()).toContain(`${SITE_URL}/arena/public-active`);
  });

  it("ARENA-2 — 전광판·카테고리 주소(?t= · ?cat=)는 싣지 않는다(같은 화면의 다른 상태)", () => {
    expect(urls().some((x) => /[?&](t|cat)=/.test(x))).toBe(false);
  });
});

describe("SEO-2 언어별 주소 안내 (hreflang)", () => {
  const entries = buildSitemapEntries({ tournaments: TOURNAMENTS, articles: ARTICLES, deployEnv: "production" });
  const byUrl = (url: string) => entries.find((e) => e.url === url);

  it("홈은 기본 주소 + ko·en·es 언어판 주소를 모두 따로 싣는다", () => {
    for (const q of ["", "?lang=ko", "?lang=en", "?lang=es"]) {
      expect(byUrl(`${SITE_URL}/${q}`)).toBeDefined();
    }
  });

  it("언어판 묶음은 ko·en·es + x-default(기본 주소)이고, 모든 언어판이 같은 묶음을 단다(양방향)", () => {
    const expected = {
      ko: `${SITE_URL}/arena/public-active?lang=ko`,
      en: `${SITE_URL}/arena/public-active?lang=en`,
      es: `${SITE_URL}/arena/public-active?lang=es`,
      "x-default": `${SITE_URL}/arena/public-active`,
    };
    for (const url of Object.values(expected)) {
      expect(byUrl(url)?.alternates?.languages).toEqual(expected);
    }
  });

  // D-42 갱신(POLICY-ES-1 · 2026-10-05): 정책 본문이 ko·en·es 세 벌이 되어 es 도 언어판 묶음에 넣는다.
  it("정책은 본문이 있는 ko·en·es 를 싣는다", () => {
    const u = entries.map((e) => e.url);
    for (const l of ["ko", "en", "es"]) expect(u).toContain(`${SITE_URL}/policies/terms?lang=${l}`);
    expect(byUrl(`${SITE_URL}/policies/terms`)?.alternates?.languages).toEqual({
      ko: `${SITE_URL}/policies/terms?lang=ko`,
      en: `${SITE_URL}/policies/terms?lang=en`,
      es: `${SITE_URL}/policies/terms?lang=es`,
      "x-default": `${SITE_URL}/policies/terms`,
    });
  });

  it("POLICY_LANGS 는 content/ 에 실제로 있는 언어 폴더와 같다 (본문 없는 언어를 싣지 않게)", () => {
    const dirs = readdirSync(path.resolve(__dirname, "../../../content"), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    expect([...POLICY_LANGS].sort()).toEqual(dirs);
  });

  it("기사는 제목이 채워진 언어만 싣는다 (빈 es 제외)", () => {
    const u = entries.map((e) => e.url);
    expect(u).toContain(`${SITE_URL}/news/first-story?lang=ko`);
    expect(u).toContain(`${SITE_URL}/news/first-story?lang=en`);
    expect(u).not.toContain(`${SITE_URL}/news/first-story?lang=es`);
  });

  it("제목이 한 언어뿐인 기사는 기본 주소만 싣고 언어판 묶음을 달지 않는다", () => {
    const one = buildSitemapEntries({
      deployEnv: "production",
      tournaments: [],
      articles: [{ slug: "ko-only", status: "published", title: { ko: "한국어만", en: "", es: "" } }],
    }).filter((e) => e.url.includes("/news/ko-only"));
    expect(one).toHaveLength(1);
    expect(one[0].url).toBe(`${SITE_URL}/news/ko-only`);
    expect(one[0].alternates).toBeUndefined();
  });

  it("비공개 대회는 언어판 주소로도 새어 나가지 않는다", () => {
    const joined = entries.map((e) => e.url).join("\n");
    expect(joined).not.toContain("draft-one");
    expect(joined).not.toContain("e2e-seed");
    for (const e of entries) {
      for (const alt of Object.values(e.alternates?.languages ?? {})) {
        expect(String(alt)).not.toContain("/admin");
        expect(String(alt)).not.toContain("draft-one");
      }
    }
  });
});

describe("LANDING-1 — 피치는 /pitch · /apply 는 싣지 않는다", () => {
  const urls = buildSitemapEntries({ deployEnv: "production", tournaments: [], articles: [] }).map((e) => e.url);

  it("/pitch 는 데이터가 없어도 ko·en·es 언어판과 함께 싣는다", () => {
    expect(urls).toContain(`${SITE_URL}/pitch`);
    for (const l of ["ko", "en", "es"]) expect(urls).toContain(`${SITE_URL}/pitch?lang=${l}`);
  });

  it("/apply(신청 박스로 넘기는 길)는 비공개 길이고 사이트맵에 없다", () => {
    expect(isPrivatePath("/apply")).toBe(true);
    expect(isPrivatePath("/applyx")).toBe(false);
    expect(urls.some((u) => u.includes("/apply"))).toBe(false);
  });
});

describe("SEO-1 robots.txt", () => {
  it("Sitemap 줄이 사이트맵 주소를 가리키고, /admin/ 차단은 그대로다", () => {
    const r = robots();
    expect(r.sitemap).toBe("https://www.worldcrown48.com/sitemap.xml");
    expect(r.rules).toMatchObject({ userAgent: "*", allow: "/", disallow: "/admin/" });
  });
});

describe("뉴스 분류 목록 주소 (NEWS-4 PR 1 · 결정 A)", () => {
  const arts = [
    { slug: "w1", status: "published", template: "weekly", origin: "cron_weekly", title: { ko: "가", en: "a", es: "a" } },
    { slug: "p1", status: "published", template: "column", origin: "cron_press", title: { ko: "나", en: "b", es: "b" } },
    { slug: "d1", status: "draft", template: "open", origin: "event_open", title: { ko: "다", en: "c", es: "c" } },
    { slug: "c1", status: "published", template: "column", origin: "manual_ai", title: { ko: "라", en: "d", es: "d" } },
  ];
  const paths = (sectionPages: boolean) =>
    buildSitemapEntries({ deployEnv: "production", tournaments: [], articles: arts, sectionPages })
      .map((e) => e.url)
      .filter((u) => u.includes("/news/section/"));

  it("발행 기사가 있는 분류만 싣는다 — 초안뿐인 분류 · 기사 없는 분류 · 분류 없는 기사는 빠진다", () => {
    const base = paths(true).filter((u) => !u.includes("?lang="));
    expect(base).toEqual(["https://www.worldcrown48.com/news/section/weekly", "https://www.worldcrown48.com/news/section/world"]);
  });
  it("언어별 주소 규칙(D-42) 그대로 — 기본 주소 + ko · en · es", () => {
    expect(paths(true).filter((u) => u.includes("/news/section/weekly"))).toHaveLength(4);
  });
  it("분류 목록 페이지가 아직 없으면(sectionPages false) 싣지 않는다", () => {
    expect(paths(false)).toEqual([]);
  });
  it("NEWS-4 PR 3 — 분류 목록 페이지가 생겼으므로 기본값으로 싣는다", () => {
    const urls = buildSitemapEntries({ deployEnv: "production", tournaments: [], articles: arts }).map((e) => e.url);
    expect(urls).toContain("https://www.worldcrown48.com/news/section/weekly");
  });
});
