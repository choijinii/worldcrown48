/**
 * braveKoSearch — 한국어 웹 검색 한 번(Brave · 결과 5개). 이름 찾기 콜러블(lookupOfficialNames)과 기사 한글 이름(newsKoNames)이 함께 쓴다.
 * Brave 약관: 검색 결과는 메모리에서만 쓰고 버린다 — 저장 · 로그 없음.
 */
import { braveDecision } from "./core/imageSearchCore";
import { parseBraveWeb, type WebSearchOutcome } from "./core/entryWebSearch";

const BRAVE_BASE = (process.env.FUNCTIONS_EMULATOR === "true" && process.env.BRAVE_API_BASE) || "https://api.search.brave.com";
const SNIPPETS_PER_ENTRY = 5;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function braveKoSearch(key: string): (query: string) => Promise<WebSearchOutcome> {
  return async (query) => {
    const u = new URL("/res/v1/web/search", BRAVE_BASE);
    u.searchParams.set("q", query);
    u.searchParams.set("count", String(SNIPPETS_PER_ENTRY));
    u.searchParams.set("search_lang", "ko");
    u.searchParams.set("country", "KR");
    u.searchParams.set("safesearch", "strict");
    for (let attempt = 0; attempt <= 2; attempt++) {
      let res: Response;
      try {
        res = await fetch(u, { headers: { Accept: "application/json", "X-Subscription-Token": key }, signal: AbortSignal.timeout(10_000) });
      } catch {
        return { kind: "error" };
      }
      const decision = braveDecision(res.status, {
        limit: res.headers.get("x-ratelimit-limit"),
        remaining: res.headers.get("x-ratelimit-remaining"),
      });
      if (decision === "ok") {
        try {
          return { kind: "ok", snippets: parseBraveWeb(await res.json(), SNIPPETS_PER_ENTRY) };
        } catch {
          return { kind: "error" };
        }
      }
      void res.body?.cancel().catch(() => undefined);
      if (decision === "limit") return { kind: "limit" };
      if (decision === "error") return { kind: "error" };
      await sleep(1100);
    }
    return { kind: "error" };
  };
}
