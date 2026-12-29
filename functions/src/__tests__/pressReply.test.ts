/**
 * PRESS-1 PR 1 · 3-2 — TIO 응답 읽기: 검색 결과 주소 모으기 · 3언어 JSON 읽기 · 지어낸 주소 버리기.
 */
import { describe, expect, it } from "vitest";
import {
  PressReplyError,
  collectSearchResults,
  filterSources,
  parsePressReply,
  replyText,
  usageOf,
} from "../core/pressReply";

const lang = (t: string) => ({
  title: `${t} 제목`,
  subhead: `${t} 부제`,
  blocks: [
    { type: "lead", text: `${t} 훅` },
    { type: "paragraph", text: `${t} 사실` },
    { type: "closer", text: `${t} 끝 한 줄` },
  ],
});

const good = {
  ko: lang("ko"),
  en: lang("en"),
  es: lang("es"),
  sources: [{ outlet: "Billboard", title: "Hot 100", url: "https://www.billboard.com/a" }],
  photoKeyword: "chart",
};

describe("collectSearchResults", () => {
  it("web_search_tool_result 블록의 주소 → 제목 (오류 블록 · 다른 블록은 무시)", () => {
    const content = [
      { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "q" } },
      {
        type: "web_search_tool_result",
        tool_use_id: "s1",
        content: [
          { type: "web_search_result", url: "https://www.billboard.com/a", title: "Hot 100", page_age: "1 day" },
          { type: "web_search_result", url: "https://kpopnews.com/b/", title: "B" },
        ],
      },
      { type: "web_search_tool_result", tool_use_id: "s2", content: { type: "web_search_tool_result_error", error_code: "max_uses_exceeded" } },
      { type: "text", text: "x" },
    ];
    const m = collectSearchResults(content);
    expect([...m.keys()]).toEqual(["https://www.billboard.com/a", "https://kpopnews.com/b"]);
    expect(m.get("https://www.billboard.com/a")).toBe("Hot 100");
  });
});

describe("replyText", () => {
  it("인용 때문에 여러 text 블록으로 나뉜 글을 순서대로 잇는다", () => {
    expect(replyText([{ type: "text", text: '{"a":' }, { type: "server_tool_use" }, { type: "text", text: "1}" }])).toBe('{"a":1}');
  });
});

describe("usageOf", () => {
  it("usage 의 읽기 · 쓰기 토큰 · 검색 횟수를 읽는다", () => {
    expect(
      usageOf({ input_tokens: 10, output_tokens: 20, server_tool_use: { web_search_requests: 3 } }),
    ).toEqual({ inputTokens: 10, outputTokens: 20, searches: 3 });
  });
  it("usage 가 없으면 undefined(모름)", () => {
    expect(usageOf(undefined)).toBeUndefined();
  });
});

describe("parsePressReply", () => {
  it("NEWS-10 — 한국어 판 · 출처 · 키워드를 읽는다(영어 · 스페인어가 와도 버린다 · JSON 앞뒤 글은 무시)", () => {
    const r = parsePressReply(`여기 있습니다\n${JSON.stringify(good)}\n끝`);
    expect(r.title).toEqual({ ko: "ko 제목", en: "", es: "" });
    expect(r.body.ko[2]).toMatchObject({ type: "closer" });
    expect(r.body.es).toEqual([]);
    expect(r.sources).toEqual(good.sources);
    expect(r.photoKeyword).toBe("chart");
  });

  it("JSON 이 아니면 · 한국어 판이 비면 · 뼈대(훅 → 사실 → 끝 한 줄)가 아니면 PressReplyError · 영어 판이 없어도 된다", () => {
    expect(parsePressReply(JSON.stringify({ ...good, en: undefined, es: undefined })).title.ko).toBe("ko 제목");
    const bad = [
      "글만 있음",
      JSON.stringify({ ...good, ko: { ...good.ko, title: "" } }),
      JSON.stringify({ ...good, ko: undefined }),
      JSON.stringify({ ...good, ko: { ...good.ko, blocks: [{ type: "paragraph", text: "x" }] } }),
      JSON.stringify({ ...good, ko: { ...good.ko, blocks: [{ type: "lead", text: "x" }, { type: "stats", items: [{ n: "1", l: "x" }] }, { type: "closer", text: "y" }] } }),
    ];
    for (const b of bad) expect(() => parsePressReply(b)).toThrow(PressReplyError);
  });

  it("sources 가 배열이 아니면 빈 목록으로 읽는다(서버가 다시 거른다)", () => {
    expect(parsePressReply(JSON.stringify({ ...good, sources: "x" })).sources).toEqual([]);
  });
});

describe("filterSources", () => {
  const allowed = new Map([
    ["https://www.billboard.com/a", "Hot 100 (검색 제목)"],
    ["https://kpopnews.com/b", "B"],
  ]);

  it("검색 결과에 없는 주소는 버린다(지어낸 주소 금지)", () => {
    const out = filterSources(
      [
        { outlet: "Billboard", title: "Hot 100", url: "https://www.billboard.com/a" },
        { outlet: "Fake", title: "가짜", url: "https://made-up.com/x" },
      ],
      allowed,
      "2026-11-27",
    );
    expect(out).toEqual([{ outlet: "Billboard", title: "Hot 100", url: "https://www.billboard.com/a", readAt: "2026-11-27" }]);
  });

  it("끝 / · # 차이는 같은 주소로 보고, 같은 주소는 한 번만", () => {
    const out = filterSources(
      [
        { outlet: "K", title: "B", url: "https://kpopnews.com/b/" },
        { outlet: "K", title: "B", url: "https://kpopnews.com/b#top" },
      ],
      allowed,
      "2026-11-27",
    );
    expect(out).toHaveLength(1);
    expect(out[0].url).toBe("https://kpopnews.com/b");
  });

  it("제목이 비면 검색 결과 제목 · 매체가 비면 주소의 도메인", () => {
    const out = filterSources([{ outlet: "", title: "", url: "https://www.billboard.com/a" }], allowed, "2026-11-27");
    expect(out[0]).toEqual({ outlet: "billboard.com", title: "Hot 100 (검색 제목)", url: "https://www.billboard.com/a", readAt: "2026-11-27" });
  });

  it("http(s) 가 아닌 값 · 모양이 틀린 줄은 버린다", () => {
    expect(filterSources([null, { url: 5 }, { url: "javascript:x" }] as unknown[], allowed, "2026-11-27")).toEqual([]);
  });
});

/** 2026-12-19 이름 고침 — TIO 가 읽은 출처의 공식 영문 이름(리센느 → RESCENE · 원이 → Won-i)을 함께 받는다. */
describe("parsePressReply — 이름 표(names)", () => {
  it("한글 · 영문이 다 있는 줄만 · 같은 한글 이름은 한 번 · 앞뒤 빈칸 정리", () => {
    const r = parsePressReply(
      JSON.stringify({
        ...good,
        names: [
          { ko: " 리센느 ", official: " RESCENE " },
          { ko: "원이", en: "Won-i" },
          { ko: "원이", en: "Wonyi" },
          { ko: "", en: "X" },
          { ko: "빈영문", en: "" },
          "깨진 줄",
        ],
      }),
    );
    expect(r.names).toEqual([
      { ko: "리센느", en: "RESCENE" },
      { ko: "원이", en: "Won-i" },
    ]);
  });
  it("names 가 없거나 배열이 아니면 빈 목록", () => {
    expect(parsePressReply(JSON.stringify(good)).names).toEqual([]);
    expect(parsePressReply(JSON.stringify({ ...good, names: "RESCENE" })).names).toEqual([]);
  });
  it("40줄 · 한 칸 80자에서 자른다", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ ko: `이름${i}`, en: `Name${i}` }));
    const r = parsePressReply(JSON.stringify({ ...good, names: [...many, { ko: "긴", en: "x".repeat(200) }] }));
    expect(r.names).toHaveLength(40);
    const r2 = parsePressReply(JSON.stringify({ ...good, names: [{ ko: "긴", en: "x".repeat(200) }] }));
    expect(r2.names[0].en).toHaveLength(80);
  });
});

// ── NEWS-12(원장 D-172) — 외신 기사도 그림 0~2개(7모양) · 같은 서버 그물 ─────────────
describe("parsePressReply — 그림 조각(NEWS-12)", () => {
  // NEWS-13 — 그림 숫자(선 끝 1 · 막대 5644 · 3200)는 글에 있어야 거름을 지난다.
  const lead = { type: "lead", text: "훅 — 1위 · 5,644장 · 3,200장" };
  const para = (t: string) => ({ type: "paragraph", text: t });
  const closer = { type: "closer", text: "끝" };
  const line = { type: "infographic", chart: "line", title: "주간 순위", points: ["1주", "2주"], series: [{ label: "BTS", values: [4, 1] }] };
  const bar = { type: "infographic", chart: "bar", title: "판매", items: [{ label: "A", value: 5644 }, { label: "B", value: 3200 }] };
  const withBlocks = (blocks: unknown[]) => JSON.stringify({ ...good, ko: { ...good.ko, blocks } });
  const kinds = (blocks: unknown[]) => parsePressReply(withBlocks(blocks)).body.ko.map((b) => (b.type === "infographic" ? b.chart : b.type));

  it("문단 사이 · 끝 한 줄 앞의 그림을 받는다", () => {
    expect(kinds([lead, para("가"), line, para("나"), bar, closer])).toEqual(["lead", "paragraph", "line", "paragraph", "bar", "closer"]);
  });
  it("모양이 틀린 그림 · 모자란 그림 · 3개째는 빼고 기사는 남긴다", () => {
    const bad = { type: "infographic", chart: "timeline", title: "x", items: [] };
    const one = { type: "infographic", chart: "bar", title: "x", items: [{ label: "A", value: 1 }] };
    expect(kinds([lead, para("가"), bad, one, line, bar, { ...bar, title: "셋째" }, closer])).toEqual(["lead", "paragraph", "line", "bar", "closer"]);
  });
  it("문단이 하나도 없으면(그림만) · 그림이 훅 앞이나 끝 한 줄 뒤면 거절", () => {
    expect(() => parsePressReply(withBlocks([lead, line, closer]))).toThrow(PressReplyError);
    expect(() => parsePressReply(withBlocks([line, lead, para("가"), closer]))).toThrow(PressReplyError);
    expect(() => parsePressReply(withBlocks([lead, para("가"), closer, line]))).toThrow(PressReplyError);
  });
});
