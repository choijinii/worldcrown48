/**
 * koNames — NEWS-15 가(대표 2027-01-01): 한국어판 기사의 엔트리 이름은 확인된 한글 이름이다. 순수 모듈.
 *
 * 글에서 영어 이름을 낱말로 찾아(TV · MV · M/V 안의 V 는 아님) 한글 이름으로 바꾼다. 짝은 밖에서 확인된 것만 받는다 —
 * 여기서 한글을 만들지 않는다(소리 나는 대로 옮기기 ×).
 *   쓰는 곳 = 초안 저장 전 바로잡기(newsDraftPipeline · 다시 쓰기 · 다시 적용) · 노랑(koNameCheck) · [제안대로 고치기](newsProofCore)
 */
export interface KoPair {
  ko: string;
  en: string;
}
export interface EnglishHit {
  original: string;
  suggestion: string;
  en: string;
  ko: string;
}

const HANGUL = /[가-힣]/;
const WORD = "A-Za-z0-9\\u00C0-\\u024F";
const JOIN = "[/.&'’\\-]";
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isWord = (ch: string | undefined) => !!ch && new RegExp(`[${WORD}]`).test(ch);

/** 낱말로 따로 쓰인 자리만 — 앞뒤가 영문자 · 숫자면 아니고, 기호로 이어진 말(M/V · V-LIVE · V.I.P)도 아니다. */
function bounded(text: string, flags: string): RegExp {
  const before = isWord(text[0]) ? `(?<![${WORD}])(?<![${WORD}]${JOIN})` : "";
  const after = isWord(text[text.length - 1]) ? `(?![${WORD}])(?!${JOIN}[${WORD}])` : "";
  return new RegExp(before + esc(text) + after, flags);
}
/** 세 글자 이하(V · Key · HAN)는 대소문자까지 같아야 한다. */
const nameFlags = (en: string) => (en.replace(/[^\p{L}\p{N}]/gu, "").length <= 3 ? "gu" : "giu");

export function hasHangul(s: string): boolean {
  return HANGUL.test(s);
}

/** 이름 글에서 한글 이름만 — "뷔 (V)" → 뷔 · "Haechan (해찬)" → 해찬. 한글이 없으면 빈칸. */
export function hangulPart(s: string): string {
  const t = (s ?? "").trim();
  if (!HANGUL.test(t)) return "";
  const outside = t.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  if (HANGUL.test(outside)) return outside;
  const inside = t.match(/\(([^)]*[가-힣][^)]*)\)/)?.[1] ?? "";
  return inside.trim();
}

/** 쓸 수 있는 짝만 — 한글 이름에 한글이 있고 영어 이름과 다르며, 한글 이름이 그 영어 이름을 품지 않는다. 긴 영어 이름이 먼저. */
export function koPairs(names: unknown): KoPair[] {
  if (!Array.isArray(names)) return [];
  const seen = new Set<string>();
  const out: KoPair[] = [];
  for (const n of names as Partial<KoPair>[]) {
    const ko = typeof n?.ko === "string" ? n.ko.trim() : "";
    const en = typeof n?.en === "string" ? n.en.trim() : "";
    if (!HANGUL.test(ko) || !en || HANGUL.test(en) || seen.has(en) || bounded(en, nameFlags(en)).test(ko)) continue;
    seen.add(en);
    out.push({ ko, en });
  }
  return out.sort((a, b) => b.en.length - a.en.length);
}

/** 그 짝이 글에 나오는 꼴 셋 — "뷔(공식 영어 이름: V)" · "V(뷔)" · "V". */
function forms({ ko, en }: KoPair): { re: RegExp; to: (m: string) => string }[] {
  const f = nameFlags(en);
  const k = esc(ko);
  const e = esc(en);
  return [
    { re: new RegExp(`${k}\\s*\\(\\s*(?:[가-힣 ·]{1,20}[:：]?\\s*)?${e}\\s*(?:\\)|,\\s*)`, f), to: (m) => (m.trimEnd().endsWith(")") ? ko : `${ko}(`) },
    { re: new RegExp(`(?<![${WORD}])${e}\\s*\\(\\s*${k}\\s*\\)`, f), to: () => ko },
    { re: bounded(en, f), to: () => ko },
  ];
}

/** 글에 쓰인 영어 이름 — 같은 글자는 하나로. */
export function englishInKo(text: string, names: readonly KoPair[]): EnglishHit[] {
  const out: EnglishHit[] = [];
  let rest = text ?? "";
  for (const p of koPairs(names)) {
    for (const { re, to } of forms(p)) {
      rest = rest.replace(re, (m: string) => {
        if (!out.some((h) => h.original === m)) out.push({ original: m, suggestion: to(m), en: p.en, ko: p.ko });
        return "\u0000".repeat(m.length);
      });
    }
  }
  return out.sort((a, b) => text.indexOf(a.original) - text.indexOf(b.original));
}

/** 글에 낱말로 쓰였는가(한글 이름을 확인하지 못한 엔트리). */
export function nameUsed(text: string, name: string): boolean {
  return !!name && bounded(name, nameFlags(name)).test(text ?? "");
}

/** 영어 이름을 모두 한글 이름으로. protect = 그대로 둘 글(대회 제목). */
export function toKoreanNames(text: string, names: readonly KoPair[], protect: readonly string[] = []): string {
  const keep: string[] = [];
  let t = text ?? "";
  for (const p of protect) {
    if (p.trim()) t = t.split(p).join(`\u0001${keep.push(p) - 1}\u0002`);
  }
  for (const p of koPairs(names)) for (const { re, to } of forms(p)) t = t.replace(re, (m: string) => to(m));
  return t.replace(/\u0001(\d+)\u0002/g, (_m, i) => keep[Number(i)]);
}

/** original 을 낱말 경계로 모두 바꾼다(노랑 [제안대로 고치기]). */
export function replaceName(text: string, original: string, suggestion: string): string {
  return text.replace(bounded(original, "gu"), () => suggestion);
}
