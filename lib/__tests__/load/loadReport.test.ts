/**
 * LOAD-1 — 결과 보고서(순수) 유닛 시험. 합격선: 발표 한 번 270초 이하 · 최고 메모리 360MiB 이하 ·
 * 불일치 0 · 게스트 판 0건 반영 · 차트 기록 수 = 캐시 쓴 발표 수 · 기록에 금지 칸 없음.
 */
import { describe, expect, it } from "vitest";
import { LIMITS, judgePublish, renderCsv, renderReport, summarizeStages } from "../../../scripts/load/report.lib.mjs";

const ok = {
  stage: 1000,
  label: "A",
  runsCum: 1000,
  votesInDb: 46000,
  mode: "increment",
  ms: 12_000,
  peakRssMb: 180,
  baseRssMb: 90,
  peakHeapMb: 60,
  reads: { created: 46000, relinked: 0, runFetch: 0, recount: 0, shadow: 0, count: 0 },
  readsTotal: 46000,
  writes: 5,
  shadow: "match",
  cacheWritten: true,
  mismatch: { rows: 0, voteCounts: 0, runsTotal: 0, total: 0 },
  guestRunsCounted: 0,
  archive: { count: 1, expected: 1, badKeys: 0 },
};

describe("합격선", () => {
  it("숫자 = 540초의 50% · 512MiB 의 70%", () => {
    expect(LIMITS.msMax).toBe(270_000);
    expect(LIMITS.rssMbMax).toBe(360);
  });

  it("다 지키면 합격", () => {
    expect(judgePublish(ok)).toEqual({ pass: true, reasons: [] });
  });

  it("다시 세기가 예산 안에 안 끝난 발표(recount-pending)의 불일치는 그 자리에서 판정하지 않는다 — 도우미가 마친 뒤 검산이 판정", () => {
    const pending = { ...ok, mode: "recount-pending", mismatch: { rows: 3, voteCounts: 1, runsTotal: 1, total: 5 } };
    expect(judgePublish(pending)).toEqual({ pass: true, reasons: [] });
    // 시간 · 메모리는 그대로 판정
    expect(judgePublish({ ...pending, ms: 300_000 }).reasons).toEqual(["시간 270초 넘음"]);
  });

  it("경계값은 합격 · 넘으면 불합격(이유를 쉬운 말로)", () => {
    expect(judgePublish({ ...ok, ms: 270_000, peakRssMb: 360 }).pass).toBe(true);
    const bad = judgePublish({
      ...ok,
      ms: 270_001,
      peakRssMb: 361,
      mismatch: { rows: 2, voteCounts: 1, runsTotal: 1, total: 4 },
      guestRunsCounted: 1,
      archive: { count: 1, expected: 2, badKeys: 1 },
    });
    expect(bad.pass).toBe(false);
    expect(bad.reasons).toEqual([
      "시간 270초 넘음",
      "메모리 360MiB 넘음",
      "불일치 4",
      "게스트 판이 차트에 들어감",
      "차트 기록 수가 발표 수와 다름",
      "차트 기록에 들어가면 안 되는 칸",
    ]);
  });
});

describe("단계 요약", () => {
  const pubs = [
    ok,
    { ...ok, label: "B", ms: 20_000, peakRssMb: 200, mismatch: { rows: 0, voteCounts: 0, runsTotal: 0, total: 0 } },
    { ...ok, stage: 20000, label: "final", runsCum: 20000, mode: "recount-pending", ms: 300_000, peakRssMb: 300 },
    { ...ok, stage: 20000, label: "helper-1", runsCum: 20000, mode: "final-recount", ms: 100_000, peakRssMb: 250 },
  ];

  it("단계마다 가장 오래 걸린 시간 · 가장 높은 메모리 · 불일치 합", () => {
    const rows = summarizeStages(pubs);
    expect(rows[0]).toMatchObject({ title: "1,000판", maxMs: 20_000, maxRssMb: 200, mismatch: 0, pass: true });
    // 마지막 다시 세기는 따로 한 줄 — 조각마다 판정
    expect(rows[1]).toMatchObject({ title: "마지막 다시 세기(20,000판)", maxMs: 300_000, pass: false });
  });

  it("보고서 맨 앞은 쉬운 요약 표(단계 · 실행 시간 · 최고 메모리 · 불일치 수 · 합격/불합격 · 한 줄 해설)", () => {
    const md = renderReport({ meta: { seed: 48, tid: "T", date: "2026-12-14" }, publishes: pubs });
    const lines = md.split("\n");
    const header = lines.findIndex((l) => l.startsWith("| 단계 |"));
    expect(header).toBeGreaterThan(-1);
    // 표 앞에는 제목 · 한 문장만 — 다른 표 · 절이 먼저 나오지 않는다
    expect(lines.slice(0, header).filter((l) => l.startsWith("|") || l.startsWith("## ")).length).toBe(0);
    expect(lines[header]).toBe("| 단계 | 실행 시간(초) | 최고 메모리(MiB) | 불일치 수 | 합격/불합격 | 한 줄 해설 |");
    expect(md).toContain("| 1,000판 | 20.0 | 200 | 0 | 합격 |");
    expect(md).toContain("| 마지막 다시 세기(20,000판) | 300.0 | 300 | 0 | 불합격 |");
    expect(md).toContain("에뮬레이터");
    // 금지 낱말(투표 · 득표 · Vote Rate)이 보고서에 없다
    expect(md).not.toMatch(/투표|득표|Vote Rate/);
  });

  it("CSV: 머리 한 줄 + 발표마다 한 줄", () => {
    const csv = renderCsv({ meta: {}, publishes: pubs }).trim().split("\n");
    expect(csv).toHaveLength(1 + pubs.length);
    expect(csv[0].split(",")).toContain("peakRssMb");
    expect(csv[1].split(",")[0]).toBe("1000");
  });
});
