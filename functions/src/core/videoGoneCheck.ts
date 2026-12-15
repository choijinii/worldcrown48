/**
 * 하루 한 번 사라진 영상 알림 — ENTRY-VIDEO-1 3-4 (원장 D-163). 순수 + 주입.
 *
 * 진행 중인 영상 대회의 엔트리 영상이 유튜브에 살아 있는지 유튜브 공개 확인 주소(oEmbed)로 본다 — 돈도 YouTube Data API
 * 할당량도 쓰지 않는다. 사라진 것이 있으면 관리자 알림(`admin_alerts`)에 한 줄 — 엔트리 + 영상 번호로 한 번만.
 * **알리기만 한다**: 엔트리를 바꾸거나 내리지 않는다(바꾸기는 관리자 [영상 바꾸기]).
 *
 * 주간 검사(scheduleEmbedRecheck · 월 05:00)는 그대로 둔다 — 그것은 Data API 로 지역 차단 · 연령 제한까지 본다.
 * 이 검사는 "사라졌다"만 매일 본다(2026-12-14 월 05:00 검사 뒤에 Wolf'Lo 영상이 사라져 일주일 동안 몰랐을 뻔했다).
 */
import { isDeadlinePassed, toDeadlineMs } from "../_run/deadline";
import { isTestTournament } from "../_news/e2eLeftovers";

export const VIDEO_GONE_ALERT_TYPE = "video_gone";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
type Data = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

export interface GoneCheckTarget {
  tournamentId: string;
  tournamentTitle: string;
  contestantId: string;
  name: string;
  videoId: string;
}

/** 진행 중(공개 · 마감 전)인 영상 대회 — 이미지 대회 · 숨김 · 시험 대회 · 내린 엔트리 · 영상 없는 칸은 뺀다. */
export function pickGoneCheckTargets(
  tournaments: readonly { id: string; data: Data }[],
  contestantsByTournament: Readonly<Record<string, readonly { id: string; data: Data }[]>>,
  nowMs: number,
): GoneCheckTarget[] {
  const out: GoneCheckTarget[] = [];
  for (const t of tournaments) {
    const d = t.data;
    if (d.status !== "active" || d.mediaKind === "image" || isTestTournament(d)) continue;
    if (isDeadlinePassed(toDeadlineMs(d.tournamentDeadline), nowMs)) continue;
    for (const c of contestantsByTournament[t.id] ?? []) {
      const media = (c.data.media ?? null) as { type?: unknown; takedown?: unknown; embed?: { videoId?: unknown } } | null;
      const videoId = str(media?.embed?.videoId);
      if (media?.type !== "embed" || media.takedown || !VIDEO_ID.test(videoId)) continue;
      out.push({ tournamentId: t.id, tournamentTitle: str(d.title), contestantId: c.id, name: str(c.data.name), videoId });
    }
  }
  return out;
}

/** oEmbed 답 — 200 살아 있음 · 401(비공개 · 바깥 재생 막힘) · 403 · 404(지워짐 · 계정 닫힘) 사라짐 · 그 밖은 모름. */
export function classifyOembed(status: number): "alive" | "gone" | "unknown" {
  if (status === 200) return "alive";
  if (status === 401 || status === 403 || status === 404) return "gone";
  return "unknown";
}

export function goneAlertId(contestantId: string, videoId: string): string {
  return `video_gone_${contestantId}_${videoId}`;
}

export interface GoneCheckDeps {
  /** 그 영상의 oEmbed HTTP 상태. 던지면 모름으로 센다. */
  oembedStatus: (videoId: string) => Promise<number>;
  /** 그 id 의 알림이 없을 때만 만든다 — 만들었으면 true. */
  createAlertOnce: (id: string, doc: Data) => Promise<boolean>;
  nowMs: number;
}

export async function runGoneCheck(
  targets: readonly GoneCheckTarget[],
  deps: GoneCheckDeps,
): Promise<{ checked: number; gone: number; unknown: number; newAlerts: number }> {
  let gone = 0;
  let unknown = 0;
  let newAlerts = 0;
  for (const t of targets) {
    let verdict: "alive" | "gone" | "unknown";
    try {
      verdict = classifyOembed(await deps.oembedStatus(t.videoId));
    } catch {
      verdict = "unknown";
    }
    if (verdict === "unknown") unknown++;
    if (verdict !== "gone") continue;
    gone++;
    const created = await deps.createAlertOnce(goneAlertId(t.contestantId, t.videoId), {
      type: VIDEO_GONE_ALERT_TYPE,
      tournamentId: t.tournamentId,
      contestantId: t.contestantId,
      videoId: t.videoId,
      // 제목 "유튜브에서 사라진 엔트리 영상 — {대회 이름} · {엔트리 이름}"은 화면(alertTitle)이 이 두 칸으로 만든다
      // (대표 승인 2026-12-15) — 설명 줄은 영상 번호만.
      tournamentTitle: t.tournamentTitle,
      entryName: t.name,
      detail: t.videoId,
      resolved: false,
      // 재생이 안 되는 엔트리는 대회 공정성 문제라 "높음"으로 — 알림 목록 맨 위에 온다.
      severity: "high",
      checkedAtMs: deps.nowMs,
    });
    if (created) newAlerts++;
  }
  return { checked: targets.length, gone, unknown, newAlerts };
}
