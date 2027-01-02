/**
 * NEWS-15(대표 2027-01-01) — 한국어판 엔트리 한글 이름 · 크라운 카드 언급 잠금. 1440 · 390 (지시서 §11 E2E).
 *
 *   마감 초안(몸통 runResultDraft 를 에뮬레이터에 붙여 만든다 · AI 는 이 파일 안의 가짜 — 영어 이름으로 쓴다) →
 *   뉴스데스크에서 열면 한국어 글 · 그림이 한글 이름 · 한글을 확인하지 못한 이름은 노랑([그대로 두기]만) →
 *   영어 이름과 "크라운 카드"를 손으로 써 넣고 저장 → 노랑([제안대로 고치기]) · 금지 경고 · [발행] 꺼짐 →
 *   고치면 TV 는 그대로 이름만 한글 → 편집 방침 화면에 잠긴 동안 크라운 카드 줄 없음 · 풀린 뒤에만 알림 한 줄(ko · en · es)
 *
 * [발행] · [경고 풀기]는 누르지 않는다. `bash scripts/e2e-emulator.sh e2e/emulator/news15-ko-names.spec.ts`
 */
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { runResultDraft } from "../../functions/src/core/newsDraftRunners";
import { resolveKoNames, type KoEntry } from "../../functions/src/core/officialNames/koNameCore";
import { loadSavedKoNames, saveKoNames } from "../../functions/src/core/officialNames/koNameStore";
import { loadNameDictionary } from "../../functions/src/core/officialNames/nameLookupStore";
import { collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, resetEmulators, seedCategories, seedVideoTournament, signInAsAdmin } from "./helpers";

const SHOTS = "outputs/news-15-evidence";
mkdirSync(SHOTS, { recursive: true });
const news = (slug: string) => db().collection("news").doc(slug);

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

async function makeDraft(slug: string): Promise<void> {
  const { id, contestantIds } = await seedVideoTournament("n15");
  const names = ["V", "Jinyoung", "RM"];
  await Promise.all(names.map((name, i) => db().collection("contestants").doc(contestantIds[i]).update({ name })));
  await db().collection("tournaments").doc(id).update({ title: "K-POP 남자 아티스트", tournamentDeadline: new Date(Date.now() - 3_600_000) });
  await db().collection("official_names").add({ ko: "뷔 (V)", en: "V", affiliation: "" });
  await db().collection("official_names").add({ ko: "진영", en: "Jinyoung", affiliation: "" });
  const rankings = names.map((name, i) => ({ rank: i + 1, contestantId: contestantIds[i], name, crownScore: 399 - i * 10, placementRate: 0.2, winRate: 0.1, shareRate: 0.6 }));
  const r = await runResultDraft(id, {
    createMessage: async () =>
      JSON.stringify({
        title: "V, 마지막에 웃다",
        subhead: "K-POP 남자 아티스트",
        body: [
          { type: "lead", text: "V가 399점으로 1위입니다. Jinyoung이 389점, RM이 379점입니다." },
          { type: "infographic", chart: "ribbon", title: "상위 셋", items: [{ label: "V", value: 399, highlight: true }, { label: "Jinyoung", value: 389 }, { label: "RM", value: 379 }] },
          { type: "closer", text: "팬의 이야기는 이어집니다." },
        ],
      }),
    koNames: (tid: string, entries: KoEntry[]) =>
      resolveKoNames(entries, {
        loadSaved: (ids) => loadSavedKoNames(db(), ids),
        save: (rows) => saveKoNames(db(), rows, tid),
        loadDictionary: () => loadNameDictionary(db()),
        reserveSearches: async () => ({ allowed: 0, reached: false }),
        alertBudget: async () => undefined,
        nowMs: Date.now,
      }),
    writeNewsDraft: async (d: object) => void (await news(slug).set({ ...d, createdAt: new Date() })),
    newSlug: () => slug,
    kstDay: () => "2027-01-02",
    stamp: () => "2027-01-02 09:15 KST",
    nowMs: Date.now,
    logError: (m: string, e?: unknown) => console.error(m, e),
    logInfo: () => undefined,
    loadPolicyLines: async () => [],
    existingDraftKeys: async () => [],
    loadTournament: async (t: string) => (await db().collection("tournaments").doc(t).get()).data(),
    loadRankingCache: async () => ({ rankings, runsTotal: 40 }),
  } as never);
  expect(r).toBe("written");
}

async function openDesk(page: Page, slug: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByTestId("editor-slug")).toContainText(slug);
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`마감 초안 한글 이름 → 크라운 카드 금지 경고 → 설정창 알림 줄 (${vp.name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const slug = `20270102-n15a${vp.name.slice(0, 2)}`;
    await makeDraft(slug);
    await expect.poll(async () => ((await news(slug).get()).get("proofItems") ?? []).length, { timeout: 30_000 }).toBeGreaterThan(0);

    await openDesk(page, slug);
    const paper = page.getByTestId("editor-paper");
    const block = (i: number) => paper.getByTestId("edit-block").nth(i);
    await expect(paper.getByTestId("edit-title")).toHaveValue("뷔, 마지막에 웃다");
    await expect(block(0).getByTestId("edit-block-text")).toHaveValue("뷔가 399점으로 1위입니다. 진영이 389점, RM이 379점입니다.");
    await expect(block(1)).toContainText("뷔");
    await expect(block(1)).toContainText("진영");
    await expect(block(1)).not.toContainText("Jinyoung");
    await expect(page.getByTestId("editor-warnings")).toHaveCount(0);
    // 한글을 확인하지 못한 이름 — 고칠 제안 없이 [그대로 두기]만
    const rm = page.locator('[data-testid="proof-item"][data-proof-field="body.0"]');
    await expect(rm.getByTestId("proof-reason")).toHaveText("한글 이름을 확인하지 못했습니다: RM");
    await expect(rm.getByTestId("proof-fix")).toHaveCount(0);
    await expect(rm.getByTestId("proof-suggestion")).toHaveCount(0);
    await expect(rm.getByTestId("proof-keep")).toBeEnabled();
    await page.screenshot({ path: `${SHOTS}/1-draft-korean-names-${vp.name}.png`, fullPage: true });

    // 손으로 영어 이름 · 크라운 카드를 써 넣고 저장
    await block(2).getByTestId("edit-block-text").fill("TV에서 V의 크라운 카드를 보았습니다.");
    await page.getByTestId("save-article").click();
    await expect(page.getByTestId("editor-warnings")).toContainText("지금은 기사에 크라운 카드를 쓰지 않습니다", { timeout: 30_000 });
    await expect(page.getByTestId("publish-article")).toBeDisabled();
    const v = page.locator('[data-testid="proof-item"][data-proof-field="body.2"]');
    await expect(v.getByTestId("proof-reason")).toHaveText("한국어판에 영어 이름이 쓰였습니다: V → 뷔");
    await page.screenshot({ path: `${SHOTS}/2-crown-card-warning-${vp.name}.png`, fullPage: true });
    await v.getByTestId("proof-fix").click();
    await expect.poll(async () => (await news(slug).get()).get("body.ko")[2].text, { timeout: 20_000 }).toBe("TV에서 뷔의 크라운 카드를 보았습니다.");

    // 편집 방침 화면 — 잠긴 동안에는 크라운 카드 줄이 없다(대표 2027-01-02). 답을 받은 뒤에 없음을 본다.
    const openPolicy = async (lang: string) => {
      const answered = page.waitForResponse((r) => r.url().endsWith("/getNewsSettings") && r.request().method() === "POST");
      await page.goto(`/admin/newsdesk/policy?lang=${lang}`);
      const body = (await (await answered).json()) as { result: { crownUnlockedAt: number | null } };
      await expect(page.getByTestId("policy-add")).toBeEnabled();
      return body.result.crownUnlockedAt;
    };
    for (const lang of ["ko", "en", "es"]) {
      expect(await openPolicy(lang)).toBeNull();
      await expect(page.getByTestId("crown-lock")).toHaveCount(0);
      await expect(page.getByTestId("news-policy")).not.toContainText(/크라운 카드|Crown Card/);
      if (lang === "ko") await page.screenshot({ path: `${SHOTS}/3-policy-locked-${vp.name}.png` });
    }
    const width = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(width, "가로 넘침 없음").toBeLessThanOrEqual(0);

    // 조건이 찬 뒤 — 풀림 글 · 같은 글을 다시 저장하면 경고가 사라진다
    await db().doc("config/newsCrownLock").set({ locked: false, fans: 1204, tournaments: 101, unlockedAt: Date.parse("2027-03-02T00:05:00+09:00"), countedAt: Date.now() });
    for (const [lang, text] of [
      ["en", "Crown Card mentions: unlocked (2027-03-02)"],
      ["es", "Menciones de Crown Card: desbloqueadas (2027-03-02)"],
      ["ko", "크라운 카드 언급: 풀림 (2027-03-02)"],
    ]) {
      expect(await openPolicy(lang)).not.toBeNull();
      await expect(page.getByTestId("crown-lock")).toHaveText(text);
    }
    await page.screenshot({ path: `${SHOTS}/4-policy-unlocked-${vp.name}.png` });
    await news(slug).update({ touchedAt: new Date() });
    await expect.poll(async () => ((await news(slug).get()).get("checkWarnings") ?? []).filter((w: { rule: string }) => w.rule === "crown_card").length, { timeout: 30_000 }).toBe(0);
    await expectNoConsoleErrors(errors);
  });
}
