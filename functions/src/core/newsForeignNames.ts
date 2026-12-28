/**
 * newsForeignNames — 주간 초안에 다른 대회 이야기가 섞였는지 본다 (WEEKLY-1 · 대표 결정 2026-12-28). 순수 모듈.
 *
 * 목록 = 다른 진행 중 대회의 제목(세 언어)과 차트 1위 이름(한글 · 영어). 초안을 만들 때 한 번 정해 draftSeed.foreign 에
 * 남긴다(서버만 씀) — 저장 뒤 다시 검사 · [템플릿 다시 적용] · 다시 쓰기 · 발행 · 고친 판이 모두 같은 목록을 본다.
 * 잘못 걸리지 않게: 이 대회의 제목 · 엔트리 이름에 있는 말은 목록에서 뺀다 · 한글 이름은 뒤에 조사나 어미가 올 때만
 * ("진이 · 진의" ○ / "진짜 · 사진" ×) · 영문 이름은 대소문자 그대로 낱말로 쓰였을 때만("V" ○ / "TV" ×).
 */
import type { ForeignNames } from "../_news/articleDoc";

export interface TournamentNames {
  titles: string[];
  names: string[];
}

const PARTICLE =
  "(?:(?:에게서|에게|에서|에|으로|로|와|과|까지|부터|만|보다|처럼|이랑|랑)(?:는|도|만|의)?|은|는|이|가|을|를|의|도|씨|이다|인|이며|며|이고|이라는|라는|입니다|이었습니다|였습니다|이었다|였다)";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 띄어쓰기 · 문장 부호 · 대소문자 차이를 지운 제목("…무대!" = "…무대"). */
const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const TITLE_MIN = 4;

function hasName(text: string, name: string): boolean {
  const tail = /[가-힣]$/u.test(name) ? `(?=${PARTICLE}?(?![\\p{L}\\p{N}]))` : "(?![A-Za-z0-9])";
  return new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}${tail}`, "u").test(text);
}

function hasTitle(text: string, title: string): boolean {
  const t = squash(title);
  return t.length >= TITLE_MIN ? squash(text).includes(t) : hasName(text, title);
}

export function findForeignNames(text: string, foreign: ForeignNames): string[] {
  if (!text) return [];
  return [...foreign.titles.filter((t) => hasTitle(text, t)), ...foreign.names.filter((n) => hasName(text, n))];
}

/** 대회 문서는 로그인한 누구나 만들 수 있다(firestore.rules) — 지나치게 긴 이름은 버리고 개수를 막아 초안 문서 크기와 검사 시간을 지킨다. */
const NAME_MAX_CHARS = 200;
const LIST_MAX = 100;
const clean = (list: string[]) => [...new Set(list.map((s) => s.trim()).filter((s) => s !== "" && s.length <= NAME_MAX_CHARS))];

/** 이 대회(own) 밖의 이름 목록 — own 의 제목 · 엔트리 이름에서도 걸리는 말은 뺀다. 상한에 닿으면 뒤쪽이 잘리므로 others 는 참여가 많은 순으로 넘긴다. */
export function foreignNamesFor(own: TournamentNames, others: TournamentNames[]): ForeignNames {
  const ours = [...own.titles, ...own.names].join("\n");
  const ownTexts = [...own.titles, ...own.names];
  return {
    titles: clean(others.flatMap((o) => o.titles)).filter((t) => !ownTexts.some((x) => hasTitle(x, t))).slice(0, LIST_MAX),
    names: clean(others.flatMap((o) => o.names)).filter((n) => !hasName(ours, n)).slice(0, LIST_MAX),
  };
}
