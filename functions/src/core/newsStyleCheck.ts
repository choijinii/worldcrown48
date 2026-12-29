/**
 * newsStyleCheck — 원장 D-155 보충(대표 결정 2026-12-19): 뉴스 한국어 본문의 모든 문장은 "-습니다 · -ㅂ니다"로 끝낸다.
 * 발행 전 검사 노랑 하나 — 한국어 본문(리드 · 문단 · 클로저 · 요약 띠 설명 · 인포그래픽 설명)에 "-다."로 끝난 문장이 있으면 노랑.
 * 코드가 찾는다(AI 아님 — 하루 상한 · AI 꺼짐과 상관없이 늘 같다). 발행은 막지 않는다(D-168 — 노랑은 막지 않음).
 * 제목 · 부제 · 요약 띠 머리 글자 · 제목 · 그림 제목 · 항목 이름은 보지 않는다(제목 꼴은 짧게 — 지시문 2층 8번).
 * 순수 모듈.
 */
import type { ArticleBlock, LocalizedBlocks } from "../_news/articleDoc";
import type { ProofFinding } from "./newsProofCore";

const HANGUL_BASE = 0xac00;
const JONG_COUNT = 28;
const JONG_NIEUN = 4; // ㄴ
const JONG_RIEUL = 8; // ㄹ
const JONG_BIEUP = 17; // ㅂ

const isHangul = (ch: string) => ch >= "가" && ch <= "힣";
const jongOf = (ch: string) => (ch.charCodeAt(0) - HANGUL_BASE) % JONG_COUNT;
const withJong = (ch: string, jong: number) => String.fromCharCode(ch.charCodeAt(0) - jongOf(ch) + jong);

/**
 * "…다." 낱말 → "…습니다." · "…ㅂ니다."(제안 글 — 대표가 [제안대로 고치기] 전에 본다).
 *   먹는다 → 먹습니다 · 한다 → 합니다(ㄴ → ㅂ) · 만들다 → 만듭니다(ㄹ → ㅂ) · 이다 → 입니다(받침 없음 → ㅂ) · 있다 · 했다 → 있습니다 · 했습니다
 */
export function politeEnding(word: string): string {
  const m = word.match(/^(.*?)(.)다\.$/u);
  if (!m || !isHangul(m[2])) return word;
  const [, head, s] = m;
  if (s === "는" && head !== "" && isHangul(head.slice(-1)) && jongOf(head.slice(-1)) !== 0) return `${head}습니다.`;
  const jong = jongOf(s);
  if (jong === 0 || jong === JONG_NIEUN || jong === JONG_RIEUL) return `${head}${withJong(s, JONG_BIEUP)}니다.`;
  return `${head}${s}습니다.`;
}

/** 문장 끝 "-다." — 앞 글자가 한글이고 "니"가 아님 · 뒤는 글 끝 · 빈칸 · 닫는 따옴표 · 괄호. */
const PLAIN_END = /([^\s"'“”‘’「」『』]*?([가-힣]))다\.(?=$|[\s"'”’」』)\]])/gu;

export function plainEndingsIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(PLAIN_END)) {
    if (m[2] === "니") continue;
    out.push(`${m[1]}다.`);
  }
  return out;
}

/** 조각에서 문체를 보는 글 — 리드 · 문단 · 클로저 글, 요약 띠 설명, 인포그래픽 설명(제목 아래 · 그림 아래 · 목록 글). */
function styledTexts(b: ArticleBlock): string[] {
  if (b.type === "lead" || b.type === "paragraph" || b.type === "closer") return [b.text];
  if (b.type === "hero") return [b.subtitle];
  if (b.type === "infographic") {
    // NEWS-13 — 요약 카드 · 타임라인의 덧붙이는 글도 문체를 본다.
    const list =
      b.chart === "list"
        ? b.items.map((it) => it.text ?? "")
        : b.chart === "summary"
          ? b.items.map((it) => it.note ?? "")
          : b.chart === "timeline"
            ? b.events.map((e) => e.note ?? "")
            : [];
    return [b.desc ?? "", b.note ?? "", ...list];
  }
  return [];
}

/** 한국어 본문의 "-다." 문장 끝 — 조각마다 같은 끝은 하나. */
export function findPlainEndings(d: Record<string, unknown>): ProofFinding[] {
  const ko = ((d.body as LocalizedBlocks | undefined)?.ko ?? []) as ArticleBlock[];
  const out: ProofFinding[] = [];
  ko.forEach((b, i) => {
    const seen = new Set<string>();
    for (const t of styledTexts(b)) {
      for (const original of plainEndingsIn(t)) {
        if (seen.has(original)) continue;
        seen.add(original);
        out.push({ lang: "ko", field: `body.${i}`, original, suggestion: politeEnding(original), reason: STYLE_PROOF_REASON });
      }
    }
  });
  return out;
}

/** 노랑 이유 줄 — 관리자 화면 한국어 한 줄(대표 승인 2026-12-19). */
export const STYLE_PROOF_REASON = "기사 본문 문장은 '-습니다'로 끝냅니다";
