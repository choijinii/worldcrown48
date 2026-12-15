/**
 * ENTRY-VIDEO-1 — 엔트리 영상만 바꾸기 저장 + 크라운 카드 다시 굽기 + 규칙 · 에뮬레이터 통합.
 *
 * changeEntryVideo 콜러블이 부르는 entryVideoChangeStore 를 진짜 Firestore(에뮬레이터)에 대고 돌린다.
 * 지키는 것:
 *   · 한 번에: 엔트리 media.embed · 기록 entry_video_changes · 대회 신호 · 차트 캐시 그 줄 videoId
 *   · 선택 기록(votes) · 누적 집계(ranking_accum) · 캐시 줄의 등수 · 점수 · 세 비율 · 이름 · 칸 번호는 그대로
 *   · 거절이면 아무 문서도 바뀌지 않는다(반쪽 상태 없음)
 *   · 그 엔트리가 Champion 인 카드만 새 사진으로 다시 굽는다 · 카드의 주인 · 일련번호 그대로
 *   · 규칙: 기록은 관리자만 읽고 아무도 쓰지 않는다
 *
 * Emulator-backed: run via `npm run test:rules`.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc as clientDoc, getDoc, setDoc } from "firebase/firestore";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { Timestamp, getFirestore, type Firestore } from "firebase-admin/firestore";
import {
  EntryVideoChangeError,
  VIDEO_CHANGE_COLLECTION,
  changeEntryVideo,
  rebakeVideoChangePage,
  type VideoChangeDeps,
} from "../../functions/src/core/entryVideoChangeStore";
import type { RebakeDeps } from "../../functions/src/core/entryTakedownStore";
import { ENTRY_VIDEO_CHANGE_ERROR_CODES as CODES } from "../../functions/src/core/entryVideoChange";
import type { LinkVerdict } from "../../functions/src/_embed/verdict";

const PROJECT_ID = "wc48-rules-entry-video-change";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";

const OPERATOR = "operatorUid";
const ADMIN = "adminUid";
const T = "vidT";
const IMG_T = "imgT";
const OLD_ID = "QfxdhrQCYtA";
const NEW_ID = "5TwNQx-2SuA";
const NEW_ID_2 = "WCjMqgqZ-nY";
const NOW = 1_797_340_000_000;

let testEnv: RulesTestEnvironment;
let adminApp: App;
let db: Firestore;
let verified: string[] = [];
let rendered: { name: string; videoId: string }[] = [];
let saved: string[] = [];

const verdict = (id: string, over: Partial<LinkVerdict> = {}): LinkVerdict => ({
  videoId: id,
  exists: true,
  embeddable: true,
  regionBlockedIn: [],
  regionAllowedOnly: [],
  ageRestricted: false,
  isLive: false,
  durationSec: 179,
  title: "t",
  channelTitle: "c",
  thumbnailUrl: "",
  status: "pass",
  reasons: [],
  ...over,
});
let nextVerdict: (id: string) => LinkVerdict = (id) => verdict(id);

const deps = (nowMs = NOW): VideoChangeDeps => ({
  nowMs,
  timestamp: (ms) => Timestamp.fromMillis(ms),
  verify: async (id) => {
    verified.push(id);
    return nextVerdict(id);
  },
});
const rebakeDeps = (): RebakeDeps => ({
  nowMs: () => NOW + 1000,
  timestamp: (ms) => Timestamp.fromMillis(ms),
  render: async ({ contestant }) => {
    const m = contestant.media as { embed?: { videoId?: string } };
    rendered.push({ name: String(contestant.name), videoId: m.embed?.videoId ?? "" });
    return Buffer.from("png");
  },
  saveCard: async (path) => {
    saved.push(path);
  },
});

const C0 = `${T}c0`;
const C1 = `${T}c1`;
const oldEmbed = {
  videoId: OLD_ID,
  start: 60,
  end: 75,
  sourceUrl: `https://www.youtube.com/watch?v=${OLD_ID}&t=60s`,
  status: { embeddable: true, status: "warn", reasons: ["region-blocked"], checkedAt: 1 },
};
const ROW0 = {
  rank: 1,
  contestantId: C0,
  name: "Wolf'Lo",
  nameI18n: { ko: "Wolf'Lo", en: "Wolf'Lo", es: "Wolf'Lo" },
  videoId: OLD_ID,
  crownScore: 391,
  placementRate: 0.29130434782608694,
  winRate: 0.17391304347826086,
  shareRate: 0.7397260273972602,
};
const ROW1 = { rank: 2, contestantId: C1, name: "BEBE", videoId: "9bZkp7q19f0", crownScore: 300, placementRate: 0.2, winRate: 0.1, shareRate: 0.5 };

async function seed() {
  await db.doc(`tournaments/${T}`).set({ title: "댄스 크루", hostUid: OPERATOR, status: "active", mediaKind: "video", mediaTakedownAt: 5 });
  await db.doc(`tournaments/${IMG_T}`).set({ title: "그림", hostUid: OPERATOR, status: "active", mediaKind: "image" });
  await db.doc(`contestants/${C0}`).set({ tournamentId: T, hostUid: OPERATOR, name: "Wolf'Lo", order: 35, media: { type: "embed", embed: oldEmbed } });
  await db.doc(`contestants/${C1}`).set({
    tournamentId: T,
    hostUid: OPERATOR,
    name: "BEBE",
    order: 1,
    media: { type: "embed", embed: { videoId: "9bZkp7q19f0", start: 0, end: 15, sourceUrl: "" } },
  });
  await db.doc(`contestants/${IMG_T}c0`).set({ tournamentId: IMG_T, hostUid: OPERATOR, name: "그림", order: 1, media: { type: "image", image: { url: "x" } } });
  await db.doc(`ranking_cache/${T}`).set({ tournamentId: T, rankings: [ROW0, ROW1], runsTotal: 230, generationSequence: 7 });
  await db.doc(`ranking_accum/${T}`).set({ tournamentId: T, entries: { [C0]: { wins: 40 }, [C1]: { wins: 30 } } });
  await db.doc("votes/v1").set({ tournamentId: T, winnerId: C0, loserId: C1 });
  const card = (id: string, voter: string, champ: string, runIndex = 1) =>
    db.doc(`crown_cards/${id}`).set({
      voterUid: voter,
      tournamentId: T,
      runIndex,
      championContestantId: champ,
      serialLabel: `No. 26-${id}`,
      imageUrl: `https://firebasestorage.googleapis.com/v0/b/b/o/${encodeURIComponent(`crown-cards/${T}/${id}.png`)}?alt=media`,
      format: "link",
    });
  await card("fanA", "fanA", C0);
  await card("fanA_r2", "fanA", C0, 2);
  await card("fanB", "fanB", C1);
}

const input = (over: Record<string, unknown> = {}) => ({
  tournamentId: T,
  contestantId: C0,
  url: `https://www.youtube.com/watch?v=${NEW_ID}&t=60s`,
  reason: "올린 계정이 닫혀 영상이 사라짐",
  byUid: ADMIN,
  ...over,
});

async function snapshotUntouched() {
  return {
    c1: (await db.doc(`contestants/${C1}`).get()).data(),
    accum: (await db.doc(`ranking_accum/${T}`).get()).data(),
    vote: (await db.doc("votes/v1").get()).data(),
    cardOwner: (await db.doc("crown_cards/fanA").get()).get("voterUid"),
    cardSerial: (await db.doc("crown_cards/fanA").get()).get("serialLabel"),
    fanB: (await db.doc("crown_cards/fanB").get()).data(),
  };
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
  adminApp = initializeApp({ projectId: PROJECT_ID }, "entry-video-change-test");
  db = getFirestore(adminApp);
});
afterAll(async () => {
  await testEnv?.cleanup();
  if (adminApp) await deleteApp(adminApp);
});
beforeEach(async () => {
  await testEnv.clearFirestore();
  verified = [];
  rendered = [];
  saved = [];
  nextVerdict = (id) => verdict(id);
  await seed();
});

describe("영상만 바꾸기 — 한 번에 쓰기", () => {
  it("엔트리 embed · 기록 · 대회 신호 · 캐시 그 줄 videoId — 나머지는 그대로", async () => {
    const before = await snapshotUntouched();
    const res = await changeEntryVideo(db, deps(), input());
    expect(res.cards).toBe(2);
    expect(verified).toEqual([NEW_ID]);

    const c = (await db.doc(`contestants/${C0}`).get()).data()!;
    expect(c.name).toBe("Wolf'Lo");
    expect(c.order).toBe(35);
    expect(c.media).toEqual({
      type: "embed",
      embed: {
        videoId: NEW_ID,
        start: 60,
        end: 75,
        sourceUrl: `https://www.youtube.com/watch?v=${NEW_ID}&t=60s`,
        status: { embeddable: true, status: "pass", reasons: [], checkedAt: NOW },
      },
    });

    const r = (await db.doc(`${VIDEO_CHANGE_COLLECTION}/${res.changeId}`).get()).data()!;
    expect(r).toMatchObject({
      tournamentId: T,
      contestantId: C0,
      name: "Wolf'Lo",
      oldVideoId: OLD_ID,
      newVideoId: NEW_ID,
      start: 60,
      end: 75,
      reason: "올린 계정이 닫혀 영상이 사라짐",
      byUid: ADMIN,
      rebake: { total: 2, done: 0, cursor: null, finishedAt: null },
    });
    expect((r.at as Timestamp).toMillis()).toBe(NOW);
    expect((await db.doc(`tournaments/${T}`).get()).get("mediaTakedownAt")).toBe(NOW);

    const cache = (await db.doc(`ranking_cache/${T}`).get()).data()!;
    expect(cache.rankings).toEqual([{ ...ROW0, videoId: NEW_ID }, ROW1]);
    expect(cache.runsTotal).toBe(230);
    expect(cache.generationSequence).toBe(7);

    expect(await snapshotUntouched()).toEqual(before);
  });

  it("이미지가 함께 실린 엔트리는 그림을 남기고 embed 만 바꾼다", async () => {
    await db.doc(`contestants/${C0}`).update({ "media.image": { url: "https://x/1.jpg" } });
    await changeEntryVideo(db, deps(), input());
    const m = (await db.doc(`contestants/${C0}`).get()).get("media");
    expect(m.image).toEqual({ url: "https://x/1.jpg" });
    expect(m.embed.videoId).toBe(NEW_ID);
  });

  it("캐시에 그 줄이 없어도(점수 없음) 나머지는 성공 · 캐시는 그대로", async () => {
    await db.doc(`ranking_cache/${T}`).set({ tournamentId: T, rankings: [ROW1] });
    await changeEntryVideo(db, deps(), input());
    expect((await db.doc(`ranking_cache/${T}`).get()).get("rankings")).toEqual([ROW1]);
    expect((await db.doc(`contestants/${C0}`).get()).get("media.embed.videoId")).toBe(NEW_ID);
  });

  it("캐시 문서가 아예 없어도 성공 · 캐시를 새로 만들지 않는다", async () => {
    await db.doc(`ranking_cache/${T}`).delete();
    await changeEntryVideo(db, deps(), input());
    expect((await db.doc(`ranking_cache/${T}`).get()).exists).toBe(false);
  });

  it("두 번 바꾸면 기록 2건 · 두 번째의 옛 번호 = 첫 번째의 새 번호", async () => {
    await changeEntryVideo(db, deps(), input());
    const second = await changeEntryVideo(db, deps(NOW + 10), input({ url: `https://youtu.be/${NEW_ID_2}` }));
    const r2 = (await db.doc(`${VIDEO_CHANGE_COLLECTION}/${second.changeId}`).get()).data()!;
    expect([r2.oldVideoId, r2.newVideoId, r2.start, r2.end]).toEqual([NEW_ID, NEW_ID_2, 0, 15]);
    expect((await db.collection(VIDEO_CHANGE_COLLECTION).get()).size).toBe(2);
    expect(((await db.doc(`ranking_cache/${T}`).get()).get("rankings") as { videoId: string }[])[0].videoId).toBe(NEW_ID_2);
  });
});

describe("거절이면 아무것도 바뀌지 않는다", () => {
  async function expectNothingChanged() {
    expect((await db.doc(`contestants/${C0}`).get()).get("media")).toEqual({ type: "embed", embed: oldEmbed });
    expect((await db.collection(VIDEO_CHANGE_COLLECTION).get()).size).toBe(0);
    expect((await db.doc(`tournaments/${T}`).get()).get("mediaTakedownAt")).toBe(5);
    expect((await db.doc(`ranking_cache/${T}`).get()).get("rankings")).toEqual([ROW0, ROW1]);
  }

  it.each([
    ["재생이 막힌 영상", () => { nextVerdict = (id) => verdict(id, { status: "blocked", embeddable: false, reasons: ["not-embeddable"] }); }, {}, CODES.NOT_PLAYABLE],
    ["없는 영상", () => { nextVerdict = (id) => verdict(id, { exists: false, status: "blocked", reasons: ["not-found"] }); }, {}, CODES.NOT_PLAYABLE],
    ["유튜브가 아닌 주소", () => {}, { url: "https://vimeo.com/76979871" }, CODES.BAD_URL],
    ["사유 없음", () => {}, { reason: " " }, CODES.REASON_REQUIRED],
    ["같은 영상", () => {}, { url: `https://www.youtube.com/watch?v=${OLD_ID}` }, CODES.SAME_VIDEO],
    ["없는 엔트리", () => {}, { contestantId: "nope" }, CODES.NOT_FOUND],
  ])("%s", async (_label, arrange, over, code) => {
    arrange();
    await expect(changeEntryVideo(db, deps(), input(over))).rejects.toMatchObject({ code });
    await expectNothingChanged();
  });

  it("유튜브가 아닌 주소는 유튜브 확인(할당량)을 쓰지 않는다", async () => {
    await expect(changeEntryVideo(db, deps(), input({ url: "https://vimeo.com/1" }))).rejects.toBeInstanceOf(EntryVideoChangeError);
    expect(verified).toEqual([]);
  });

  it("내린 엔트리 · 이미지 대회는 거절", async () => {
    await db.doc(`contestants/${C1}`).set({ tournamentId: T, name: "BEBE", order: 1, media: { type: "embed", takedown: { at: 1 } } });
    await expect(changeEntryVideo(db, deps(), input({ contestantId: C1 }))).rejects.toMatchObject({ code: CODES.TAKEN_DOWN });
    await expect(changeEntryVideo(db, deps(), input({ tournamentId: IMG_T, contestantId: `${IMG_T}c0` }))).rejects.toMatchObject({
      code: CODES.IMAGE_TOURNAMENT,
    });
    expect((await db.collection(VIDEO_CHANGE_COLLECTION).get()).size).toBe(0);
  });
});

describe("크라운 카드 다시 굽기 — 새 영상 사진으로", () => {
  it("그 엔트리가 Champion 인 카드만 · 새 번호로 구움 · 주소 끝 &v= · 주인 · 일련번호 그대로", async () => {
    const { changeId, cards } = await changeEntryVideo(db, deps(), input());
    let page = await rebakeVideoChangePage(db, rebakeDeps(), changeId, 1);
    expect(page).toEqual({ processed: 1, finished: false });
    page = await rebakeVideoChangePage(db, rebakeDeps(), changeId, 1);
    expect(page).toEqual({ processed: 1, finished: false });
    page = await rebakeVideoChangePage(db, rebakeDeps(), changeId, 1);
    expect(page).toEqual({ processed: 0, finished: true });

    expect(saved.sort()).toEqual([`crown-cards/${T}/fanA.png`, `crown-cards/${T}/fanA_r2.png`]);
    expect(saved.length).toBe(cards);
    expect(rendered.every((x) => x.videoId === NEW_ID && x.name === "Wolf'Lo")).toBe(true);
    const a = (await db.doc("crown_cards/fanA").get()).data()!;
    expect(a.imageUrl).toMatch(/\?alt=media&v=1797340001000$/);
    expect((a.photoChangedAt as Timestamp).toMillis()).toBe(NOW + 1000);
    expect(a.photoTakenDownAt).toBeUndefined();
    expect([a.voterUid, a.serialLabel, a.championContestantId]).toEqual(["fanA", "No. 26-fanA", C0]);
    expect((await db.doc("crown_cards/fanB").get()).get("photoChangedAt")).toBeUndefined();
    const r = (await db.doc(`${VIDEO_CHANGE_COLLECTION}/${changeId}`).get()).get("rebake");
    expect(r.done).toBe(2);
    expect((r.finishedAt as Timestamp).toMillis()).toBe(NOW + 1000);
    expect(await rebakeVideoChangePage(db, rebakeDeps(), changeId, 1)).toEqual({ processed: 0, finished: true });
  });
});

describe("규칙 — 영상 바꾸기 기록", () => {
  it("관리자만 읽는다 · 아무도 쓰지 않는다", async () => {
    const { changeId } = await changeEntryVideo(db, deps(), input());
    const admin = testEnv.authenticatedContext(ADMIN, { admin: true }).firestore();
    const owner = testEnv.authenticatedContext(OPERATOR).firestore();
    const anon = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(clientDoc(admin, `${VIDEO_CHANGE_COLLECTION}/${changeId}`)));
    await assertFails(getDoc(clientDoc(owner, `${VIDEO_CHANGE_COLLECTION}/${changeId}`)));
    await assertFails(getDoc(clientDoc(anon, `${VIDEO_CHANGE_COLLECTION}/${changeId}`)));
    await assertFails(setDoc(clientDoc(admin, `${VIDEO_CHANGE_COLLECTION}/x`), { reason: "x" }));
  });
});
