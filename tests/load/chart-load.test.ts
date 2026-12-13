/**
 * LOAD-1 통합 시험 (에뮬레이터 Firestore) — 부하 시험 도구가 실서비스 발표 코드를 바르게 돌리고 바르게 재는지.
 *
 *   npm run test:load   (functions 빌드 → firebase emulators:exec --only firestore)
 *
 * 지키는 것(지시서 §11 통합):
 *   · 단계마다 발표 두 번 · 사이에 새 판 · 모든 발표 뒤 검산 불일치 0 · 게스트 판 0건 반영
 *   · 계정 삭제 뒤 발표는 처음부터 다시 세고, 요청이 지워진다
 *   · 마지막 다시 세기가 예산에 닿으면 이어 세기 도우미가 나눠 끝낸다(조각마다 재고 · 끝난 뒤 불일치 0)
 *   · 그림자 비교 꺼짐 기준: 기록 49,999건이면 돈다 · 50,000건이면 꺼진다
 *   · 차트 기록(ranking_archive)은 캐시를 쓴 발표 수만큼 · 금지 칸 없음
 * 기존 CI 의 test:rules 에는 넣지 않는다 — 5만 건 심기가 다른 작업의 시험을 느리게 한다.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { Timestamp, getFirestore, type Firestore } from "firebase-admin/firestore";

const PROJECT_ID = "demo-wc48";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
process.env.GCLOUD_PROJECT = PROJECT_ID;
const ROOT = join(__dirname, "..", "..");
const MARK = "LOAD1_RESULT ";

let app: App;
let db: Firestore;

type Row = {
  stage: number;
  label: string;
  event?: string;
  mode: string;
  shadow: string;
  cacheWritten: boolean;
  ms: number;
  peakRssMb: number;
  baseRssMb: number;
  readsTotal: number;
  writes: number;
  mismatch: { total: number };
  guestRunsCounted: number;
  archive: { count: number; expected: number; badKeys: number };
  check: { requestLeft: boolean; jobLeft: boolean; legacyRunsTotal: number; cacheRunsTotal: number };
};

function node(script: string, argv: string[], flags: string[] = []) {
  const r = spawnSync(process.execPath, [...flags, join(ROOT, "scripts", "load", script), ...argv], {
    env: process.env,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(`${script} 실패: ${r.stderr}`);
  const hit = r.stdout.split("\n").find((l) => l.startsWith(MARK));
  if (!hit) throw new Error(`${script} 결과 줄 없음`);
  return JSON.parse(hit.slice(MARK.length));
}

function runLoad(tid: string, extra: string[]): Row[] {
  const out = mkdtempSync(join(tmpdir(), "load1-"));
  node("run-load.mjs", ["--stages", "40,80,120", "--tid", tid, "--out", out, "--date", "it", ...extra]);
  return JSON.parse(readFileSync(join(out, "result_it.json"), "utf8")).publishes as Row[];
}

async function clearFirestore() {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: "DELETE" });
}

beforeAll(async () => {
  app = initializeApp({ projectId: PROJECT_ID }, `load1-${Date.now()}`);
  db = getFirestore(app);
  await clearFirestore();
});
afterAll(async () => {
  await deleteApp(app);
});

const done = (r: Row) => r.mode !== "recount-pending";

describe("부하 시험 도구 — 작은 규모(40 · 80 · 120판)", () => {
  it("예산 안: 단계마다 발표 두 번 · 증분 = 전부 센 값 · 계정 삭제 뒤 다시 세기 · 마지막 다시 세기", () => {
    const rows = runLoad("itNormal", []);
    expect(rows.map((r) => `${r.stage}${r.label}:${r.mode}`)).toEqual([
      "40A:recount", // 누적이 없다 → 처음부터
      "40B:increment",
      "80A:increment",
      "80B:recount", // 계정 삭제 요청
      "120A:increment",
      "120B:increment",
      "120final:final-recount",
    ]);
    for (const r of rows) {
      expect(r.mismatch.total, `${r.stage}${r.label}`).toBe(0);
      expect(r.guestRunsCounted).toBe(0);
      expect(r.cacheWritten).toBe(true);
      expect(r.archive.badKeys).toBe(0);
      expect(r.ms).toBeGreaterThan(0);
      expect(r.peakRssMb).toBeGreaterThanOrEqual(r.baseRssMb);
      expect(r.readsTotal).toBeGreaterThan(0);
      expect(r.writes).toBeGreaterThan(0);
    }
    // 증분 발표의 그림자 비교(5만 건 미만)는 돌고 일치한다
    expect(rows.filter((r) => r.mode === "increment").every((r) => r.shadow === "match")).toBe(true);
    // 게스트 판이 실제로 있었다(빈 단언 방지) · 차트 판수 = 옛 방식
    const last = rows[rows.length - 1];
    expect(last.check.cacheRunsTotal).toBe(last.check.legacyRunsTotal);
    expect(last.archive.count).toBe(rows.length);
    const del = rows.find((r) => r.event?.includes("계정 삭제"))!;
    expect(del.label).toBe("B");
    expect(del.check.requestLeft).toBe(false);
    expect(rows.find((r) => r.event?.includes("엔트리 내리기"))!.stage).toBe(120);
  }, 300_000);

  it("예산에 닿으면: 다시 세기가 조각으로 나뉘고 도우미가 끝까지 잇는다 · 끝난 뒤 불일치 0", () => {
    const rows = runLoad("itPaged", ["--page", "300", "--budget-ms", "1", "--helper-budget-ms", "150"]);
    const pending = rows.filter((r) => r.mode === "recount-pending");
    const helpers = rows.filter((r) => r.label.includes("helper"));
    expect(pending.length).toBeGreaterThan(0);
    expect(helpers.length).toBeGreaterThan(2);
    // 첫 발표: 누적이 없고 다시 세기가 안 끝났다 → 캐시를 쓰지 않는다(옛 캐시 유지)
    expect(rows[0]).toMatchObject({ label: "A", mode: "recount-pending", cacheWritten: false });
    // 끝난 발표 · 도우미는 모두 불일치 0
    for (const r of rows.filter(done)) expect(r.mismatch.total, `${r.stage}${r.label}`).toBe(0);
    // 마지막 다시 세기: 도우미가 최종 차트를 쓰고 job 이 남지 않는다
    const tail = rows.filter((r) => r.stage === 120 && (r.label === "final" || /^helper-/.test(r.label)));
    expect(tail[0].label).toBe("final");
    const end = tail[tail.length - 1];
    expect(end.mode).toBe("final-recount");
    expect(end.check.jobLeft).toBe(false);
    expect(end.mismatch.total).toBe(0);
    expect(end.archive.count).toBe(end.archive.expected);
    expect(rows.every((r) => r.guestRunsCounted === 0 || r.mode === "recount-pending")).toBe(true);
  }, 600_000);
});

describe("그림자 비교 꺼짐 기준 — 50,000건", () => {
  const tid = "itShadow";
  const HOUR = 3_600_000;
  const MIN = 60_000;
  const P2 = Math.floor(Date.now() / MIN) * MIN;
  const P1 = P2 - 12 * HOUR;
  const deadline = P2 + 30 * 24 * HOUR;

  async function seed(from: number, to: number) {
    const w = db.bulkWriter();
    for (let i = from; i < to; i++) {
      w.set(db.collection("votes").doc(`${tid}_${i}`), {
        tournamentId: tid,
        userId: `u${Math.floor(i / 46)}`,
        runIndex: 1,
        isGuest: false,
        round: 1,
        matchId: `${tid}:r1:m${i % 24}`,
        contestantId: `${tid}c${i % 48}`,
        // 마지막 한 건은 두 번째 발표 뒤에 들어온 기록
        createdAt: Timestamp.fromMillis(i < 49_999 ? P1 - 6 * HOUR + i : P2 + HOUR),
      });
    }
    await w.close();
  }
  const publish = (now: number) => node("measure-publish.mjs", ["--tid", tid, "--now", String(now), "--deadline", String(deadline)], ["--expose-gc"]);

  it("49,999건이면 증분 발표에서 그림자 비교가 돌고, 50,000건이 되면 꺼진다", async () => {
    await seed(0, 49_999);
    const first = publish(P1);
    expect(first.mode).toBe("recount");
    const under = publish(P2);
    expect(under.mode).toBe("increment");
    expect(under.shadow).toBe("match");
    await seed(49_999, 50_000);
    const at = publish(P2 + 12 * HOUR);
    expect(at.mode).toBe("increment");
    expect(at.shadow).toBe("skipped");
    // 꺼지면 전량 읽기가 없다 — count() 만(1,000건당 1읽기)
    expect(at.reads.shadow).toBe(0);
    expect(at.reads.count).toBe(50);
  }, 600_000);
});
