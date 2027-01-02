/**
 * newsReapplyCore — [템플릿 다시 적용]의 판단 (NEWS-4 PR 4a · 원장 D-137). 주입식 deps · Firestore · SDK 무의존.
 *
 *   같은 초안 문서의 글(제목 · 부제 · 본문 3언어)을 그 템플릿으로 다시 쓴다 — 새 초안을 만들지 않는다.
 *   재료 = 처음 근거 그대로(초안의 draftSeed · 없는 옛 초안은 근거 스냅샷 줄) + 지금 한국어 글. 웹 검색은 다시 하지 않는다.
 *   외신만 예외로 처음 읽은 출처 목록을 재료에 넣는다(주소는 바꾸지 않는다 · 그림 조각 없음).
 *   초안 한 건에 3번(TEMPLATE_REAPPLY_MAX) — 4번째는 AI 를 부르기 전에 거절.
 *   바꾸는 칸: title · subhead · body · templateApplyCount · 발행 전 검사 칸(checkWarnings · checkedText · checkBlocked).
 *   NEWS-5 — 지금 판의 그림 · 요약 띠는 남긴다(lib/news/deskKeep · 같은 글 조각 뒤 자리 · AI 의 새 그림은 버림).
 *   건드리지 않는 칸: 상태 · 사진 · 출처 · 근거 스냅샷 · 처음 재료 · 다시 쓰기 칸. 노랑(맞춤법 · 번역 감사)은 글이 바뀌면
 *   onNewsCheck 트리거가 다시 돌린다.
 * 하루 자동 초안 10건에는 세지 않는다(대표가 직접 누른 것). 콜러블 어댑터 = functions/src/reapplyNewsTemplate.ts.
 */
import { TEMPLATE_REAPPLY_MAX, type ArticleBlock, type ArticleSource, type DraftSeed, type LocalizedBlocks, type LocalizedText } from "../_news/articleDoc";
import { checkPatchFor } from "./newsCheckState";
import { parseNewsDraftReply } from "./newsDraftAssembly";
import { TIO_KIND_SKILLS, buildTioPrompt, type NewsKind, type NewsPolicyLine } from "./tioKnowledge";
import { koOnly } from "../_news/translateOnPublish";
import { keepDeskFigures } from "../_news/deskKeep";
import { koTableFromDoc, koTableLines, koreanNamesIn, withKoTable, type KoTable } from "./newsKoTable";

export type ReapplyErrorCode = "not-found" | "not-draft" | "reapply-limit";

export class ReapplyError extends Error {
  constructor(public readonly code: ReapplyErrorCode) {
    super(code);
    this.name = "ReapplyError";
  }
}

type Doc = Record<string, unknown>;

export function kindOf(article: Doc): NewsKind {
  if (article.origin === "cron_press") return "press";
  const t = String(article.template ?? "");
  return Object.prototype.hasOwnProperty.call(TIO_KIND_SKILLS, t) && t !== "press" ? (t as NewsKind) : "column";
}

/** 판단 — 거절이면 ReapplyError(AI 0). count = 이번이 몇 번째인지(1~3). */
export function planReapply(article: Doc | null): { kind: NewsKind; count: number } {
  if (!article) throw new ReapplyError("not-found");
  if (article.status !== "draft") throw new ReapplyError("not-draft");
  const done = typeof article.templateApplyCount === "number" ? article.templateApplyCount : 0;
  if (done >= TEMPLATE_REAPPLY_MAX) throw new ReapplyError("reapply-limit");
  return { kind: kindOf(article), count: done + 1 };
}

export function koBlocksText(body: unknown): string {
  const ko = (body as { ko?: unknown } | null)?.ko;
  if (!Array.isArray(ko)) return "";
  return (ko as ArticleBlock[])
    .map((b) => {
      if (!b || typeof b !== "object") return "";
      if (b.type === "infographic") return `[그림 조각] ${JSON.stringify(b)}`;
      const text = (b as { text?: unknown }).text;
      return typeof text === "string" && text.trim() ? `[${b.type}] ${text}` : "";
    })
    .filter((t) => t !== "")
    .join("\n");
}

export function seedOf(article: Doc): DraftSeed | null {
  const s = article.draftSeed as DraftSeed | undefined;
  return s && typeof s.data === "string" && s.data.trim() ? s : null;
}

export function materialOf(article: Doc, press: boolean): string {
  const seed = seedOf(article);
  if (seed) return seed.data;
  // 외신의 근거 칸은 웹 검색 수 · 비용이다 — 기사 재료가 아니다(재료 = 처음 읽은 출처 + 지금 글).
  if (press) return "";
  const ev = article.evidence as { asOf?: unknown; stats?: { label?: unknown; value?: unknown }[] } | undefined;
  const stats = Array.isArray(ev?.stats) ? ev.stats.map((s) => `  - ${String(s.label ?? "")}: ${String(s.value ?? "")}`).join("\n") : "";
  return `근거 데이터 (기준시각 ${String(ev?.asOf ?? "")}):\n${stats}`;
}

export function buildReapplyPrompt(args: { kind: NewsKind; article: Doc; policyLines: readonly NewsPolicyLine[]; personEntries?: boolean }): string {
  const a = args.article;
  const press = args.kind === "press";
  const task = [
    "[템플릿 다시 적용] 아래 지금 초안을 같은 재료로, 출력 모양의 흐름(리드 훅 → 데이터 → 뒷받침 자료 → 킥 → 클로저)대로 한국어로 다시 쓴다.",
    "새 사실 · 새 숫자를 더하지 않는다 — 아래 재료와 지금 초안에 있는 것만 쓴다. 웹 검색을 하지 않는다.",
    ...(press ? ["외신 종합이다 — 그림 조각(infographic)은 만들지 않는다. 출처의 사실만 쓴다."] : []),
  ].join("\n");
  const sources = Array.isArray(a.sources) ? (a.sources as ArticleSource[]) : [];
  const data = [
    materialOf(a, press),
    ...(press && sources.length > 0 ? ["", "처음 읽은 출처(이 목록은 그대로 남는다):", ...sources.map((s) => `  - ${s.outlet} · ${s.title} · ${s.url}`)] : []),
    "",
    "지금 초안:",
    `제목: ${String((a.title as LocalizedText | undefined)?.ko ?? "")}`,
    `부제: ${String((a.subhead as LocalizedText | undefined)?.ko ?? "")}`,
    koBlocksText(a.body),
    ...koTableLines(koTableFromDoc(a)),
  ].join("\n");
  return buildTioPrompt({ kind: args.kind, task, policyLines: args.policyLines, data, personEntries: args.personEntries });
}

export interface ReapplyDeps {
  getArticle: (slug: string) => Promise<Doc | null>;
  createMessage: (prompt: string) => Promise<string>;
  loadPolicyLines: () => Promise<NewsPolicyLine[]>;
  /** NEWS-15 가 — 그 기사의 엔트리 이름표(옛 초안엔 없다). 실패하면 있는 것만으로. */
  koNames?: (article: Doc) => Promise<KoTable>;
  /** NEWS-15 나 — 크라운 카드 언급 잠금. 없으면 잠김. */
  crownLocked?: () => Promise<boolean>;
  /** NEWS-16 — 기사에 이어진 대회의 엔트리가 사람인가. 없으면 아니다. */
  personEntries?: (article: Doc) => Promise<boolean>;
  /**
   * 쓰기 — guard.prevCount = 읽을 때의 횟수. 어댑터는 한 트랜잭션에서 아직 초안이고 횟수가 그대로일 때만 쓴다
   * (그 사이 또 눌렀거나 발행했으면 ReapplyError 로 거절 — 상한 3번이 새지 않고 발행된 글을 덮지 않는다).
   */
  update: (slug: string, patch: Doc, guard: { prevCount: number }) => Promise<void>;
  logError: (message: string, err?: unknown) => void;
}

/** 이름표를 찾아 처음 재료 칸에 합친 기사(다시 쓰기도 쓴다). */
export async function addKoNames(article: Doc, deps: Pick<ReapplyDeps, "koNames" | "logError">): Promise<Doc> {
  if (!deps.koNames) return article;
  try {
    return withKoTable(article, await deps.koNames(article));
  } catch (e) {
    deps.logError("korean names failed — rewriting with the names already in the draft", e);
    return article;
  }
}

/** 다시 적용 한 번. AI 답이 깨지면 던진다 — 글도 횟수도 바뀌지 않는다. */
export async function reapplyTemplateCore(slug: string, deps: ReapplyDeps): Promise<{ slug: string; count: number }> {
  const found = await deps.getArticle(slug);
  const { kind, count } = planReapply(found);
  const article = await addKoNames(found!, deps);
  const personEntries = await deps.personEntries?.(article);
  let policyLines: NewsPolicyLine[] = [];
  try {
    policyLines = await deps.loadPolicyLines();
  } catch (e) {
    deps.logError("reapplyNewsTemplate: news policy read failed — without policy lines", e);
  }
  const reply = parseNewsDraftReply(await deps.createMessage(buildReapplyPrompt({ kind, article, policyLines, personEntries })));
  // NEWS-15 가 — 외신은 이름표가 AI 가 읽은 출처의 것이라 바로잡지 않고 노랑으로만 알린다.
  const parsed = kind === "press" ? reply : koreanNamesIn(reply, koTableFromDoc(article).names);
  // NEWS-5 — 지금 판에 그림 · 요약 띠가 있으면 그것을 남기고(keepDeskFigures) AI 의 새 그림은 버린다.
  const oldBody = (article.body ?? { ko: [], en: [], es: [] }) as LocalizedBlocks;
  const keeps = (oldBody.ko ?? []).some((b) => b?.type === "infographic" || b?.type === "hero" || b?.type === "photo");
  const body = kind === "press" || keeps ? parsed.body.filter((b) => b.type !== "infographic") : parsed.body;
  // NEWS-10(원장 D-168) — 번역하지 않는다: 한국어 판만(영어 · 스페인어는 [발행] 때 한 번).
  const t = koOnly({ title: { ko: parsed.title, en: "", es: "" }, subhead: { ko: parsed.subhead, en: "", es: "" }, body: { ko: body, en: [], es: [] } });
  const text: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks } = {
    title: t.title,
    subhead: t.subhead,
    body: koOnly({ ...t, body: keepDeskFigures(oldBody, t.body as LocalizedBlocks) }).body,
  };
  await deps.update(slug, { ...text, ...(article.draftSeed !== undefined && article.draftSeed !== found!.draftSeed ? { draftSeed: article.draftSeed } : {}), templateApplyCount: count, ...checkPatchFor({ ...article, ...text }, undefined, { crownLocked: await deps.crownLocked?.(), personEntries }) }, { prevCount: count - 1 });
  return { slug, count };
}
