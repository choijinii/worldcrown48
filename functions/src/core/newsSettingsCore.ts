/**
 * newsSettingsCore — 결정 S(대표 추천 2026-11-29 · NEWS-3 PR 3b): 뉴스 편집기 설정창의 서버 판단. 순수 모듈.
 *
 *   원칙 · 금지 = config/newsPolicy 줄(group · enabled · newsPolicyCore) — 새 창고를 따로 만들지 않는다.
 *   원장 줄(🔒) = LOCKED_RULES — 코드 상수 · 설정창에 읽기 전용으로 내보낸다(끌 수 없음 · 바꾸려면 원장을 바꾼다).
 *   기사거리 켬 · 끔 = config/newsTopics { topics } · 꺼진 종류는 자동 초안 함수가 시작하자마자 멈춘다.
 *   중간 기사 숫자 = config/newsInterim(newsAfterChartCore) — 같은 설정 저장 콜러블이 고친다.
 *   하루 자동 초안 한도 = config/newsAuto { max }(NEWS-4 PR 4a · 원장 D-137 · 처음 값 10 · 1~50) — 같은 저장 콜러블의 autoDraftMax.
 *   켜고 끈 기록 = news_settings_log { by, at, reason, changes[] }.
 * 외신 종합(press)의 켬 · 끔은 값만 둔다 — 외신 함수에 붙이는 일은 A줄 newsdesk 탭.
 */
import { INTERIM_DEFAULTS, type InterimSettings } from "./newsAfterChartCore";
import { AUTO_DRAFT_MAX_DEFAULT, isValidAutoMax } from "./newsAutoQuota";

export const NEWS_TOPICS = ["open", "result", "weekly", "streak", "runaway", "press", "editorial", "feature"] as const;
export type NewsTopic = (typeof NEWS_TOPICS)[number];
export type NewsTopics = Record<NewsTopic, boolean>;
export const TOPIC_DEFAULTS: NewsTopics = Object.fromEntries(NEWS_TOPICS.map((t) => [t, true])) as NewsTopics;
export const NEWS_TOPICS_DOC = "config/newsTopics";
export const NEWS_SETTINGS_LOG = "news_settings_log";

/** 원장에 있는 원칙 · 금지 줄(🔒). text 는 사실표 · 지시문과 같은 글. */
export const LOCKED_RULES = [
  { group: "principle", source: "D-123", locked: true, text: "매치를 소재로 한 기사는 만들지 않는다. 하나의 매치에서 누가 누구를 이겼다고 하는, 아무런 가치가 없는, '승 · 패'가 들어 있는 기사는 만들지 않는다." },
  { group: "principle", source: "D-124", locked: true, text: "비주얼 = 사진 · 그림 · 차트 · 그래프 · 도표. 숫자 칸(stats) · VS 칸(matchups)은 비주얼이 아니다." },
  { group: "principle", source: "D-108", locked: true, text: "순위를 정하는 세 비율의 정본 이름은 선택율 · 우승율 · 순위점수율이다." },
  { group: "ban", source: "D-123", locked: true, text: "승패 말: 이겼다 · 졌다 · 꺾었다 · 패배 · 패했다 · 탈락 · 고배 · 완패 · 압승 · 굴욕." },
  { group: "ban", source: "D-104", locked: true, text: "표 · 투표 · 득표 · 득표율 · 참가자 · 후보자 · 48명 · 경기 · 배틀 · FIFA · Official · 월드컵 · 예측 · 배당 · 전투 은유." },
] as const;

export function topicsFrom(data: unknown): NewsTopics {
  const raw = ((data ?? {}) as { topics?: Record<string, unknown> }).topics ?? {};
  return Object.fromEntries(NEWS_TOPICS.map((t) => [t, typeof raw[t] === "boolean" ? (raw[t] as boolean) : TOPIC_DEFAULTS[t]])) as NewsTopics;
}

export type SettingsRejectCode = "reason-required" | "bad-topic" | "bad-number" | "no-change" | "bad-shape";
export interface SettingsChange {
  key: string;
  from: boolean | number;
  to: boolean | number;
}
export type SettingsSavePlan =
  | { ok: true; topics: NewsTopics; interim: InterimSettings; autoMax: number; log: { by: string; at: number; reason: string; changes: SettingsChange[] } }
  | { ok: false; code: SettingsRejectCode };

/** 설정 저장 — { topics?: 일부, interim?: 일부, autoDraftMax?, reason } → 새 값 · 기록. 바뀐 것이 없으면 거절. */
export function planSettingsSave(
  current: { topics: NewsTopics; interim: InterimSettings; autoMax?: number },
  input: unknown,
  uid: string,
  nowMs: number,
): SettingsSavePlan {
  if (!input || typeof input !== "object") return { ok: false, code: "bad-shape" };
  const o = input as { topics?: unknown; interim?: unknown; autoDraftMax?: unknown; reason?: unknown };
  const reason = typeof o.reason === "string" ? o.reason.trim() : "";
  if (!reason) return { ok: false, code: "reason-required" };
  const topics = { ...current.topics };
  const interim = { ...current.interim };
  const changes: SettingsChange[] = [];
  if (o.topics !== undefined) {
    if (!o.topics || typeof o.topics !== "object") return { ok: false, code: "bad-shape" };
    for (const [k, v] of Object.entries(o.topics as Record<string, unknown>)) {
      if (!(NEWS_TOPICS as readonly string[]).includes(k) || typeof v !== "boolean") return { ok: false, code: "bad-topic" };
      const t = k as NewsTopic;
      if (topics[t] !== v) changes.push({ key: `topics.${t}`, from: topics[t], to: v });
      topics[t] = v;
    }
  }
  if (o.interim !== undefined) {
    if (!o.interim || typeof o.interim !== "object") return { ok: false, code: "bad-shape" };
    for (const [k, v] of Object.entries(o.interim as Record<string, unknown>)) {
      if (!(k in INTERIM_DEFAULTS) || typeof v !== "number" || !Number.isInteger(v) || v <= 0) return { ok: false, code: "bad-number" };
      const key = k as keyof InterimSettings;
      if (interim[key] !== v) changes.push({ key: `interim.${key}`, from: interim[key], to: v });
      interim[key] = v;
    }
  }
  let autoMax = current.autoMax ?? AUTO_DRAFT_MAX_DEFAULT;
  if (o.autoDraftMax !== undefined) {
    if (!isValidAutoMax(o.autoDraftMax)) return { ok: false, code: "bad-number" };
    if (autoMax !== o.autoDraftMax) changes.push({ key: "auto.max", from: autoMax, to: o.autoDraftMax });
    autoMax = o.autoDraftMax;
  }
  if (changes.length === 0) return { ok: false, code: "no-change" };
  return { ok: true, topics, interim, autoMax, log: { by: uid, at: nowMs, reason, changes } };
}
