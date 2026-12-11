/**
 * DRAWER-FIX-1 통합 — 서버 경로 GET /api/news/sections (서랍 분류 줄 링크의 자료).
 *
 * Firestore 읽기(`readPublishedArticles`)만 바꿔 끼우고 경로 · 계산 · 머리글은 진짜를 돈다.
 * 에뮬레이터에서 기사를 발행한 뒤 다음 응답에 그 분류가 들어오는지는 e2e/emulator/drawer-fix-1.spec.ts 가 본다.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SitemapArticle } from "@/lib/seo/sitemapEntries";

const read = vi.hoisted(() => vi.fn<() => Promise<SitemapArticle[]>>());
vi.mock("@/lib/seo/sitemapData", () => ({ readPublishedArticles: read }));

import { GET } from "@/app/api/news/sections/route";

// 중괄호 필수 — 화살표가 mock 을 돌려주면 vitest 가 정리 함수로 알고 시험 뒤에 한 번 더 부른다.
beforeEach(() => {
  read.mockReset();
});

function maxAgeOf(header: string | null, name: string): number {
  const m = new RegExp(`(?:^|[ ,])${name}=(\\d+)`).exec(header ?? "");
  return m ? Number(m[1]) : Number.NaN;
}

describe("GET /api/news/sections", () => {
  it("발행 기사만 센다 — 초안 · 내린 기사 · 외신 아닌 column 은 분류를 켜지 않는다", async () => {
    read.mockResolvedValue([
      { slug: "w", status: "published", template: "weekly", origin: "cron_weekly" },
      { slug: "p", status: "published", template: "column", origin: "cron_press" },
      { slug: "c", status: "published", template: "column", origin: "manual_ai" },
      { slug: "d", status: "draft", template: "open", origin: "event_open" },
      { slug: "u", status: "unpublished", template: "editorial", origin: "manual_ai" },
    ]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sections: ["weekly", "world"] });
  });

  it("캐시 — CDN 1분 이하 · 브라우저 0 · 지난 답을 더 끌지 않음", async () => {
    read.mockResolvedValue([]);
    const cc = (await GET()).headers.get("Cache-Control");
    expect(maxAgeOf(cc, "s-maxage")).toBeGreaterThan(0);
    expect(maxAgeOf(cc, "s-maxage")).toBeLessThanOrEqual(60);
    expect(maxAgeOf(cc, "max-age")).toBe(0);
    expect(cc).not.toContain("stale");
  });

  it("기사를 발행하면 다음 응답에 그 분류가 들어온다(경로가 답을 붙잡아 두지 않는다)", async () => {
    read.mockResolvedValueOnce([]);
    expect(await (await GET()).json()).toEqual({ sections: [] });
    read.mockResolvedValueOnce([{ slug: "e", status: "published", template: "editorial", origin: "manual_ai" }]);
    expect(await (await GET()).json()).toEqual({ sections: ["editorial"] });
  });

  it("읽기 실패 → 503 · 빈 목록 · 캐시하지 않는다(실패가 굳지 않게)", async () => {
    read.mockRejectedValue(new Error("firestore down"));
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ sections: [] });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
