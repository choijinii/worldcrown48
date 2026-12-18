/**
 * blockEdit — pure helpers behind the /admin/newsdesk 3-language block editor.
 *
 * The editor exposes only TEXT fields (block copy · labels · notes); data fields
 * (stats.n numbers, matchup group/title proper nouns) stay put — same "수치·고유
 * 명사 원문 유지" rule the translator enforces. Immutable updates keep React state
 * predictable, and cloneBlocksForTranslation lets an operator seed an empty target
 * language from the source without aliasing it.
 */
import type { ArticleBlock, Lang, LocalizedBlocks } from "./articleDoc";

export interface EditableText {
  /** Dot path within the block (e.g. "text", "items.0.l", "note"). */
  path: string;
  value: string;
  multiline: boolean;
}

/** The translatable text fields the editor should render for a block. */
export function blockEditableText(block: ArticleBlock): EditableText[] {
  switch (block.type) {
    case "lead":
    case "paragraph":
    case "closer":
      return [{ path: "text", value: block.text, multiline: true }];
    case "hero":
      return [
        { path: "kicker", value: block.kicker, multiline: false },
        { path: "title", value: block.title, multiline: false },
        { path: "subtitle", value: block.subtitle, multiline: false },
      ];
    case "stats":
      return block.items.map((it, i) => ({
        path: `items.${i}.l`,
        value: it.l,
        multiline: false,
      }));
    case "matchups":
      return [{ path: "note", value: block.note, multiline: true }];
    default:
      return [];
  }
}

function setAtPath<T>(obj: T, path: string, value: string): T {
  const keys = path.split(".");
  const clone: unknown = Array.isArray(obj) ? [...obj] : { ...obj };
  let cur = clone as Record<string, unknown>;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    const child = cur[k];
    cur[k] = Array.isArray(child) ? [...child] : { ...(child as object) };
    cur = cur[k] as Record<string, unknown>;
  }
  cur[keys[keys.length - 1]] = value;
  return clone as T;
}

/** Immutably set a text field (dot path) of the block at `index`. */
export function updateBlockText(
  blocks: ArticleBlock[],
  index: number,
  path: string,
  value: string,
): ArticleBlock[] {
  return blocks.map((b, i) => (i === index ? setAtPath(b, path, value) : b));
}

/** Deep clone a block array (structuredClone-free — JSON round-trip is enough). */
export function cloneBlocksForTranslation(blocks: ArticleBlock[]): ArticleBlock[] {
  return JSON.parse(JSON.stringify(blocks)) as ArticleBlock[];
}

// ── PRESS-1 PR 2-2 — 단락 ＋/− ──────────────────────────────────────────────

/**
 * − 단추가 붙는 블록 = 가운데 단락 · 그림(인포그래픽) · 요약 띠(hero — NEWS-5).
 * 앞 훅(lead) · 끝 한 줄(closer) · 옛 숫자 칸 · 대진 칸은 빼지 않는다.
 */
export function canRemoveBlock(block: ArticleBlock): boolean {
  return block.type === "paragraph" || block.type === "infographic" || block.type === "hero" || block.type === "photo";
}

/** index 블록 바로 뒤에 빈 단락 하나(채우지 않으면 저장 때 버려진다). */
export function insertParagraphAfter(blocks: ArticleBlock[], index: number): ArticleBlock[] {
  const next = [...blocks];
  next.splice(index + 1, 0, { type: "paragraph", text: "" });
  return next;
}

/** index 의 단락 · 그림 · 띠를 뺀다(canRemoveBlock). 아니면 그대로(같은 배열). */
export function removeParagraph(blocks: ArticleBlock[], index: number): ArticleBlock[] {
  const b = blocks[index];
  if (!b || !canRemoveBlock(b)) return blocks;
  return blocks.filter((_, i) => i !== index);
}

/** 저장 직전 — 세 언어 모두에서 글자 없는(공백뿐) 단락을 버린다. */
export function dropEmptyParagraphs(body: LocalizedBlocks): LocalizedBlocks {
  const drop = (bs: ArticleBlock[] | undefined) => (bs ?? []).filter((b) => !(b.type === "paragraph" && !b.text.trim()));
  return { ko: drop(body.ko), en: drop(body.en), es: drop(body.es) };
}

const shapeOf = (bs: ArticleBlock[] | undefined) => (bs ?? []).map((b) => b.type).join(",");

/**
 * 대표 결정 2026-12-06 (가) — ＋/− 는 세 언어 같은 자리에 함께. 단 세 언어의 블록 순서(종류 차례)가
 * 같을 때만; 다르면(빈 언어 포함) 보고 있는 언어만 바꾼다 — 엉뚱한 단락이 빠지지 않게.
 */
export function applyAcrossLangs(
  body: LocalizedBlocks,
  lang: Lang,
  op: (blocks: ArticleBlock[]) => ArticleBlock[],
): { body: LocalizedBlocks; together: boolean } {
  const s = shapeOf(body.ko);
  const together = shapeOf(body.en) === s && shapeOf(body.es) === s;
  if (!together) return { body: { ...body, [lang]: op(body[lang] ?? []) }, together };
  return { body: { ko: op(body.ko), en: op(body.en), es: op(body.es) }, together };
}

// ── NEWS-4 PR 4b — Enter = 새 문단 ───────────────────────────────────────────

/**
 * index 조각을 글자 자리(offset)에서 둘로 — 뒤쪽 글이 바로 아래 새 문단이 된다. 리드에서 누르면 리드는 앞쪽만 남는다
 * (리드는 하나). 클로저 · 그림 조각 · 옛 숫자 칸에서는 아무 일도 없다(같은 배열).
 */
export function splitBlockAt(blocks: ArticleBlock[], index: number, offset: number): ArticleBlock[] {
  const b = blocks[index];
  if (!b || (b.type !== "paragraph" && b.type !== "lead")) return blocks;
  const at = Math.max(0, Math.min(offset, b.text.length));
  const next = [...blocks];
  // 나눈 자리의 빈칸은 버린다(앞 문단 끝 · 새 문단 처음).
  next.splice(index, 1, { ...b, text: b.text.slice(0, at).trimEnd() }, { type: "paragraph", text: b.text.slice(at).trimStart() });
  return next;
}

/** 보는 언어는 나누고, 세 언어 순서가 같으면 다른 언어에도 같은 자리에 빈 문단(대표 결정 2026-12-06 (가)와 같은 규칙). */
export function splitAcrossLangs(body: LocalizedBlocks, lang: Lang, index: number, offset: number): LocalizedBlocks {
  const cur = body[lang] ?? [];
  const split = splitBlockAt(cur, index, offset);
  if (split === cur) return body;
  const s = shapeOf(body.ko);
  const together = shapeOf(body.en) === s && shapeOf(body.es) === s;
  const out: LocalizedBlocks = { ...body, [lang]: split };
  if (together) for (const l of ["ko", "en", "es"] as const) if (l !== lang) out[l] = insertParagraphAfter(body[l] ?? [], index);
  return out;
}
