/**
 * NEWS-4 PR 4b(원장 D-137 · 캔버스 ④) — 뉴스데스크 문서 편집기의 순수 판단.
 */
import { describe, expect, it } from "vitest";
import {
  archiveCount,
  blockLabels,
  figureSlots,
  proofAt,
  proofElsewhere,
  publishLabel,
  queueCounts,
  reapplyState,
  splitQueue,
  templateNameKey,
} from "../news/deskDoc";
import { splitAcrossLangs, splitBlockAt } from "../news/blockEdit";
import { toArticleRecord, type ArticleProofItem, type ArticleRecord } from "../news/articleRecord";
import type { ArticleBlock, LocalizedBlocks } from "../news/articleDoc";

const rec = (over: Partial<ArticleRecord> & Record<string, unknown> = {}): ArticleRecord =>
  ({ ...toArticleRecord("s", { status: "draft", template: "open", origin: "event_open" }), ...over }) as ArticleRecord;
const proof = (lang: "ko" | "en" | "es", field: string, state: ArticleProofItem["state"] = "open"): ArticleProofItem => ({
  id: `${lang}|${field}`,
  lang,
  field,
  original: "a",
  suggestion: "b",
  reason: "",
  state,
});
const FIG: ArticleBlock = { type: "infographic", chart: "bar", title: "t", items: [{ label: "a", value: 1 }] };
const P = (text: string): ArticleBlock => ({ type: "paragraph", text });

describe("대기함 — 빨강 · 노랑 수 · 보관함", () => {
  it("빨강 = 풀지 않은 경고 수 · 노랑 = 남은 노랑 수", () => {
    const w = { rule: "wrong_number", lang: "ko", field: "body.1", match: "640" } as never;
    const a = rec({ checkWarnings: [w, { ...(w as object), match: "7" } as never], clearedWarnings: [w], proofItems: [proof("ko", "title"), proof("en", "body.0", "kept")] });
    expect(queueCounts(a)).toEqual({ red: 1, yellow: 1 });
  });
  it("보통 목록에는 버린 것(archived)이 없다 · 보관함을 열면 버린 것만", () => {
    const list = [rec({ slug: "d" }), rec({ slug: "p", status: "published" }), rec({ slug: "a", status: "archived" })];
    expect(splitQueue(list, false).map((x) => x.slug)).toEqual(["d", "p"]);
    expect(splitQueue(list, true).map((x) => x.slug)).toEqual(["a"]);
    expect(archiveCount(list)).toBe(1);
  });
});

describe("문단 꼬리표 — 리드 · 훅 / 데이터 / 킥 / 클로저", () => {
  it("리드 · 첫 문단 = 데이터 · 마지막 문단 = 킥 · 클로저 · 가운데 문단과 그림은 꼬리표 없음", () => {
    const blocks: ArticleBlock[] = [{ type: "lead", text: "l" }, P("1"), FIG, P("2"), P("3"), { type: "closer", text: "c" }];
    expect(blockLabels(blocks)).toEqual(["lead", "data", null, null, "kick", "closer"]);
  });
  it("문단이 하나뿐이면 데이터만(킥 없음)", () => {
    expect(blockLabels([{ type: "lead", text: "l" }, P("1"), { type: "closer", text: "c" }])).toEqual(["lead", "data", "closer"]);
  });
});

describe("그림 자리 — 둘째 그림 · 셋째 그림", () => {
  it("첫 그림 조각 = 둘째 그림 · 두 번째 = 셋째 그림 · 하나뿐이면 셋째 그림 안내를 보인다", () => {
    expect(figureSlots([P("1"), FIG, P("2")])).toEqual({ slots: [null, "second", null], thirdNotice: true });
    expect(figureSlots([FIG, P("1"), FIG])).toEqual({ slots: ["second", null, "third"], thirdNotice: false });
  });
  it("그림 조각이 없으면 안내도 없다(외신 · 옛 초안)", () => {
    expect(figureSlots([P("1")])).toEqual({ slots: [null], thirdNotice: false });
  });
});

describe("노랑 — 걸린 자리 바로 아래", () => {
  const items = [proof("ko", "body.1"), proof("ko", "title"), proof("en", "body.1"), proof("ko", "body.1", "fixed")];
  it("보는 언어 · 그 자리의 남은 노랑만", () => {
    expect(proofAt(items, "ko", "body.1").map((i) => i.id)).toEqual(["ko|body.1"]);
    expect(proofAt(items, "ko", "title")).toHaveLength(1);
    expect(proofAt(items, "es", "body.1")).toEqual([]);
  });
  it("다른 언어 판에 남은 노랑은 따로 모은다(보는 판에 없어도 놓치지 않게)", () => {
    expect(proofElsewhere(items, "ko").map((i) => i.id)).toEqual(["en|body.1"]);
  });
  it("자리를 찾을 수 없는 노랑(문단이 빠졌다)도 따로 모은다", () => {
    expect(proofElsewhere([proof("ko", "body.9")], "ko", 3).map((i) => i.id)).toEqual(["ko|body.9"]);
    expect(proofElsewhere([proof("ko", "body.2")], "ko", 3)).toEqual([]);
  });
});

describe("[템플릿 다시 적용] n/3", () => {
  it("초안 · 3번 전 · 저장 안 한 고침 없음일 때만 켜진다", () => {
    expect(reapplyState(rec({ templateApplyCount: 1 }), false)).toEqual({ n: 1, disabled: false });
    expect(reapplyState(rec({ templateApplyCount: 3 }), false)).toEqual({ n: 3, disabled: true });
    expect(reapplyState(rec({ templateApplyCount: 0 }), true)).toEqual({ n: 0, disabled: true });
    expect(reapplyState(rec({ status: "published" }), false).disabled).toBe(true);
  });
  it("옛 초안(칸 없음)은 0/3", () => {
    expect(reapplyState(rec(), false).n).toBe(0);
  });
});

describe("발행 단추 글자 · 템플릿 이름", () => {
  it("노랑이 남은 초안은 '발행 — 노랑 n 남음'", () => {
    expect(publishLabel(rec({ proofItems: [proof("ko", "title"), proof("en", "title")] }))).toEqual({ key: "newsdesk.publish.yellowLeft", n: 2 });
    expect(publishLabel(rec())).toEqual({ key: "newsdesk.publish", n: 0 });
  });
  it("템플릿 이름 = 외신은 '외신 종합' · 그 밖은 대기함 분류 이름", () => {
    expect(templateNameKey(rec({ template: "column", origin: "cron_press" }))).toBe("newsdesk.template.press");
    expect(templateNameKey(rec({ template: "weekly", origin: "cron_weekly" }))).toBe("newsdesk.section.weekly");
    expect(templateNameKey(rec({ template: "column", origin: "manual_blank" }))).toBeNull();
  });
});

describe("기사 기록 — 새 칸 읽기", () => {
  it("templateApplyCount · rewriteReply (옛 기사에는 없다)", () => {
    expect(toArticleRecord("s", { templateApplyCount: 2, rewriteReply: "고쳤습니다" })).toMatchObject({ templateApplyCount: 2, rewriteReply: "고쳤습니다" });
    const old = toArticleRecord("s", {});
    expect(old.templateApplyCount).toBe(0);
    expect(old.rewriteReply).toBeUndefined();
  });
});

describe("Enter = 새 문단", () => {
  it("문단 가운데에서 누르면 그 자리에서 둘로 나뉜다", () => {
    expect(splitBlockAt([P("앞뒤")], 0, 1)).toEqual([P("앞"), P("뒤")]);
  });
  it("리드에서 누르면 뒤쪽 글이 새 문단이 된다(리드는 하나)", () => {
    expect(splitBlockAt([{ type: "lead", text: "훅 다음" }], 0, 2)).toEqual([{ type: "lead", text: "훅" }, P("다음")]);
  });
  it("클로저 · 그림 조각에서는 아무 일도 없다(같은 배열)", () => {
    const blocks: ArticleBlock[] = [{ type: "closer", text: "끝" }, FIG];
    expect(splitBlockAt(blocks, 0, 1)).toBe(blocks);
    expect(splitBlockAt(blocks, 1, 0)).toBe(blocks);
  });
  it("세 언어 문단 순서가 같으면 다른 언어에도 같은 자리에 빈 문단(저장 때 빈 문단은 버려진다)", () => {
    const body: LocalizedBlocks = { ko: [P("앞뒤")], en: [P("ab")], es: [P("cd")] };
    expect(splitAcrossLangs(body, "ko", 0, 1)).toEqual({ ko: [P("앞"), P("뒤")], en: [P("ab"), P("")], es: [P("cd"), P("")] });
  });
  it("순서가 다르면 보는 언어만", () => {
    const body: LocalizedBlocks = { ko: [P("앞뒤")], en: [], es: [] };
    expect(splitAcrossLangs(body, "ko", 0, 1)).toEqual({ ko: [P("앞"), P("뒤")], en: [], es: [] });
  });
});
