/**
 * 매치 무대의 칸 — 영상 상자(StageBox)와 이름 버튼(StageNameButton) (YT-FIX-1 · 원장 D-76).
 *
 * 보기와 고르기를 다른 자리로 나눈다. 플레이어 안 클릭은 유튜브만 받고 IFrame API 는 클릭 신호를
 * 주지 않으므로, 클릭을 가로채지 않는 "영상 눌러 선택"은 불가능하다(정책 III.I.4 · III.I.21).
 *
 *   · StageBox — 16:9 상자. 플레이어를 자르지 않고, 위에 아무것도 겹치지 않고, 버튼 안에 넣지 않는다.
 *     STAGE-FIX-1(대표 2026-12-11): 무대 플레이어는 소리를 켠다 — 팬이 페이지를 한 번이라도 누른 뒤에만.
 *     재생 칸 하나만 플레이어라 소리 나는 플레이어도 하나뿐이고, 포커스가 옮겨 가면 앞 플레이어는 사라진다.
 *     포스터는 재생이 시작되면 0.25초 동안 사라진 뒤 DOM 에서 걷어 낸다. 플레이어에는 opacity ·
 *     filter · transform 을 걸지 않는다.
 *   · StageNameButton — 칸 아래 이름 · 국적 · 소속. 한 번 누르면 확정. "확인 중"·실패 한 줄은 버튼 아래.
 *
 * 선택 엔진(onVote · voteStore · roundProgress)은 모른다. 데이터 층 호출 없음 (R1 · R6).
 */
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Contestant } from "@/lib/types/tournament";
import { contestantAffiliation } from "@/lib/types/tournament";
import { displayRegion } from "@/lib/i18n/regionName";
import { useT } from "@/lib/i18n/useT";
import { localizedName } from "@/lib/contestantName";
import { posterSources, resolveStageImage, resolveStageMedia } from "@/lib/media/stageCrop";
import { isFanMuted, setFanMuted } from "@/lib/arena/stageSound";
import { stillFadeSides } from "@/lib/arena/stageEdgeFade";
import type { StageBox as StageBoxSize } from "@/lib/arena/stageLayout";
import type { StagePointer, StageSideKey } from "@/lib/arena/stageState";
import { LoopPlayer } from "@/components/embed/LoopPlayer";
import styles from "./stage.module.css";

type SideContestant = Pick<
  Contestant,
  "id" | "name" | "nameI18n" | "nationality" | "affiliation" | "position" | "media"
>;

/**
 * 포스터는 이 화면의 LCP 다 — 글꼴보다 먼저 받게 한다.
 *
 * Next 가 번들한 React 는 camelCase `fetchPriority` 를 알고 소문자 속성으로 내보낸다.
 * 소문자로 넘기면 개발 빌드에서 "Invalid DOM property" 경고가 콘솔 에러로 찍힌다
 * (2026-09-21 프리플라이트 실측 — 운영 빌드에서는 경고가 제거돼 스모크 때 보이지 않았다).
 * @types/react 18.3 에는 아직 이 prop 이 없어 타입만 넓혀 넘긴다.
 */
const HIGH_PRIORITY = { fetchPriority: "high" } as unknown as Record<string, string>;

/**
 * 이름 버튼의 시험용 이름표. 매치는 왼쪽·오른쪽 둘, 결승은 가운데(M)가 하나 더 있다(D-06).
 */
const SIDE_TESTID: Record<StageSideKey, string> = {
  L: "vote-left",
  M: "vote-mid",
  R: "vote-right",
};

/** 유튜브가 "그런 썸네일 없음" 대신 돌려주는 회색 자리표시 그림의 폭. */
const YT_PLACEHOLDER_WIDTH = 120;

/** 포스터가 사라지는 시간 — CSS `.poster` transition 과 같은 값. */
const POSTER_FADE_MS = 250;

function asPointer(type: string | undefined): StagePointer {
  return type === "touch" || type === "pen" ? type : "mouse";
}

interface StageBoxProps {
  contestant: SideContestant;
  side: StageSideKey;
  size: StageBoxSize | null;
  /** 이 칸이 재생된다 — 포커스·확정. */
  armed: boolean;
  /** 옆칸이 커져 있거나 확정됐다 — 채도만 낮춘다. 재생 중인 칸에는 걸리지 않는다. */
  dimmed: boolean;
  onEnter: (side: StageSideKey, pointer: StagePointer) => void;
  onLeave: (side: StageSideKey, pointer: StagePointer) => void;
  onTap: (side: StageSideKey) => void;
  /** STAGE-FIX-1 — 이 판을 가리키는 이름. 팬이 소리를 끄면 이 판 동안 무음을 지킨다. */
  soundKey?: string | null;
}

export function StageBox({
  contestant,
  side,
  size,
  armed,
  dimmed,
  onEnter,
  onLeave,
  onTap,
  soundKey = null,
}: StageBoxProps): JSX.Element {
  const { lang } = useT();
  const media = resolveStageMedia(contestant.media);
  // IMAGE-1 (D-77) — 영상이 없는 그림 엔트리는 정지 그림. 재생기는 만들지 않는다.
  const still = media ? null : resolveStageImage(contestant.media);
  const sources = media ? posterSources(media.videoId, media.orientation) : [];
  const [sourceIndex, setSourceIndex] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [posterGone, setPosterGone] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  // STAGE-EDGE-FADE (대표 2026-12-29) — 실제로 받은 그림 크기. 알아야 맞닿는 쪽 끝(세로 = 좌우 · 가로 = 위아래)을 정한다.
  // 그림 주소와 함께 적어 두어, 다음 매치로 그림이 바뀌면 새 그림이 올 때까지 옛 크기를 쓰지 않는다.
  const [loadedStill, setLoadedStill] = useState<{ url: string; w: number; h: number } | null>(null);
  const readStillSize = (img: HTMLImageElement | null) => {
    if (!img || !img.complete || !(img.naturalWidth > 0)) return;
    const url = img.getAttribute("src") ?? "";
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    setLoadedStill((prev) => (prev && prev.url === url && prev.w === w && prev.h === h ? prev : { url, w, h }));
  };
  const stillSize = still && loadedStill && loadedStill.url === still.url ? loadedStill : null;
  const fade = stillSize ? stillFadeSides(stillSize.w, stillSize.h) : "none";

  // 다음 매치로 넘어가 참가자가 바뀌면 포스터·재생 상태를 새로 시작한다.
  useEffect(() => {
    setSourceIndex(0);
    setVideoFailed(false);
  }, [contestant.id]);

  const playing = armed && Boolean(media) && !videoFailed;
  useEffect(() => {
    if (!playing) {
      setVideoReady(false);
      setPosterGone(false);
    }
  }, [playing]);

  // 재생이 시작되면 포스터가 사라지고, 다 사라지면 DOM 에서 걷어 낸다 — 플레이어 위에 아무것도 남지 않는다.
  useEffect(() => {
    if (!videoReady) return;
    const timer = setTimeout(() => setPosterGone(true), POSTER_FADE_MS);
    return () => clearTimeout(timer);
  }, [videoReady]);

  const posterSrc = sources[sourceIndex];
  const name = localizedName(contestant, lang);
  const initial = name.charAt(0).toUpperCase() || "?";

  return (
    <div
      className={styles.box}
      data-side={side}
      data-dimmed={dimmed}
      data-testid={`stage-box-${side}`}
      style={size ? { width: size.w, height: size.h } : undefined}
      onPointerEnter={(e) => onEnter(side, asPointer(e.pointerType))}
      onPointerLeave={(e) => onLeave(side, asPointer(e.pointerType))}
      onClick={(e) => {
        // 마우스는 호버로 이미 재생 중이다. 터치 노트북도 손가락 탭은 여기로 온다.
        if ((e.nativeEvent as PointerEvent).pointerType !== "mouse") onTap(side);
      }}
    >
      {playing && media ? (
        <div className={styles.video} data-testid="stage-player">
          <LoopPlayer
            fill
            sound
            fanMuted={isFanMuted(soundKey)}
            onFanMuteChange={(muted) => setFanMuted(soundKey, muted)}
            showSourceChip={false}
            videoId={media.videoId}
            startSec={media.startSec}
            endSec={media.endSec}
            title={name}
            onPlaying={() => setVideoReady(true)}
            onError={() => setVideoFailed(true)}
          />
        </div>
      ) : null}
      {posterGone ? null : (
        <div
          className={styles.poster}
          data-portrait={media?.orientation === "portrait"}
          data-ready={videoReady}
          data-still={still ? "true" : undefined}
          data-testid="stage-poster"
        >
          {still ? (
            // IMAGE-STAGE-1 (대표 2026-12-21) — 사진을 자르지 않는다. 앞 그림은 통째로(contain), 남는 빈 곳은
            // 뒤에 깐 같은 사진(흐림)이 채운다. 세로 사진은 높이에 맞고 좌우, 가로 사진은 너비에 맞고 위아래가 빈다.
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={still.url} alt="" aria-hidden="true" className={styles.stillBlur} data-testid="stage-still-blur" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={still.url}
                alt=""
                className={styles.stillFit}
                data-testid="stage-still"
                // STAGE-EDGE-FADE — 흐린 배경과 맞닿는 두 끝만 칸 너비의 6% 에 걸쳐 투명하게(stage.module.css).
                data-fade={fade === "none" ? undefined : fade}
                style={
                  fade === "none" || !stillSize
                    ? undefined
                    : ({ "--still-ratio": String(stillSize.w / stillSize.h) } as CSSProperties)
                }
                ref={readStillSize}
                onLoad={(e) => readStillSize(e.currentTarget)}
                {...HIGH_PRIORITY}
              />
            </>
          ) : posterSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={posterSrc}
              alt=""
              {...HIGH_PRIORITY}
              onError={() => setSourceIndex((i) => i + 1)}
              onLoad={(e) => {
                // 없는 해상도를 요청하면 404 대신 120×90 회색 그림이 올 때가 있다.
                if (
                  e.currentTarget.naturalWidth <= YT_PLACEHOLDER_WIDTH &&
                  sourceIndex < sources.length - 1
                ) {
                  setSourceIndex((i) => i + 1);
                }
              }}
            />
          ) : (
            <span className={styles.initial} aria-hidden="true">
              {initial}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

interface StageNameButtonProps {
  contestant: SideContestant;
  side: StageSideKey;
  /** 시안: 데스크톱은 버튼 폭이 상자 폭을 따라간다. 휴대폰은 칸마다 같다(undefined). */
  width?: number;
  focused: boolean;
  dimmed: boolean;
  confirmed: boolean;
  /** 서버 응답을 기다리는 중 — 버튼 아래 작은 표시. */
  waiting?: boolean;
  /** 선택이 실패했을 때 버튼 아래 뜨는 한 줄 (기존 오류 키 문구). */
  errorNote?: string | null;
  locked: boolean;
  onEnter: (side: StageSideKey, pointer: StagePointer) => void;
  onLeave: (side: StageSideKey, pointer: StagePointer) => void;
  onPress: (side: StageSideKey) => void;
}

export function StageNameButton({
  contestant,
  side,
  width,
  focused,
  dimmed,
  confirmed,
  waiting = false,
  errorNote = null,
  locked,
  onEnter,
  onLeave,
  onPress,
}: StageNameButtonProps): JSX.Element {
  const { t, lang } = useT();
  const meta = [displayRegion(contestant.nationality, lang), contestantAffiliation(contestant)]
    .filter(Boolean)
    .join(" · ");
  // IMAGE-1 (D-77) — 그림 엔트리의 출처는 도메인 글자만. 누르는 링크는 없다. 파일 올리기는 출처 없음.
  const sourceHost = resolveStageImage(contestant.media)?.sourceHost ?? "";

  return (
    <div className={styles.nameCell} style={width ? { width } : undefined}>
      <button
        type="button"
        className={styles.nameButton}
        data-side={side}
        data-focused={focused}
        data-dimmed={dimmed}
        data-confirmed={confirmed}
        data-testid={SIDE_TESTID[side]}
        aria-disabled={locked}
        // 키보드로 온 팬도 무엇이 재생되는지 먼저 본다 — 영상 상자는 초점을 받지 않는다.
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) onEnter(side, "mouse");
        }}
        onBlur={() => onLeave(side, "mouse")}
        onClick={() => onPress(side)}
      >
        <span className={styles.bandName} data-testid="stage-name">
          {localizedName(contestant, lang)}
        </span>
        {meta ? <span className={styles.bandMeta}>{meta}</span> : null}
      </button>
      {sourceHost ? (
        <span className={styles.source} data-testid="stage-source">
          {t("arena.stage.source", { 도메인: sourceHost, domain: sourceHost, dominio: sourceHost })}
        </span>
      ) : null}
      {waiting ? (
        <span className={styles.waiting} data-testid="confirm-waiting">
          <span className={styles.spinner} aria-hidden="true" />
          {t("arena.confirm.waiting")}
        </span>
      ) : null}
      {errorNote ? (
        <span className={styles.errorNote} data-testid="confirm-error" role="status">
          {errorNote}
        </span>
      ) : null}
    </div>
  );
}
