/**
 * NEWS-16(대표 2027-01-02) — 개인 대회 기사의 "48명" · 세 비율 이름의 율 · 률. 1440 · 390.
 *   개인 대회 초안에 "48명 · 선택률 · 우승률"을 써 넣고 저장 → 빨강 0 · [발행] 켜짐 → "점유율 · 승률"은 빨강 →
 *   팀 대회 초안에 "48명" → 빨강 · [발행] 꺼짐. [발행]은 누르지 않는다.
 * `bash scripts/e2e-emulator.sh e2e/emulator/news16-person-rates.spec.ts`
 */
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { buildLocalizedArticleDraft } from "../../functions/src/_news/articleDoc";
import { collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, resetEmulators, seedCategories, seedVideoTournament, signInAsAdmin } from "./helpers";

const SHOTS = "outputs/news-16-evidence";
mkdirSync(SHOTS, { recursive: true });
const news = (slug: string) => db().collection("news").doc(slug);

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

async function seedDraft(slug: string, tid: string, entryUnit: string, title: string): Promise<void> {
  await seedVideoTournament(tid);
  await db().collection("tournaments").doc(tid).update({ entryUnit });
  await news(slug).set({
    ...buildLocalizedArticleDraft({
      slug, template: "result", origin: "event_deadline", sourceLang: "ko", tournamentId: tid,
      title: { ko: title, en: "", es: "" }, subhead: { ko: "마지막 차트", en: "", es: "" },
      body: { ko: [{ type: "lead", text: "처음 글입니다." }, { type: "closer", text: "이야기는 이어집니다." }], en: [], es: [] },
      evidence: { asOf: "2027-01-02 15:00 KST", stats: [], tournamentId: tid },
    }),
    createdAt: new Date(),
  });
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(false);
}

async function open(page: Page, slug: string): Promise<void> {
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByTestId("editor-slug")).toContainText(slug);
}

/** 리드를 바꿔 저장하고 서버 검사가 그 글을 본 뒤까지 기다린다. */
async function saveLead(page: Page, slug: string, text: string): Promise<void> {
  await page.getByTestId("editor-paper").getByTestId("edit-block").nth(0).getByTestId("edit-block-text").fill(text);
  await page.getByTestId("save-article").click();
  await expect.poll(async () => (await news(slug).get()).get("checkedText.body.ko")?.[0]?.text, { timeout: 30_000 }).toBe(text);
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`개인 대회 "48명 · 률" 통과 · 팀 대회 "48명" 빨강 (${vp.name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const person = `20270102-n16a${vp.name.slice(0, 2)}`;
    const team = `20270102-n16b${vp.name.slice(0, 2)}`;
    await seedDraft(person, "n16p", "individual", "개인 대회 초안");
    await seedDraft(team, "n16t", "group", "팀 대회 초안");
    await page.goto("/admin/newsdesk?lang=ko");
    await signInAsAdmin(page);
    await dismissConsent(page);

    await open(page, person);
    await saveLead(page, person, "48명 가운데 한 사람입니다. 선택률 72.8%, 우승률 15.0%입니다.");
    expect((await news(person).get()).get("checkWarnings")).toEqual([]);
    await expect(page.getByTestId("editor-warnings")).toHaveCount(0);
    await expect(page.getByTestId("proof-item")).toHaveCount(0);
    await expect(page.getByTestId("publish-article")).toBeEnabled();
    await page.screenshot({ path: `${SHOTS}/1-person-48-ok-${vp.name}.png`, fullPage: true });

    await saveLead(page, person, "48명 가운데 한 사람입니다. 점유율 72.8%, 승률 15.0%입니다.");
    await expect(page.getByTestId("editor-warnings")).toContainText("점유율");
    await expect(page.getByTestId("editor-warnings")).toContainText("승률");
    await expect(page.getByTestId("editor-warnings")).not.toContainText("48명");
    await expect(page.getByTestId("publish-article")).toBeDisabled();
    await page.screenshot({ path: `${SHOTS}/2-person-noncanonical-red-${vp.name}.png`, fullPage: true });

    await open(page, team);
    await saveLead(page, team, "48명 가운데 한 팀입니다. 우승률 15.0%입니다.");
    await expect(page.getByTestId("editor-warnings")).toContainText("48명");
    await expect(page.getByTestId("editor-warnings")).not.toContainText("우승률");
    await expect(page.getByTestId("publish-article")).toBeDisabled();
    await page.screenshot({ path: `${SHOTS}/3-team-48-red-${vp.name}.png`, fullPage: true });
    await expectNoConsoleErrors(errors);
  });
}
