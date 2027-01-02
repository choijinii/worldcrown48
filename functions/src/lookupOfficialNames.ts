/**
 * lookupOfficialNames — callable (ENTRY-NAME-2 · 원장 D-170 · 대표 승인 2026-12-21).
 *
 * 편집기가 AI 채우기 직후(칸 전부)와 발행 때(빈칸만) 부른다. 칸마다 한글 · 영어 공식 이름을 근거에서 찾는다:
 * 이름 사전 → 위키데이터(그룹 단위만) → Brave 웹 검색(한국어 · 칸마다 1번) + Haiku 1번 → 맞대기. 본체 = core/officialNames/lookupCore.
 *
 *   request.data:  { entries: [{ name, affiliation?, imageSearchKeyword?, videoTitle?, nameSource: "ai"|"paste"|"manual", currentEn? }], entryUnit? }
 *   returns:       { results: LookupResult[], budgetReached: boolean }
 *
 * 틀은 checkEntryRules 와 같다: requireAdmin → 분당 5 → 하루 한도 → 비밀. 웹 검색비는 따로 월 한도(config/name_lookup ·
 * 기본 15달러)로 묶고, 닿으면 admin_alerts 에 그 달 한 번 알린다.
 * Brave 약관: 검색 결과는 메모리에서만 쓰고 버린다 — 저장 · 로그 없음(로그는 숫자만).
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";
import Anthropic from "@anthropic-ai/sdk";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { consumeAiDailyQuota } from "./aiQuota";
import { HAIKU_MODEL } from "./core/models";
import { braveDecision } from "./core/imageSearchCore";
import { parseBraveWeb, type WebSearchOutcome } from "./core/entryWebSearch";
import { lookupOfficialNamesCore, summarize, type LookupEntry, type LookupOutput } from "./core/officialNames/lookupCore";
import type { WikidataEntity } from "./core/officialNames/wikidata";
import {
  alertNameSearchBudget,
  loadNameDictionary,
  readNameLookupConfig,
  reserveNameSearches,
} from "./core/officialNames/nameLookupStore";

const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_API_KEY");
const BRAVE_SEARCH_API_KEY = defineSecret("BRAVE_SEARCH_API_KEY");

const EMULATOR = process.env.FUNCTIONS_EMULATOR === "true";
const BRAVE_BASE = (EMULATOR && process.env.BRAVE_API_BASE) || "https://api.search.brave.com";
/** 에뮬레이터 시험은 위키데이터를 부르지 않는다(바깥 네트워크) — 가짜 주소가 있을 때만. */
const WIKIDATA_BASE = EMULATOR ? process.env.WIKIDATA_API_BASE ?? "" : "https://www.wikidata.org";
const WIKIDATA_UA = "WorldCrown48NameLookup/1.0 (https://www.worldcrown48.com)";

const MAX_ENTRIES = 48;
const SNIPPETS_PER_ENTRY = 5;
const PICK_MAX_TOKENS = 4096;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function braveKoSearch(key: string): (query: string) => Promise<WebSearchOutcome> {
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

/** 위키데이터 — 이름으로 찾고(한국어) 항목 이름표(ko · en)를 읽는다. 한도가 낮아 부를 때마다 0.5초 쉰다. */
async function wikidataLookup(name: string): Promise<WikidataEntity[]> {
  if (!WIKIDATA_BASE) return [];
  const headers = { "User-Agent": WIKIDATA_UA, Accept: "application/json" };
  const s = new URL("/w/api.php", WIKIDATA_BASE);
  for (const [k, v] of Object.entries({ action: "wbsearchentities", format: "json", limit: "3", language: "ko", uselang: "ko", type: "item", search: name })) {
    s.searchParams.set(k, v);
  }
  await sleep(500);
  const found = (await (await fetch(s, { headers, signal: AbortSignal.timeout(8_000) })).json()) as { search?: { id?: string }[] };
  const ids = (found.search ?? []).map((x) => x.id).filter((x): x is string => typeof x === "string");
  if (ids.length === 0) return [];
  const g = new URL("/w/api.php", WIKIDATA_BASE);
  for (const [k, v] of Object.entries({ action: "wbgetentities", format: "json", props: "labels", languages: "ko|en", ids: ids.join("|") })) {
    g.searchParams.set(k, v);
  }
  await sleep(500);
  const got = (await (await fetch(g, { headers, signal: AbortSignal.timeout(8_000) })).json()) as { entities?: Record<string, WikidataEntity> };
  return ids.map((id) => got.entities?.[id]).filter((x): x is WikidataEntity => Boolean(x));
}

/** 1분에 받는 호출 수 — 편집기가 12칸씩 4번 보내므로 연달아 두 번 채워도(8번) 걸리지 않게 10(대표 2026-12-29). */
export const LOOKUP_RATE_LIMIT = 10;
const uidBuckets = new Map<string, { count: number; windowStart: number }>();
export function checkLookupRateLimit(uid: string, now: number): boolean {
  const b = uidBuckets.get(uid);
  if (!b || now - b.windowStart >= 60_000) {
    uidBuckets.set(uid, { count: 1, windowStart: now });
    return true;
  }
  b.count += 1;
  return b.count <= LOOKUP_RATE_LIMIT;
}

const SOURCES = new Set(["ai", "paste", "manual"]);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** 요청 → 칸 목록. 모양이 이상하면 invalid-argument. 이름 출처를 모르면 덮지 않는 쪽(manual)으로 본다. */
export function parseLookupEntries(raw: unknown): LookupEntry[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ENTRIES) {
    throw new HttpsError("invalid-argument", `entries 는 1~${MAX_ENTRIES}개여야 합니다.`);
  }
  return raw.map((r) => {
    const x = (r ?? {}) as Record<string, unknown>;
    return {
      name: str(x.name, 100),
      affiliation: str(x.affiliation, 100),
      imageSearchKeyword: str(x.imageSearchKeyword, 200),
      videoTitle: str(x.videoTitle, 300),
      nameSource: SOURCES.has(x.nameSource as string) ? (x.nameSource as LookupEntry["nameSource"]) : "manual",
      currentEn: str(x.currentEn, 100),
    };
  });
}

export const lookupOfficialNames = onCall(
  {
    secrets: [ANTHROPIC_API_KEY, BRAVE_SEARCH_API_KEY, "ADMIN_UID"],
    cors: ALLOWED_ORIGINS,
    // 한 번에 최대 48칸: 검색(동시 4) + 위키데이터(그룹만 · 하나씩) + Haiku 한 번. 편집기는 12칸씩 보낸다.
    timeoutSeconds: 180,
  },
  async (req): Promise<LookupOutput> => {
    requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
    const uid = req.auth!.uid;
    if (!checkLookupRateLimit(uid, Date.now())) {
      throw new HttpsError("resource-exhausted", "요청이 너무 많습니다. 잠시 후 다시 시도해주세요.");
    }
    const entries = parseLookupEntries(req.data?.entries);
    const unit = req.data?.entryUnit;
    const entryUnit = unit === "group" || unit === "other" ? unit : "individual";
    await consumeAiDailyQuota("lookupOfficialNames");

    const apiKey = ANTHROPIC_API_KEY.value();
    const braveKey = BRAVE_SEARCH_API_KEY.value();
    const anthropic = apiKey ? new Anthropic({ apiKey }) : null;
    const cfg = await readNameLookupConfig(adminDb);

    const out = await lookupOfficialNamesCore(
      { entries, entryUnit },
      {
        loadDictionary: () => loadNameDictionary(adminDb),
        wikidata: wikidataLookup,
        webSearch: braveKey ? braveKoSearch(braveKey) : undefined,
        createMessage: anthropic
          ? async (prompt) => {
              const resp = await anthropic.messages.create({
                model: HAIKU_MODEL,
                max_tokens: PICK_MAX_TOKENS,
                messages: [{ role: "user", content: prompt }],
              });
              logger.info("lookupOfficialNames usage", {
                model: HAIKU_MODEL,
                inputTokens: resp.usage?.input_tokens,
                outputTokens: resp.usage?.output_tokens,
              });
              const block = resp.content[0];
              return block && block.type === "text" ? block.text : "";
            }
          : undefined,
        reserveSearches: (want) => reserveNameSearches(adminDb, Date.now(), want, cfg),
        alertBudget: async () => {
          await alertNameSearchBudget(adminDb, Date.now(), cfg);
        },
        logError: (msg, e) => logger.error(msg, e),
      },
    );
    const s = summarize(out);
    logger.info(`lookupOfficialNames: ${entries.length} entries · found ${s.found} · check ${s.check} · budgetReached ${out.budgetReached}`);
    return out;
  },
);
