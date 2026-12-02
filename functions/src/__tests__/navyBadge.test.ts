/**
 * LOCKER-1 PR B — 네이비 1기 지급 계획(순수 · 지시서 §4-6).
 *   운영자 계정(worldcrown48@gmail.com 포함) + 베타 명단(config/betaAllowlist.emails) → 계정 → badges.navy.
 *   메일은 소문자로 맞추고 겹치면 한 번 · 계정이 없는 메일은 따로 보고 · 이미 받은 계정은 건너뜀.
 *   자동 지급 · 기한은 BADGE-NAVY-1(이번 아님).
 */
import { describe, expect, it } from "vitest";
import { NAVY_OPERATOR_EMAILS, planNavyGrants, maskEmail } from "../../scripts/navy-badge.lib.mjs";

describe("planNavyGrants", () => {
  it("운영자 메일에 worldcrown48@gmail.com 이 들어 있다", () => {
    expect(NAVY_OPERATOR_EMAILS).toContain("worldcrown48@gmail.com");
  });
  it("소문자 · 겹침 한 번 · 계정 없음 · 이미 받음", () => {
    const plan = planNavyGrants({
      operatorEmails: ["worldcrown48@gmail.com"],
      allowlist: ["Tester.One@Example.com", "tester.one@example.com", "nobody@example.com", "had@example.com"],
      accounts: [
        { email: "worldcrown48@gmail.com", uid: "op" },
        { email: "tester.one@example.com", uid: "t1" },
        { email: "had@example.com", uid: "h1" },
      ],
      alreadyNavy: ["h1"],
    });
    expect(plan.grant.map((g) => g.uid)).toEqual(["op", "t1"]);
    expect(plan.grant.find((g) => g.uid === "op")?.source).toBe("operator");
    expect(plan.grant.find((g) => g.uid === "t1")?.source).toBe("beta");
    expect(plan.already).toEqual(["h1"]);
    expect(plan.missingEmails).toEqual(["nobody@example.com"]);
  });
  it("1차로 받은 테스터는 2차 명단이 더해져 다시 돌려도 '이미 받음'으로 건너뛴다(대표 12-02)", () => {
    const accounts = [
      { email: "worldcrown48@gmail.com", uid: "op" },
      { email: "both.waves@example.com", uid: "bw" },
      { email: "wave2.only@example.com", uid: "w2" },
    ];
    // 1차: 운영자 + 1차 명단(두 차례 모두 하는 테스터 포함)
    const first = planNavyGrants({
      operatorEmails: ["worldcrown48@gmail.com"],
      allowlist: ["both.waves@example.com"],
      accounts,
      alreadyNavy: [],
    });
    expect(first.grant.map((g) => g.uid)).toEqual(["op", "bw"]);
    expect(first.grant.find((g) => g.uid === "bw")?.source).toBe("beta");
    // 2차: 명단에 2차 메일이 더해지고, 두 차례 테스터 메일이 한 번 더 들어와도 다시 주지 않는다
    const second = planNavyGrants({
      operatorEmails: ["worldcrown48@gmail.com"],
      allowlist: ["both.waves@example.com", "wave2.only@example.com", "Both.Waves@example.com"],
      accounts,
      alreadyNavy: first.grant.map((g) => g.uid),
    });
    expect(second.grant.map((g) => g.uid)).toEqual(["w2"]);
    expect(second.already).toEqual(["op", "bw"]);
    expect(second.missingEmails).toEqual([]);
  });
  it("출력용 메일 가리기", () => {
    expect(maskEmail("tester.one@example.com")).toBe("t***@example.com");
  });
});
