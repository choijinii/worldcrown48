/**
 * 원장 D-155 보충(대표 결정 2026-12-19) — 뉴스 한국어 본문의 모든 문장은 "-습니다 · -ㅂ니다"로 끝낸다.
 * 발행 전 검사 노랑: 한국어 본문에 "-다."로 끝난 문장이 있으면 노랑(코드 검사 · AI 꺼진 시험 서버에서도) · 발행은 막지 않음(D-168).
 * 에뮬레이터 · 바깥 사이트를 부르지 않는다. 실서비스의 [발행] · [다시 발행]은 누르지 않는다.
 *
 *   ① 초안 — 저장하면 서버가 "-다." 문장 끝마다 노랑 한 줄(원문 → "-습니다" 제안 · 이유 줄 "기사 본문 문장은 '-습니다'로 끝냅니다") · [발행] 켜짐("노랑 n 남음")
 *   ② [제안대로 고치기] → 본문이 "-습니다"로 · 그 줄이 사라짐 · [그대로 두기] → 노랑 칸이 사라짐
 *   ③ 발행된 기사 — 본문 문단을 "-다."로 고쳐 [저장] → 고친 판(news_revisions)에 노랑 · 지면 기사는 그대로
 */
import { mkdirSync } from "node:fs";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors, db, dismissConsent, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const SHOTS = "test-results-emulator/news-style-sumnida";
mkdirSync(SHOTS, { recursive: true });

const news = (slug: string) => db().collection("news").doc(slug);
const revision = (slug: string) => db().collection("news_revisions").doc(slug);
const L = (ko: string, en = "", es = "") => ({ ko, en, es });

async function seed(slug: string, status: "draft" | "published", ko: { type: string; text: string }[]) {
  const enEs = status === "published" ? ko.map((b) => ({ ...b, text: "Text." })) : [];
  const text = { title: L("이즈나, 첫 차트 1위", status === "published" ? "izna tops" : "", status === "published" ? "izna lidera" : ""), subhead: L(""), body: { ko, en: enEs, es: enEs } };
  const base: Record<string, unknown> = {
    slug,
    status,
    template: "result",
    origin: "cron_result",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-19 09:00 KST", stats: [] },
    checkWarnings: [],
    checkBlocked: false,
    createdAt: Timestamp.fromMillis(Date.now() - 7_200_000),
    publishedAt: status === "published" ? Timestamp.fromMillis(Date.now() - 3_600_000) : null,
    ...text,
  };
  if (status === "published") {
    // 검사가 끝난 지면 — 다시 검사하지 않게 검사한 글을 지금 글과 같게 심는다.
    const lang = (l: "ko" | "en" | "es") => ({ title: text.title[l], subhead: "", body: text.body[l] });
    Object.assign(base, { checkedText: text, proofItems: [], proofBlocked: false, proofStatus: "done", proofCheckedText: { ko: lang("ko"), en: lang("en"), es: lang("es") } });
  }
  await news(slug).set(base);
}

async function openDesk(page: Page, slug: string, status: string) {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug} · ${status}`)).toBeVisible();
}

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

test("① ② 초안 — '-다.' 노랑 · [발행] 켜짐 · 고치기 · 그대로 두기", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261219-style1";
  await seed(slug, "draft", [
    { type: "lead", text: "이즈나가 첫 차트 1위에 올랐다. 팬들이 모였습니다." },
    { type: "paragraph", text: "Crown Score 는 812점입니다." },
    { type: "closer", text: "다음 발표가 기다려진다." },
  ]);
  // 서버(onNewsCheck)가 처음 검사하며 노랑 둘을 적는다 — 시험 서버는 AI 가 꺼져 있어 코드 검사 노랑만.
  await expect.poll(async () => ((await news(slug).get()).get("proofItems") ?? []).length, { timeout: 30_000 }).toBe(2);

  await openDesk(page, slug, "draft");
  const rows = page.getByTestId("proof-item");
  await expect(rows).toHaveCount(2);
  const lead = page.locator('[data-testid="proof-item"][data-proof-field="body.0"]');
  const closer = page.locator('[data-testid="proof-item"][data-proof-field="body.2"]');
  await expect(lead.getByTestId("proof-lang")).toHaveText("KO");
  await expect(lead.getByTestId("proof-original")).toHaveText("올랐다.");
  await expect(lead.getByTestId("proof-suggestion")).toHaveText("올랐습니다.");
  await expect(lead.getByTestId("proof-reason")).toHaveText("기사 본문 문장은 '-습니다'로 끝냅니다");
  await expect(closer.getByTestId("proof-suggestion")).toHaveText("기다려집니다.");
  // 노랑은 발행을 막지 않는다(D-168) — 단추는 켜져 있고 남은 수를 보인다(기존 문구)
  const publish = page.getByTestId("publish-article");
  await expect(publish).toBeEnabled();
  await expect(publish).toContainText("2");
  await page.screenshot({ path: `${SHOTS}/1-draft-yellow.png`, fullPage: true });

  // ② [제안대로 고치기] — 본문이 "-습니다"로 · 그 줄이 사라진다
  await lead.getByTestId("proof-fix").click();
  await expect.poll(async () => (await news(slug).get()).get("body.ko")[0].text, { timeout: 20_000 }).toBe("이즈나가 첫 차트 1위에 올랐습니다. 팬들이 모였습니다.");
  await expect(rows).toHaveCount(1, { timeout: 30_000 });
  // [그대로 두기] — 노랑 칸이 사라진다 · 글은 그대로
  await closer.getByTestId("proof-keep").click();
  await expect(page.getByTestId("editor-proof")).toHaveCount(0, { timeout: 20_000 });
  expect((await news(slug).get()).get("body.ko")[2].text).toBe("다음 발표가 기다려진다.");
  await page.screenshot({ path: `${SHOTS}/2-draft-resolved.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("③ 발행된 기사 — 본문을 '-다.'로 고쳐 저장하면 고친 판에 노랑 · 지면은 그대로", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261219-style2";
  await seed(slug, "published", [
    { type: "lead", text: "이즈나가 1위에 올랐습니다." },
    { type: "closer", text: "무대는 이어집니다." },
  ]);
  await openDesk(page, slug, "published");
  await page.getByTestId("editor-paper").getByTestId("edit-block").nth(1).getByTestId("edit-block-text").fill("무대는 이어진다.");
  await page.getByTestId("save-article").click();
  await expect.poll(async () => ((await revision(slug).get()).get("proofItems") ?? []).map((i: { original: string }) => i.original), { timeout: 30_000 }).toEqual(["이어진다."]);
  const row = page.getByTestId("proof-item");
  await expect(row).toHaveCount(1, { timeout: 30_000 });
  await expect(row.getByTestId("proof-suggestion")).toHaveText("이어집니다.");
  await expect(page.getByTestId("republish-article")).toBeEnabled();
  expect((await news(slug).get()).get("body.ko")[1].text).toBe("무대는 이어집니다.");
  await page.screenshot({ path: `${SHOTS}/3-revision-yellow.png`, fullPage: true });
  expect(errors).toEqual([]);
});
