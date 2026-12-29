/**
 * 완주 화면 액션 영역 (지시서 RUN-FIX-2 완주화면 v1.0 · 2026-11-25) — 안내 줄은 밝고 크게.
 * 대표 지적: "오늘 남은 참여 가능 횟수는 : 2판 · 저장하려면 로그인" 글씨가 너무 작고 어둡다 — 중요한 안내다.
 * 안내 줄(남은 판 · 오늘 한도 · 마감) 전부 15px · 본문 글자색 토큰. 문구는 한 글자도 바꾸지 않는다.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RunCompleteActions } from "@/components/arena/RunCompleteActions";
import type { ActiveRunState } from "@/lib/run/activeRun";

const run = (over: Partial<ActiveRunState>): ActiveRunState => ({
  screen: "complete",
  displayRunIndex: 1,
  nextRunIndex: 2,
  runsToday: 1,
  limit: 3,
  canPlayAgain: true,
  blockedReason: null,
  ...over,
});
const render = (r: ActiveRunState, isGuest: boolean) =>
  renderToStaticMarkup(
    createElement(RunCompleteActions, {
      run: r,
      tournamentId: "t",
      category: "KPOP",
      isGuest,
      onPlayAgain: () => {},
      onSignIn: () => {},
    }),
  );
/** 안내 줄(<p>)의 style 속성들. */
const paragraphStyles = (html: string) => Array.from(html.matchAll(/<p style="([^"]*)"/g), (m) => m[1]);

describe("RunCompleteActions 안내 줄 — 15px · 본문 글자색 토큰", () => {
  const cases: Array<[string, ActiveRunState, boolean]> = [
    ["게스트 남은 판", run({}), true],
    ["오늘 한도", run({ limit: 5, runsToday: 5, canPlayAgain: false, blockedReason: "daily_limit" }), false],
    ["마감", run({ canPlayAgain: false, blockedReason: "deadline_passed" }), false],
  ];
  for (const [label, r, guest] of cases) {
    it(label, () => {
      const styles = paragraphStyles(render(r, guest));
      expect(styles.length).toBeGreaterThan(0);
      for (const s of styles) {
        expect(s).toContain("font-size:15px");
        expect(s).toContain("color:var(--color-text)");
        expect(s).not.toContain("--color-text-muted");
      }
    });
  }

  it("문구는 그대로 — 게스트 남은 판 안내(서버 렌더 기본 언어 en)", () => {
    expect(render(run({}), true)).toContain("Entries left today: 2 · Sign in to save");
  });
});

describe("ENTER-FIX-1 §2-B — 옮겨 갈 버튼 3개 · 지난 카드 목록 없음", () => {
  const links = (html: string) =>
    Array.from(html.matchAll(/<a ([^>]*)>([^<]*)</g))
      .filter((m) => m[1].includes('data-testid="run-nav-'))
      .map((m) => ({
        href: /href="([^"]*)"/.exec(m[1])?.[1],
        target: /data-testid="run-nav-([a-z]+)"/.exec(m[1])?.[1],
        label: m[2],
      }));

  it("Charts · Newsroom · Locker Room 순서 · 가는 곳(기사 읽기 전 Newsroom = 뉴스룸 홈)", () => {
    expect(links(render(run({}), false))).toEqual([
      { href: "/arena/t/ranking", target: "charts", label: "Charts" },
      { href: "/news", target: "newsroom", label: "Newsroom" },
      { href: "/account", target: "locker", label: "Locker Room" },
    ]);
  });

  const blocked: Array<[string, ActiveRunState, boolean]> = [
    ["5판 다 쓴 팬", run({ limit: 5, runsToday: 5, canPlayAgain: false, blockedReason: "daily_limit" }), false],
    ["3판 다 쓴 게스트", run({ runsToday: 3, canPlayAgain: false, blockedReason: "guest_limit" }), true],
    ["마감", run({ canPlayAgain: false, blockedReason: "deadline_passed" }), false],
  ];
  for (const [label, r, guest] of blocked) {
    it(`새 판을 못 할 때도 세 버튼이 보인다 — ${label}`, () => {
      expect(links(render(r, guest)).map((l) => l.target)).toEqual(["charts", "newsroom", "locker"]);
    });
  }

  it("세 버튼은 [다시 참여] · 안내 줄 뒤에 온다(바로 밑)", () => {
    const html = render(run({}), true);
    expect(html.indexOf("run-nav")).toBeGreaterThan(html.indexOf("Entries left today"));
    expect(html.indexOf("run-nav")).toBeGreaterThan(html.indexOf("<button"));
  });

  it("주 버튼은 [다시 참여] 하나 — 세 버튼은 기본 선 버튼(primary 아님)", () => {
    const html = render(run({}), false);
    expect(html.match(/<nav[\s\S]*<\/nav>/)?.[0]).not.toMatch(/primary/);
  });

  it("지난 카드 접힘 목록이 없다", () => {
    const html = render(run({ displayRunIndex: 3, nextRunIndex: 4, runsToday: 3, limit: 5 }), false);
    expect(html).not.toContain("<details");
    expect(html).not.toContain("earlier Crown Cards");
  });
});
