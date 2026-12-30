/**
 * WEEKLY-1 — 주간 차트 기사는 대회 하나에 기사 하나 · 편집 방침 날짜 (지시서 §11 E2E · 1440 · 390).
 *
 *   ① 대회 3개 → 주간 몸통(runWeeklyDrafts)을 에뮬레이터에 붙여 돌림 → 초안 대기함 "주간 차트" 거르기에 대회별 초안 3건
 *      → 한 건을 열면 글과 그림에 그 대회 엔트리만 · 다른 대회 1위를 섞은 초안은 빨강 1
 *   ② TIOZ 편집 방침 — 글을 고쳐 저장한 줄만 날짜가 오늘(KST) · 종류만 바꾼 줄은 그대로 · 다시 열어도 같다
 *
 * 일정 함수는 에뮬레이터에서 시각으로 부를 수 없어 같은 몸통 · 같은 읽기(makeWeeklyStore)를 직접 부른다. AI 는 이 파일 안의 가짜.
 * [발행]은 누르지 않는다. `bash scripts/e2e-emulator.sh e2e/emulator/weekly-1.spec.ts`
 */
import { mkdirSync } from "node:fs";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test } from "@playwright/test";
import { runWeeklyDrafts } from "../../functions/src/core/newsDraftRunners";
import { makeWeeklyStore } from "../../functions/src/core/newsWeeklyStore";
import { collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, resetEmulators, seedCategories, signInAsAdmin, watchDeskSettingsReads } from "./helpers";

const SHOTS = "test-results-emulator/weekly-1";
mkdirSync(SHOTS, { recursive: true });
const DAY_MS = 86_400_000;
const kstDay = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

const FIELD = [
  { id: "w1-dance", title: "댄스 크루 무대", leaders: ["푸른파도", "은빛달", "붉은숲"], runs: 40 },
  { id: "w1-solo", title: "솔로 가수 무대", leaders: ["하늘소리", "밤편지지", "새벽별빛"], runs: 30 },
  { id: "w1-band", title: "밴드 연주 무대", leaders: ["천둥기타", "바람드럼", "노을건반"], runs: 20 },
];

async function seedField(): Promise<void> {
  for (const f of FIELD) {
    await db().doc(`ranking_cache/${f.id}`).set({
      tournamentId: f.id,
      runsTotal: f.runs,
      rankings: f.leaders.map((name, i) => ({ rank: i + 1, contestantId: `${f.id}-${i}`, name, crownScore: 500 - i * 40, placementRate: 0.5, winRate: 0.2, shareRate: 0.6 })),
      generatedAt: Timestamp.now(),
    });
    await db().doc(`tournaments/${f.id}`).set({ status: "active", title: f.title, category: "KPOP", hostUid: "op", totalContestants: 48, createdAt: Timestamp.now(), tournamentDeadline: Timestamp.fromMillis(Date.now() + 10 * DAY_MS) });
  }
}

/** 가짜 AI — 지시문에 실린 근거 줄(이름 · Crown Score)만 읽어 글과 막대 그림을 만든다. 밴드 기사에는 일부러 다른 대회 1위를 섞는다. */
async function fakeAi(prompt: string): Promise<string> {
  const rows = [...prompt.matchAll(/- (\d)위 (\S+) Crown Score (\d+)/g)].map((m) => ({ label: m[2], value: Number(m[3]) }));
  const leaked = prompt.includes("밴드 연주 무대") ? " 푸른파도도 함께 떠오릅니다." : "";
  return JSON.stringify({
    title: `${rows[0].label}, 이번 주 차트의 첫 줄`,
    subhead: "윗자리를 함께 봅니다",
    blocks: [
      { type: "lead", text: "팬들의 마음이 이번 주에도 모였습니다." },
      { type: "paragraph", text: `${rows.map((r) => `${r.label} ${r.value}`).join(", ")}을 기록했습니다.${leaked}` },
      { type: "infographic", chart: "bar", title: "이번 주 윗자리", desc: "Crown Score", note: "", items: rows.map((r, i) => ({ ...r, highlight: i === 0 })) },
      { type: "closer", text: "다음 발표가 기다려집니다." },
    ],
  });
}

let n = 0;
const runWeekly = () =>
  runWeeklyDrafts({
    ...makeWeeklyStore(db()),
    createMessage: fakeAi,
    writeNewsDraft: async (d) => void (await db().doc(`news/${d.slug}`).set({ ...d, createdAt: Timestamp.now() })),
    newSlug: (day) => `${day.replace(/-/g, "")}-w1${String(n++).padStart(4, "0")}`,
    kstDay,
    stamp: () => `${kstDay()} 12:00 KST`,
    nowMs: Date.now,
    logError: (m, e) => console.error(m, e),
    logInfo: () => {},
    loadPolicyLines: async () => [],
  });

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

for (const w of [
  { name: "1440", viewport: { width: 1440, height: 900 } },
  { name: "390", viewport: { width: 390, height: 844 } },
]) {
  test.describe(w.name, () => {
    test.use({ viewport: w.viewport });

    test("① 대기함 '주간 차트'에 대회별 초안 · 한 건의 글과 그림에 그 대회 엔트리만 · 섞인 초안은 빨강", async ({ page }) => {
      test.setTimeout(120_000);
      await seedField();
      expect(await runWeekly()).toMatchObject({ outcome: "done", written: ["w1-dance", "w1-solo", "w1-band"], failed: [] });
      // 같은 날 다시 돌려도 겹치지 않는다.
      expect((await runWeekly()).written).toEqual([]);
      const docs = (await db().collection("news").get()).docs;
      expect(docs).toHaveLength(3);
      const slugOf = (tid: string) => docs.find((d) => d.get("tournamentId") === tid)!.id;

      const errors = collectConsoleErrors(page);
      const reads = await watchDeskSettingsReads(page);
      await page.goto("/admin/newsdesk?lang=ko");
      await signInAsAdmin(page);
      await dismissConsent(page);
      await page.getByTestId("queue-filter-weekly").click();
      const rows = page.getByTestId("draft-queue-row");
      await expect(rows).toHaveCount(3);
      const row = (tid: string) => page.locator(`[data-testid="draft-queue-row"][data-slug="${slugOf(tid)}"]`);
      for (const f of FIELD) await expect(row(f.id)).toContainText(f.leaders[0]);
      await expect(row("w1-dance").getByTestId("queue-red")).toHaveText("빨강 0");
      await expect(row("w1-band").getByTestId("queue-red")).toHaveText("빨강 1");
      await row("w1-dance").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOTS}/1-queue-${w.name}.png` });

      await row("w1-dance").getByTestId("draft-queue-item").click();
      await expect(page.getByText(`편집기 · ${slugOf("w1-dance")}`)).toBeVisible();
      const paper = page.getByTestId("editor-paper");
      const fig = paper.getByTestId("article-infographic");
      await expect(fig).toBeVisible();
      for (const own of FIELD[0].leaders) await expect(fig).toContainText(own);
      const all = `${await paper.innerText()}\n${(await paper.locator("textarea, input").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).join("\n")}`;
      for (const f of FIELD.slice(1)) for (const no of [f.title, ...f.leaders]) expect(all).not.toContain(no);
      await fig.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOTS}/2-figure-${w.name}.png` });
      await reads.idle();
      await expectNoConsoleErrors(errors);
    });

    test("② 편집 방침 — 글을 고친 줄만 오늘 · 종류만 바꾼 줄은 그대로 · 다시 열어도 같다", async ({ page }) => {
      test.setTimeout(90_000);
      await db().doc("config/newsPolicy").set({
        lines: [
          { text: "옛 규칙 하나", reason: "옛 이유 하나", addedAt: "2026-12-12" },
          { text: "옛 규칙 둘", reason: "옛 이유 둘", addedAt: "2026-12-01" },
        ],
        updatedAt: Timestamp.now(),
        updatedBy: "op",
      });
      const errors = collectConsoleErrors(page);
      await page.goto("/admin/newsdesk/policy?lang=ko");
      await signInAsAdmin(page);
      await dismissConsent(page);
      const rows = page.getByTestId("policy-row");
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0)).toContainText("2026-12-12");
      await rows.nth(0).getByTestId("policy-text").fill("새로 고쳐 쓴 규칙 하나");
      await rows.nth(1).getByTestId("policy-kind-weekly").check();
      await page.getByTestId("policy-save").click();
      const today = kstDay();
      await expect(rows.nth(0)).toContainText(today);
      await expect(rows.nth(0)).not.toContainText("2026-12-12");
      await expect(rows.nth(1)).toContainText("2026-12-01");
      await rows.nth(0).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOTS}/3-policy-${w.name}.png` });
      expect((await db().doc("config/newsPolicy").get()).get("lines")).toEqual([
        { text: "새로 고쳐 쓴 규칙 하나", reason: "옛 이유 하나", addedAt: today },
        { text: "옛 규칙 둘", reason: "옛 이유 둘", addedAt: "2026-12-01", kinds: ["weekly"] },
      ]);
      await page.reload();
      await expect(rows.nth(0)).toContainText(today);
      await expect(rows.nth(1)).toContainText("2026-12-01");
      await expectNoConsoleErrors(errors);
    });
  });
}
