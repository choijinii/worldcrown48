/**
 * IMAGE-STAGE-1 통합 (대표 2026-12-21) — 대회 문서와 엔트리 → 이미지 대회 판단 → 매치 무대 · 결승 무대가
 * 정사각형 칸 모양(`data-stage-shape="square"`)으로 그려지는지, 영상 대회는 지금 그대로(`wide`)인지 이어 본다.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SplitStage } from "@/components/arena/SplitStage";
import { FinalStage } from "@/components/arena/FinalStage";
import { isImageTournament } from "@/lib/arena/stageShape";
import type { Contestant } from "@/lib/types/tournament";

const IMG = "https://firebasestorage.googleapis.com/v0/b/b/o/x.jpg?alt=media";
const imageEntry = (i: number): Contestant =>
  ({
    id: `c${i}`,
    tournamentId: "t",
    name: `엔트리${i}`,
    nationality: "KR",
    affiliation: "",
    order: i,
    media: {
      type: "image",
      image: { url: IMG, thumbUrl: IMG, storagePath: "p", origin: "url", width: 600, height: 900, addedAt: 1 },
    },
  }) as unknown as Contestant;
const videoEntry = (i: number): Contestant =>
  ({
    id: `v${i}`,
    tournamentId: "t",
    name: `영상${i}`,
    nationality: "KR",
    affiliation: "",
    order: i,
    media: { type: "embed", embed: { videoId: "dQw4w9WgXcQ" } },
  }) as unknown as Contestant;

const noop = () => {};
function match(entries: Contestant[], tournament: { mediaKind?: "video" | "image" }): string {
  return renderToStaticMarkup(
    createElement(SplitStage, {
      title: "대회",
      left: entries[0],
      right: entries[1],
      loading: false,
      onVote: noop,
      imageStage: isImageTournament(tournament, entries),
    }),
  );
}
function final(entries: Contestant[], tournament: { mediaKind?: "video" | "image" }): string {
  return renderToStaticMarkup(
    createElement(FinalStage, {
      finalists: entries.slice(0, 3),
      loading: false,
      onPick: noop,
      imageStage: isImageTournament(tournament, entries),
    }),
  );
}

describe("이미지 대회 → 정사각형 무대", () => {
  const images = [1, 2, 3].map(imageEntry);
  it("대회 종류가 이미지인 대회 — 매치 · 결승 모두 square, 칸마다 흐린 배경 + 통째로 그림", () => {
    const m = match(images, { mediaKind: "image" });
    expect(m).toContain('data-stage-shape="square"');
    expect(m.match(/data-testid="stage-still"/g)).toHaveLength(2);
    expect(m.match(/data-testid="stage-still-blur"/g)).toHaveLength(2);
    const f = final(images, { mediaKind: "image" });
    expect(f).toContain('data-stage-shape="square"');
    expect(f.match(/data-testid="stage-still"/g)).toHaveLength(3);
  });
  it("대회 종류가 없는 옛 이미지 대회도 엔트리로 판단해 square", () => {
    expect(match(images, {})).toContain('data-stage-shape="square"');
  });
  it("영상 대회는 지금 무대 그대로 — wide, 정지 그림 없음", () => {
    const videos = [1, 2, 3].map(videoEntry);
    const m = match(videos, { mediaKind: "video" });
    expect(m).toContain('data-stage-shape="wide"');
    expect(m).not.toContain("stage-still");
    expect(final(videos, {})).toContain('data-stage-shape="wide"');
  });
});

describe("사진 끝을 부드럽게 (STAGE-EDGE-FADE · 대표 2026-12-29)", () => {
  it("그림 칸은 크기 기준 칸(data-still) · 사진 크기를 알기 전에는 부드럽게 표시 없음(지금 contain 그대로)", () => {
    const images = [1, 2, 3].map(imageEntry);
    const m = match(images, { mediaKind: "image" });
    expect(m.match(/data-still="true"/g)).toHaveLength(2);
    expect(m).not.toContain("data-fade");
    expect(final(images, { mediaKind: "image" }).match(/data-still="true"/g)).toHaveLength(3);
  });
  it("영상 대회 칸에는 data-still · data-fade 가 없다", () => {
    const videos = [1, 2, 3].map(videoEntry);
    const m = match(videos, { mediaKind: "video" });
    expect(m).not.toContain("data-still");
    expect(m).not.toContain("data-fade");
  });
});
