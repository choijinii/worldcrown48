/**
 * webPick — 찾는 순서 3번 (원장 D-170): 웹 검색 결과에서 AI 가 공식 한글 · 영어 이름을 고른다.
 *
 * AI 는 고르기만 한다. 서버가 두 이름이 **검색 결과 글에 글자 그대로 있는지** 다시 본다 — 없으면 쓰지 않는다
 * (AI 기억으로 지어낸 이름이 들어오는 길을 막는다). 맞대기(matchesPerson)는 찾은 이름이 그림 검색어 ·
 * 영상 제목의 사람과 같은지 본다 — 2026-12-21 네 칸(장리인 🔎 IVE Leeseo)을 잡는 자리.
 */
import type { WebSnippet } from "../entryWebSearch";
import { appearsIn, normName, personWords } from "./nameEvidence";

export interface PickItem {
  i: number;
  name: string;
  affiliation?: string;
  snippets: readonly WebSnippet[];
}

export function buildNamePickPrompt(items: readonly PickItem[]): string {
  const blocks = items.map((it) => {
    const head = `${it.i}. ${it.name}` + (it.affiliation?.trim() ? ` (소속: ${it.affiliation.trim()})` : "");
    const lines = it.snippets.map((s) => `   - ${s.title} :: ${s.description}`);
    return [head, ...lines].join("\n");
  });
  return [
    "아래는 엔트리마다 웹 검색 결과다. 엔트리마다 그 대상의 공식 활동명을 한국어 표기와 영어 표기로 골라라.",
    "",
    "규칙:",
    "- 공식 활동명 = 본인 · 소속사가 실제로 쓰는 이름이다. 본명이 따로 있으면 본명이 아니라 활동명을 고른다 (예: Stage Name: Leeseo (이서) → ko 이서, en Leeseo).",
    "- 두 이름 모두 검색 결과 글에 글자 그대로 나온 것만 쓴다. 결과에 없으면 기억으로 채우지 말고 빈 문자열.",
    "- 적힌 엔트리 이름이 검색 결과의 사람과 달라 보여도 검색 결과의 사람 이름을 고른다(이름 칸이 틀렸을 수 있다).",
    "- 대소문자 · 띄어쓰기 · 기호는 공식 표기 그대로. 번호(i)는 목록의 번호 그대로.",
    "",
    ...blocks,
    "",
    '반환은 JSON 객체 하나: { "names": [ { "i": number, "ko": string, "en": string } ] }',
    "JSON 외 텍스트 금지.",
  ].join("\n");
}

export function parseNamePick(text: string): Map<number, { ko: string; en: string }> {
  const out = new Map<number, { ko: string; en: string }>();
  let rows: unknown;
  try {
    const m = text.match(/\{[\s\S]*\}/);
    rows = (JSON.parse(m ? m[0] : text) as { names?: unknown })?.names;
  } catch {
    return out;
  }
  if (!Array.isArray(rows)) return out;
  for (const r of rows) {
    const { i, ko, en } = (r ?? {}) as { i?: unknown; ko?: unknown; en?: unknown };
    if (typeof i !== "number" || !Number.isInteger(i) || out.has(i)) continue;
    out.set(i, { ko: typeof ko === "string" ? ko.trim() : "", en: typeof en === "string" ? en.trim() : "" });
  }
  return out;
}

const HANGUL = /[가-힣]/;

/** 고른 이름이 근거에 있는가 — ko 는 한글이 들어 있어야, en 은 한글이 없어야. */
export function pickBacked(pick: { ko: string; en: string }, snippets: readonly WebSnippet[]): boolean {
  const text = snippets.map((s) => `${s.title} ${s.description}`).join(" ");
  return (
    HANGUL.test(pick.ko) && !HANGUL.test(pick.en) && pick.en !== "" && appearsIn(text, pick.ko) && appearsIn(text, pick.en)
  );
}

/** 찾은 이름이 그림 검색어 · 영상 제목의 사람인가. 재료가 하나도 없으면 판정하지 않는다(통과). */
/** 그림 검색어 · 영상 제목 중 사람을 가리키는 글자가 하나라도 있는가 — 이름 바꾸기의 전제. */
export function hasPersonMaterials(m: { imageSearchKeyword?: string; videoTitle?: string }): boolean {
  return [personWords(m.imageSearchKeyword), m.videoTitle ?? ""].some((s) => normName(s) !== "");
}

export function matchesPerson(
  found: { ko: string; en: string },
  m: { imageSearchKeyword?: string; videoTitle?: string },
): boolean {
  const materials = [personWords(m.imageSearchKeyword), m.videoTitle ?? ""].map(normName).filter((s) => s !== "");
  if (materials.length === 0) return true;
  const names = [found.ko, found.en].map(normName).filter((s) => s !== "");
  if (materials.some((mat) => names.some((n) => mat.includes(n)))) return true;
  // 머리글자 — 검색어가 줄임말로 적은 경우(TXT = Tomorrow X Together). 세 글자 이상만.
  const words = found.en.split(/[^\p{L}\p{N}]+/u).filter((w) => w !== "");
  const initials = words.length >= 3 ? words.map((w) => w[0]).join("").toLowerCase() : "";
  if (!initials) return false;
  return personWords(m.imageSearchKeyword)
    .split(/\s+/)
    .some((w) => normName(w) === initials);
}
