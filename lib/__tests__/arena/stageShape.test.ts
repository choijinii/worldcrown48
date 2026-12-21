/**
 * IMAGE-STAGE-1 — 이미지 대회 판단 · 휴대폰 세로 배치(A=side · B=stack) 고르기.
 */
import { describe, expect, it } from "vitest";
import { isImageTournament, pickPortraitArrange } from "@/lib/arena/stageShape";
import { IMAGE_PORTRAIT_ARRANGE } from "@/lib/arena/stageLayout";
import type { ContestantMedia } from "@/lib/media/mediaSlot";

const img: ContestantMedia = {
  type: "image",
  image: { url: "u", thumbUrl: "u", storagePath: "p", origin: "url", width: 600, height: 900, addedAt: 1 },
} as ContestantMedia;
const vid = { type: "embed", embed: { provider: "youtube", videoId: "abcdefghijk" } } as unknown as ContestantMedia;

describe("isImageTournament", () => {
  it("대회 문서의 대회 종류(mediaKind)가 먼저다", () => {
    expect(isImageTournament({ mediaKind: "image" }, [])).toBe(true);
    expect(isImageTournament({ mediaKind: "video" }, [{ media: img }])).toBe(false);
  });
  it("종류가 없는 옛 대회 — 그림 엔트리만 있으면 이미지 대회", () => {
    expect(isImageTournament({}, [{ media: img }, { media: img }, {}])).toBe(true);
  });
  it("종류가 없는 옛 대회 — 영상 엔트리가 하나라도 있으면 영상 대회", () => {
    expect(isImageTournament({}, [{ media: img }, { media: vid }])).toBe(false);
    expect(isImageTournament(null, [{ media: vid }])).toBe(false);
  });
  it("엔트리에 그림도 영상도 없으면 영상 대회(지금 무대)", () => {
    expect(isImageTournament({}, [{}, {}])).toBe(false);
  });
  it("내려진 그림 엔트리도 그림 엔트리로 센다 — 내려도 칸 모양은 그대로", () => {
    const down = { ...img, takenDown: { at: 1, reason: "r" } } as unknown as ContestantMedia;
    expect(isImageTournament({}, [{ media: down }])).toBe(true);
  });
});

describe("pickPortraitArrange — 기본 A(side) · 주소 ?imgStage= 로 비교", () => {
  it("기본값은 상수 IMAGE_PORTRAIT_ARRANGE = side", () => {
    expect(IMAGE_PORTRAIT_ARRANGE).toBe("side");
    expect(pickPortraitArrange(null)).toBe("side");
    expect(pickPortraitArrange("")).toBe("side");
  });
  it("?imgStage=stack 은 B안 · side 는 A안 · 그 밖의 값은 무시", () => {
    expect(pickPortraitArrange("?lang=ko&imgStage=stack")).toBe("stack");
    expect(pickPortraitArrange("?imgStage=side")).toBe("side");
    expect(pickPortraitArrange("?imgStage=xx")).toBe("side");
  });
});
