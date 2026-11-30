/**
 * 시험 서버(에뮬레이터)에서만 뉴스 초안 AI 끄기 (대표 승인 2026-11-26).
 *
 * 에뮬레이터에는 AI 가 없어 대회가 열릴 때마다 뉴스 초안 트리거가 닫힌 주소를 부르다 약 1.2초씩 헛돈다.
 * 피치 홈 시험처럼 대회를 많이 만들면 그 줄이 밀려 라운드를 넘기는 함수(advanceRound)가 차례를 못 받았다.
 * 스위치는 NEWS_DRAFT_AI=off 이고, **에뮬레이터 안(FUNCTIONS_EMULATOR=true)일 때만** 듣는다 —
 * 실서비스에 같은 값이 잘못 들어가도 뉴스 초안은 그대로 만든다.
 */
import { describe, expect, it } from "vitest";
import { newsDraftAiOff } from "../core/newsAiSwitch";

describe("newsDraftAiOff — 에뮬레이터에서만 듣는 스위치", () => {
  it("에뮬레이터 + NEWS_DRAFT_AI=off → 끔", () => {
    expect(newsDraftAiOff({ FUNCTIONS_EMULATOR: "true", NEWS_DRAFT_AI: "off" })).toBe(true);
  });
  it("에뮬레이터라도 스위치가 없으면 켬(예전 그대로)", () => {
    expect(newsDraftAiOff({ FUNCTIONS_EMULATOR: "true" })).toBe(false);
    expect(newsDraftAiOff({ FUNCTIONS_EMULATOR: "true", NEWS_DRAFT_AI: "" })).toBe(false);
  });
  it("실서비스(에뮬레이터 아님)는 스위치가 off 여도 켬", () => {
    expect(newsDraftAiOff({ NEWS_DRAFT_AI: "off" })).toBe(false);
    expect(newsDraftAiOff({ FUNCTIONS_EMULATOR: "false", NEWS_DRAFT_AI: "off" })).toBe(false);
  });
});

describe("대회가 열릴 때 · Champion 이 정해질 때 도는 뉴스 초안 트리거가 스위치를 AI 부르기 전에 본다", () => {
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  const { join } = require("node:path") as typeof import("node:path");
  // NEWS-0a — 기존 초안 읽기 · AI 부르기는 몸통(core/newsDraftRunners)으로 옮겼다. 스위치는 몸통을 부르기 전에 본다.
  for (const [file, runner] of [["onTournamentOpened.ts", "runOpenDraft("], ["scheduleNewsAfterChart.ts", "runAfterChart("]] as const) {
    it(file, () => {
      const src = readFileSync(join(__dirname, "..", file), "utf8");
      const at = src.indexOf("newsDraftAiOff(process.env)");
      expect(at, "스위치를 부른다").toBeGreaterThan(-1);
      const call = src.indexOf(runner);
      expect(call, "몸통을 부른다").toBeGreaterThan(-1);
      expect(at, "기존 초안 읽기 · AI 부르기(몸통)보다 먼저").toBeLessThan(call);
    });
  }
});

describe("NEWS-3 결정 P — 첫 완주(roundProgress 완주 신호)는 결과 초안을 만들지 않는다", () => {
  const { readFileSync, existsSync } = require("node:fs") as typeof import("node:fs");
  const { join } = require("node:path") as typeof import("node:path");
  it("onChampionForNews 트리거가 없다 · 크라운 카드 트리거(onChampionConfirmed)는 그대로", () => {
    const index = readFileSync(join(__dirname, "..", "index.ts"), "utf8");
    expect(index).not.toMatch(/export \{ onChampionForNews \}/);
    expect(existsSync(join(__dirname, "..", "onChampionForNews.ts"))).toBe(false);
    expect(index).toMatch(/export \{ onChampionConfirmed \}/);
  });
  it("차트 발표 15분 뒤 일정 함수가 있다(09:15 · 21:15 KST)", () => {
    const src = readFileSync(join(__dirname, "..", "scheduleNewsAfterChart.ts"), "utf8");
    expect(src).toContain('schedule: "15 9,21 * * *"');
    expect(src).toContain('timeZone: "Asia/Seoul"');
    expect(readFileSync(join(__dirname, "..", "index.ts"), "utf8")).toMatch(/export \{ scheduleNewsAfterChart \}/);
  });
});
