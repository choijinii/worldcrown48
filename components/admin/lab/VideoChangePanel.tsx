/**
 * VideoChangePanel — [영상 내리기] 창의 엔트리 줄 안에서 영상만 바꾸는 칸 (ENTRY-VIDEO-1 · 대표 결정 2026-12-15 · 원장 D-163).
 *
 * 새 유튜브 영상 주소 + 바꾸는 사유 → 미리보기(썸네일 · 제목 · 그 구간을 실제로 트는 작은 플레이어) → [이 영상으로 저장].
 * 재생 구간 = 주소의 시작 시각(`t=`), 없으면 0초부터 15초(대표 결정 (가)). 재생이 막히면(서버 판정 빨강 · 플레이어 오류
 * 100 · 101 · 150) 막힐 때 안내 + 저장 잠금. 저장은 관리자 전용 서버 함수 changeEntryVideo 만 한다.
 * 문구 = 지시서 3-1 승인 문구 6개 + 이미 쓰는 승인 글자(lib/lab/videoChange.ts VIDEO_CHANGE_COPY).
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import { showToast } from "@/lib/toast";
import { LoopPlayer } from "@/components/embed/LoopPlayer";
import { parseYouTubeLink } from "@/lib/embed/youtubeUrl";
import { buildThumbnailUrl, resolveLoopRange } from "@/lib/embed/loopRange";
import type { LinkVerdict } from "@/lib/embed/verdict";
import { validateYouTubeLinks } from "@/lib/lab/inspectYouTube";
import { isReasonValid, MAX_REASON_LENGTH, type TakedownRow } from "@/lib/lab/takedown";
import { canSaveVideoChange, VIDEO_CHANGE_COPY as COPY, videoChangeBlock } from "@/lib/lab/videoChange";
import { changeEntryVideo, videoChangeErrorCode } from "@/lib/lab/changeEntryVideo";
import { lab } from "./theme";

/** 주소를 치는 동안 유튜브 확인을 아끼려고 잠깐 기다린다. */
const CHECK_DELAY_MS = 400;

export function VideoChangePanel({
  tournamentId,
  row,
  onBusy,
  onDone,
  onCancel,
}: {
  tournamentId: string;
  row: TakedownRow;
  onBusy: (busy: boolean) => void;
  onDone: () => void;
  onCancel: () => void;
}): JSX.Element {
  const { t } = useT();
  const [url, setUrl] = useState("");
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState(false);
  const [verdict, setVerdict] = useState<LinkVerdict | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [playerError, setPlayerError] = useState<number | null>(null);
  const [serverBlocked, setServerBlocked] = useState(false);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);
  const box = useRef<HTMLDivElement>(null);

  // 줄 안에서 열리므로, 열 때 그 줄 전체가 목록 안에 보이게 한다(목록이 길어 칸이 아래로 가려지지 않게).
  useEffect(() => {
    box.current?.closest("li")?.scrollIntoView({ block: "nearest" });
  }, []);

  const parsed = useMemo(() => parseYouTubeLink(url), [url]);
  const videoId = parsed.ok ? parsed.videoId : "";
  const startSec = parsed.ok ? (parsed.startSec ?? 0) : 0;

  // 주소의 영상이 바뀌면 판정 · 플레이어 오류를 비우고, 잠깐 뒤 편집기 검수기와 같은 판정을 묻는다.
  // 늦게 도착한 앞 주소의 판정은 버린다(요청 번호 비교).
  useEffect(() => {
    setVerdict(null);
    setCheckFailed(false);
    setPlayerError(null);
    setServerBlocked(false);
    if (!videoId || videoId === row.videoId) return;
    const my = ++seq.current;
    const timer = setTimeout(() => {
      validateYouTubeLinks([videoId])
        .then((res) => {
          if (seq.current === my) setVerdict(res.verdicts[0] ?? null);
        })
        .catch((err) => {
          console.warn("[Lab] video change check failed:", err);
          if (seq.current === my) setCheckFailed(true);
        });
    }, CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [videoId, row.videoId]);

  const block = serverBlocked ? "not_playable" : videoChangeBlock({ url, currentVideoId: row.videoId, verdict, playerError });
  const range = resolveLoopRange({ startSec, durationSec: verdict?.durationSec ?? null });
  const showPreview = parsed.ok && verdict?.videoId === videoId && verdict.exists && block !== "not_playable";

  async function save() {
    if (!isReasonValid(reason)) {
      setReasonError(true);
      return;
    }
    setSaving(true);
    onBusy(true);
    try {
      await changeEntryVideo({ tournamentId, contestantId: row.id, url: url.trim(), reason: reason.trim() });
      showToast(t(COPY.done), "success");
      onDone();
    } catch (err) {
      const code = videoChangeErrorCode(err);
      if (code === "not_playable") setServerBlocked(true);
      else if (code === "reason_required") setReasonError(true);
      else {
        console.warn("[Lab] video change failed:", err);
        showToast(t(COPY.saveFail), "error");
      }
    } finally {
      setSaving(false);
      onBusy(false);
    }
  }

  return (
    <div ref={box} data-testid="video-change-panel" style={{ display: "grid", gap: 8 }}>
      <label style={labelStyle}>
        {t(COPY.urlLabel)}
        <input
          data-testid="video-change-url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={saving}
          inputMode="url"
          style={inputStyle(false)}
        />
      </label>
      {block === "bad_url" && (
        <span data-testid="video-change-bad-url" role="alert" style={alertStyle}>
          {t(COPY.badUrl)}
        </span>
      )}
      {block === "not_playable" && (
        <span data-testid="video-change-blocked" role="alert" style={alertStyle}>
          {t(COPY.blocked)}
        </span>
      )}
      {checkFailed && (
        <span data-testid="video-change-check-failed" role="alert" style={alertStyle}>
          {t(COPY.checkFail)}
        </span>
      )}

      {showPreview && verdict && (
        <div data-testid="video-change-preview" style={{ display: "grid", gap: 6 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- 유튜브 썸네일(관리자 창 미리보기) */}
            <img
              data-testid="video-change-thumb"
              src={buildThumbnailUrl(videoId)}
              alt=""
              width={96}
              height={54}
              style={{ objectFit: "cover", borderRadius: "var(--radius-border)", flex: "none" }}
            />
            <span data-testid="video-change-title" style={{ fontSize: 12, color: lab.text, overflow: "hidden", textOverflow: "ellipsis" }}>
              {verdict.title}
            </span>
          </div>
          <div data-testid="video-change-player" data-start={range.startSec} data-end={range.endSec} style={{ width: 320, maxWidth: "100%" }}>
            <LoopPlayer
              videoId={videoId}
              startSec={range.startSec}
              endSec={range.endSec}
              durationSec={verdict.durationSec}
              showSourceChip={false}
              title={row.name}
              onError={(info) => setPlayerError(info.code)}
            />
          </div>
        </div>
      )}

      <label style={labelStyle}>
        {t(COPY.reasonLabel)}
        <input
          data-testid="video-change-reason"
          value={reason}
          maxLength={MAX_REASON_LENGTH}
          onChange={(e) => {
            setReason(e.target.value);
            if (reasonError) setReasonError(false);
          }}
          disabled={saving}
          aria-invalid={reasonError}
          style={inputStyle(reasonError)}
        />
      </label>
      {reasonError && (
        <span data-testid="video-change-reason-error" role="alert" style={alertStyle}>
          {t(COPY.reasonRequired)}
        </span>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <button
          type="button"
          data-testid="video-change-save"
          onClick={save}
          disabled={saving || !canSaveVideoChange(block)}
          style={{
            ...smallButton,
            border: "none",
            background: lab.gold,
            color: lab.bg,
            fontWeight: 700,
            opacity: saving || !canSaveVideoChange(block) ? 0.4 : 1,
            cursor: saving || !canSaveVideoChange(block) ? "not-allowed" : "pointer",
          }}
        >
          {t(COPY.save)}
        </button>
        <button type="button" data-testid="video-change-cancel" onClick={onCancel} disabled={saving} style={smallButton}>
          {t(COPY.cancel)}
        </button>
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = { display: "grid", gap: 4, fontSize: 11, color: lab.textSub };
const alertStyle: React.CSSProperties = { fontSize: 11, color: lab.crimson };
const inputStyle = (error: boolean): React.CSSProperties => ({
  padding: "8px 10px",
  borderRadius: "var(--radius-border)",
  border: `1px solid ${error ? lab.crimson : lab.border}`,
  background: lab.bg,
  color: lab.text,
  fontSize: 12,
  fontFamily: lab.font,
});
export const smallButton: React.CSSProperties = {
  padding: "6px 10px",
  borderRadius: "var(--radius-border)",
  border: `1px solid ${lab.border}`,
  background: "transparent",
  color: lab.textSub,
  fontSize: 12,
  fontFamily: lab.font,
  cursor: "pointer",
  whiteSpace: "nowrap",
};
