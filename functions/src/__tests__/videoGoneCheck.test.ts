/**
 * ENTRY-VIDEO-1 3-4 — 하루 한 번 사라진 영상 알림(순수).
 *
 * 잡으려는 사고: 1위 엔트리 영상이 사라졌는데 주간 검사(월요일)까지 아무도 모르는 것.
 * 지키는 것: 알리기만 한다(엔트리를 바꾸거나 내리지 않음) · 같은 영상은 한 번만 · 유튜브가 잠깐 아플 때(5xx · 429)는 알리지 않는다.
 */
import { describe, expect, it, vi } from "vitest";
import {
  VIDEO_GONE_ALERT_TYPE,
  classifyOembed,
  goneAlertId,
  pickGoneCheckTargets,
  runGoneCheck,
} from "../core/videoGoneCheck";

const NOW = 1_797_340_000_000;
const DAY = 86_400_000;
const embed = (videoId: string) => ({ type: "embed", embed: { videoId, start: 0, end: 15 } });

const tournaments = [
  { id: "live", data: { status: "active", mediaKind: "video", tournamentDeadline: NOW + DAY, title: "댄스 크루" } },
  { id: "old", data: { status: "active", tournamentDeadline: NOW + DAY, title: "옛 대회(종류 칸 없음)" } },
  { id: "ended", data: { status: "active", mediaKind: "video", tournamentDeadline: NOW - DAY, title: "마감" } },
  { id: "img", data: { status: "active", mediaKind: "image", tournamentDeadline: NOW + DAY, title: "그림" } },
  { id: "hidden", data: { status: "hidden", mediaKind: "video", tournamentDeadline: NOW + DAY, title: "숨김" } },
  { id: "e2e", data: { status: "active", mediaKind: "video", tournamentDeadline: NOW + DAY, title: "시험", e2e: true } },
];
const contestants: Record<string, { id: string; data: Record<string, unknown> }[]> = {
  live: [
    { id: "c1", data: { name: "Wolf'Lo", media: embed("QfxdhrQCYtA") } },
    { id: "c2", data: { name: "BEBE", media: embed("9bZkp7q19f0") } },
    { id: "c3", data: { name: "내림", media: { type: "embed", takedown: { at: 1 } } } },
    { id: "c4", data: { name: "영상 없음" } },
  ],
  old: [{ id: "o1", data: { name: "옛", media: embed("dQw4w9WgXcQ") } }],
  ended: [{ id: "e1", data: { name: "마감", media: embed("aaaaaaaaaaa") } }],
  img: [{ id: "i1", data: { name: "그림", media: { type: "image", image: { url: "x" } } } }],
  hidden: [{ id: "h1", data: { name: "숨김", media: embed("bbbbbbbbbbb") } }],
  e2e: [{ id: "t1", data: { name: "시험", media: embed("ccccccccccc") } }],
};

describe("pickGoneCheckTargets — 진행 중인 영상 대회의 엔트리 영상만", () => {
  it("마감 · 이미지 · 숨김 · 시험 대회 · 내린 엔트리 · 영상 없는 칸은 뺀다", () => {
    expect(pickGoneCheckTargets(tournaments, contestants, NOW)).toEqual([
      { tournamentId: "live", tournamentTitle: "댄스 크루", contestantId: "c1", name: "Wolf'Lo", videoId: "QfxdhrQCYtA" },
      { tournamentId: "live", tournamentTitle: "댄스 크루", contestantId: "c2", name: "BEBE", videoId: "9bZkp7q19f0" },
      { tournamentId: "old", tournamentTitle: "옛 대회(종류 칸 없음)", contestantId: "o1", name: "옛", videoId: "dQw4w9WgXcQ" },
    ]);
  });
});

describe("classifyOembed — 유튜브 공개 확인 주소의 답", () => {
  it("200 = 살아 있음 · 401 · 403 · 404 = 사라짐 · 그 밖 = 모름(알리지 않음)", () => {
    expect(classifyOembed(200)).toBe("alive");
    for (const s of [401, 403, 404]) expect(classifyOembed(s)).toBe("gone");
    for (const s of [0, 400, 429, 500, 503]) expect(classifyOembed(s)).toBe("unknown");
  });
});

describe("runGoneCheck — 알리기만 · 한 번만", () => {
  const targets = pickGoneCheckTargets(tournaments, contestants, NOW);

  it("사라진 영상마다 알림 하나(엔트리 + 영상 번호로 중복 막기) · 숫자를 돌려준다", async () => {
    const status = vi.fn(async (videoId: string) => (videoId === "QfxdhrQCYtA" ? 404 : videoId === "dQw4w9WgXcQ" ? 503 : 200));
    const created: { id: string; doc: Record<string, unknown> }[] = [];
    const create = vi.fn(async (id: string, doc: Record<string, unknown>) => {
      created.push({ id, doc });
      return true;
    });
    const res = await runGoneCheck(targets, { oembedStatus: status, createAlertOnce: create, nowMs: NOW });
    expect(status).toHaveBeenCalledTimes(3);
    expect(res).toEqual({ checked: 3, gone: 1, unknown: 1, newAlerts: 1 });
    expect(created).toEqual([
      {
        id: goneAlertId("c1", "QfxdhrQCYtA"),
        doc: {
          type: VIDEO_GONE_ALERT_TYPE,
          tournamentId: "live",
          contestantId: "c1",
          videoId: "QfxdhrQCYtA",
          // 제목(대회 이름 · 엔트리 이름)은 화면이 tournamentTitle · entryName 으로 만든다 — 설명 줄은 영상 번호만
          tournamentTitle: "댄스 크루",
          entryName: "Wolf'Lo",
          detail: "QfxdhrQCYtA",
          resolved: false,
          severity: "high",
          checkedAtMs: NOW,
        },
      },
    ]);
  });

  it("이미 알린 영상이면 새 알림 수에 넣지 않는다", async () => {
    const res = await runGoneCheck(targets, {
      oembedStatus: async () => 404,
      createAlertOnce: async () => false,
      nowMs: NOW,
    });
    expect(res).toEqual({ checked: 3, gone: 3, unknown: 0, newAlerts: 0 });
  });

  it("한 영상 확인이 던져도(네트워크) 나머지는 계속 · 모름으로 센다", async () => {
    const res = await runGoneCheck(targets, {
      oembedStatus: async (id) => {
        if (id === "9bZkp7q19f0") throw new Error("socket hang up");
        return 200;
      },
      createAlertOnce: async () => true,
      nowMs: NOW,
    });
    expect(res).toEqual({ checked: 3, gone: 0, unknown: 1, newAlerts: 0 });
  });

  it("알림 id = 엔트리 + 영상 번호(같은 엔트리가 새 영상으로 바뀐 뒤 다시 사라지면 새 알림)", () => {
    expect(goneAlertId("c1", "QfxdhrQCYtA")).toBe("video_gone_c1_QfxdhrQCYtA");
    expect(goneAlertId("c1", "5TwNQx-2SuA")).not.toBe(goneAlertId("c1", "QfxdhrQCYtA"));
  });
});
