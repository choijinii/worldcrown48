/**
 * NEWS-8 PR 1 — 뉴스데스크 편집기: 지운 조각 되돌리기 · 고르기 줄 닫기 · 나가기 경고 (지시서 §3 · §8 · §11 · 문구 §5). 1440 · 390.
 * 에뮬레이터 · AI 를 부르지 않는다(저장은 news 문서에 바로 쓰기 — 서버 검사가 끝나기를 기다리지 않는다).
 *
 *   ① 대표가 겪은 길 — ＋ → 아무것도 안 고름 → 그 줄의 − 는 꺼져 있고 문단은 그대로 · [닫기] · Esc · 바깥 누름 · ＋ 로 닫힘
 *   ② 글이 있는 문단을 − → "지웠습니다 · 되돌리기" → 세 언어 판 제자리 · 글 그대로 · 저장하면 줄이 사라진다
 *   ③ 문단 · 인포그래픽 · 요약 띠를 차례로 지움 → 거꾸로 세 번 되돌림(마지막은 ⌘/Ctrl+Z) — 처음과 같다
 *   ④ 저장 안 한 고침이 있으면 창 닫기 때 브라우저 경고(beforeunload) · 대기함에서 다른 초안을 고르면 브라우저 확인 창
 *      (대표 승인 문구 2026-12-15 · 취소 = 머묾 · 고침 그대로 · 확인 = 옮김 · 고침이 없으면 묻지 않음)
 *
 * [발행] · [다시 발행] · [경고 풀기] · [초안 만들기] · [다시 쓰기]는 누르지 않는다.
 * `bash scripts/e2e-emulator.sh e2e/emulator/news8-undo-close.spec.ts`
 */
import { mkdirSync } from "node:fs";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors, db, dismissConsent, expectNoConsoleErrors, expectNoForbiddenWords, resetEmulators, seedCategories, signInAsAdmin } from "./helpers";

const SHOTS = "outputs/news-8-pr1-evidence";
mkdirSync(SHOTS, { recursive: true });

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

const news = (slug: string) => db().collection("news").doc(slug);
type Block = Record<string, unknown>;
type L = "ko" | "en" | "es";
const FIG: Block = { type: "infographic", chart: "bar", title: "점수", items: [{ label: "가수 A", value: 812, highlight: true }, { label: "가수 B", value: 640 }] };
const BAND: Block = { type: "hero", kicker: "CHART", title: "가수 A 1위", subtitle: "12월 둘째 주" };
const seq = (l: L): Block[] => [
  { type: "lead", text: { ko: "팬 812명이 모였습니다.", en: "812 fans gathered.", es: "Se reunieron 812 fans." }[l] },
  { type: "paragraph", text: { ko: "대표가 쓰던 문단입니다.", en: "A paragraph in progress.", es: "Un párrafo en curso." }[l] },
  { ...FIG, title: { ko: "점수", en: "Score", es: "Puntuación" }[l] },
  { type: "paragraph", text: { ko: "1위는 812점입니다.", en: "First is 812.", es: "Primero 812." }[l] },
  { ...BAND, title: { ko: "가수 A 1위", en: "Singer A first", es: "Cantante A primero" }[l] },
  { type: "closer", text: { ko: "무대는 이어집니다.", en: "The stage goes on.", es: "El escenario sigue." }[l] },
];
const BODY = { ko: seq("ko"), en: seq("en"), es: seq("es") };

async function seed(slug: string, title = "가수 A 812점으로 1위", status: "draft" | "published" = "draft"): Promise<void> {
  const text = { title: { ko: title, en: "Singer A tops with 812", es: "Cantante A lidera con 812" }, subhead: { ko: "", en: "", es: "" }, body: BODY };
  await news(slug).set({
    slug,
    status,
    template: "result",
    origin: "cron_result",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-15 09:00 KST", stats: [{ label: "엔트리", value: "48" }] },
    draftSeed: { kind: "result", data: "근거 데이터: 1위 812 · 2위 640" },
    checkWarnings: [],
    checkBlocked: false,
    proofItems: [],
    proofBlocked: false,
    proofStatus: "done",
    publishedAt: status === "published" ? Timestamp.fromMillis(Date.now() - 60_000) : null,
    createdAt: Timestamp.fromMillis(Date.now()),
    ...text,
    checkedText: text,
  });
}

async function openDesk(page: Page, slug: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("draft-queue-row").first()).toBeVisible({ timeout: 30_000 });
  await pickDraft(page, slug);
}
async function pickDraft(page: Page, slug: string): Promise<void> {
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
}

const paper = (page: Page) => page.getByTestId("editor-paper");
const blockAt = (page: Page, i: number) => paper(page).getByTestId("edit-block").nth(i);
const types = async (page: Page) => paper(page).getByTestId("edit-block").evaluateAll((els) => els.map((e) => e.getAttribute("data-block-type")));
/** 보는 판의 조각마다 종류와 글(문단 글 · 그림 제목 · 띠 제목). */
const snapshot = async (page: Page) =>
  paper(page)
    .getByTestId("edit-block")
    .evaluateAll((els) =>
      els.map((e) => {
        const ta = e.querySelector("textarea");
        return `${e.getAttribute("data-block-type")}:${ta ? ta.value : (e.textContent ?? "").trim().slice(0, 40)}`;
      }),
    );
async function allLangs(page: Page): Promise<Record<L, string[]>> {
  const out = {} as Record<L, string[]>;
  for (const l of ["en", "es", "ko"] as L[]) {
    await page.getByTestId(`lang-tab-${l}`).click();
    out[l] = await snapshot(page);
  }
  return out;
}

for (const vp of [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]) {
  test(`① 대표가 겪은 길 — ＋ 를 열고 고르지 않으면 − 는 꺼짐 · [닫기] · Esc · 바깥 · ＋ 로 닫힘 (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261215-n8a${vp.name.slice(0, 3)}`;
    await seed(slug);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    const before = await snapshot(page);

    // 대표의 길 그대로: ＋ → 아무것도 안 고름 → 그 줄의 − (옛 코드에서는 문단이 사라졌다)
    await blockAt(page, 1).getByTestId("para-add").click();
    await expect(page.getByTestId("insert-menu")).toBeVisible();
    await expect(blockAt(page, 1).getByTestId("para-remove")).toBeDisabled();
    await page.screenshot({ path: `${SHOTS}/menu-open-minus-off-${vp.name}.png`, fullPage: true });
    await blockAt(page, 1).getByTestId("para-remove").click({ force: true });
    expect(await snapshot(page)).toEqual(before);

    // [닫기]
    await expect(page.getByTestId("insert-menu").getByTestId("insert-close")).toHaveText("닫기");
    await page.getByTestId("insert-menu").getByTestId("insert-close").click();
    await expect(page.getByTestId("insert-menu")).toHaveCount(0);
    await expect(blockAt(page, 1).getByTestId("para-remove")).toBeEnabled();
    // Esc
    await blockAt(page, 1).getByTestId("para-add").click();
    await expect(page.getByTestId("insert-menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("insert-menu")).toHaveCount(0);
    // 줄 바깥 누름(헤드라인 칸)
    await blockAt(page, 1).getByTestId("para-add").click();
    await expect(page.getByTestId("insert-menu")).toBeVisible();
    await page.getByTestId("editor-toolbar").click({ position: { x: 4, y: 4 } });
    await expect(page.getByTestId("insert-menu")).toHaveCount(0);
    // ＋ 다시 누르기
    await blockAt(page, 1).getByTestId("para-add").click();
    await blockAt(page, 1).getByTestId("para-add").click();
    await expect(page.getByTestId("insert-menu")).toHaveCount(0);

    // 새로 넣는 입력 칸에도 [닫기] — 열린 동안 − 꺼짐(NEWS-13 쪽지 D-182 — ＋ 의 인포그래픽은 빠져 사진 칸으로 본다)
    await blockAt(page, 3).getByTestId("para-add").click();
    await expect(page.getByTestId("insert-infographic")).toHaveCount(0);
    await page.getByTestId("insert-photo").click();
    await expect(page.getByTestId("photo-form")).toBeVisible();
    await expect(blockAt(page, 3).getByTestId("para-remove")).toBeDisabled();
    await page.screenshot({ path: `${SHOTS}/figure-form-close-${vp.name}.png`, fullPage: true });
    await page.getByTestId("photo-form").getByTestId("insert-close").click();
    await expect(page.getByTestId("photo-form")).toHaveCount(0);
    // 요약 띠는 이 기사에 이미 1개(상한) — 있는 띠를 눌러 여는 고치기 칸도 [닫기] · Esc 로 닫히고 − 는 꺼진다
    await blockAt(page, 4).getByTestId("edit-band").click();
    await expect(page.getByTestId("band-form")).toBeVisible();
    await expect(blockAt(page, 4).getByTestId("para-remove")).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("band-form")).toHaveCount(0);

    // 닫아도 글은 하나도 바뀌지 않는다 · 저장할 고침도 없다
    expect(await snapshot(page)).toEqual(before);
    await expect(page.getByTestId("undo-bar")).toHaveCount(0);
    await expectNoForbiddenWords(page);
    await expectNoConsoleErrors(errors);
  });

  test(`② 글이 있는 문단을 − → 지웠습니다 · 되돌리기 → 세 언어 제자리 · 저장하면 비움 (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261215-n8b${vp.name.slice(0, 3)}`;
    // NEWS-10(D-168) — 초안의 EN · ES 탭은 안내 한 줄만이라, 세 언어 판을 보는 이 시험은 발행된 기사로 한다(고침은 고친 판으로)
    await seed(slug, undefined, "published");
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    const start = await allLangs(page);

    await blockAt(page, 1).getByTestId("para-remove").click();
    expect(await types(page)).toEqual(["lead", "infographic", "paragraph", "hero", "closer"]);
    const bar = page.getByTestId("undo-bar");
    await expect(bar).toBeVisible();
    await expect(bar.getByTestId("undo-note")).toHaveText("지웠습니다");
    await expect(bar.getByTestId("undo-do")).toHaveText("되돌리기");
    await page.screenshot({ path: `${SHOTS}/undo-bar-${vp.name}.png`, fullPage: true });
    // 지면 아래에 붙는 줄 — 보이는 화면 그대로 한 장(전체 페이지 캡처는 붙는 줄 자리를 옮겨 그린다)
    // 시험 창은 동의 띠가 늦게 떠 아래를 덮는다(대표 화면은 동의를 마쳐 없음) — 닫고 찍는다.
    const reject = page.getByRole("button", { name: /Reject non-essential/ });
    await reject.click({ timeout: 5000 }).catch(() => undefined);
    await expect(reject).toHaveCount(0);
    await bar.scrollIntoViewIfNeeded();
    await expect(bar).toBeInViewport();
    await page.screenshot({ path: `${SHOTS}/undo-bar-view-${vp.name}.png` });
    // 다른 판에서도 빠졌다
    await page.getByTestId("lang-tab-es").click();
    expect(await types(page)).toEqual(["lead", "infographic", "paragraph", "hero", "closer"]);
    await page.getByTestId("lang-tab-ko").click();

    await bar.getByTestId("undo-do").click();
    await expect(page.getByTestId("undo-bar")).toHaveCount(0);
    expect(await allLangs(page)).toEqual(start);

    // 저장이 끝나면 되돌릴 목록은 비운다
    await blockAt(page, 3).getByTestId("para-remove").click();
    await expect(page.getByTestId("undo-bar")).toBeVisible();
    await page.getByTestId("save-article").click();
    await expect(page.getByText("저장되었습니다.")).toBeVisible();
    await expect(page.getByTestId("undo-bar")).toHaveCount(0);
    await expect
      .poll(async () => ((await db().collection("news_revisions").doc(slug).get()).data()?.body?.ko ?? []).map((b: Block) => b.type), { timeout: 20_000 })
      .toEqual(["lead", "paragraph", "infographic", "hero", "closer"]);
    await expectNoConsoleErrors(errors);
  });

  test(`③ 문단 · 인포그래픽 · 요약 띠를 차례로 지우고 거꾸로 세 번 되돌림 (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    const slug = `20261215-n8c${vp.name.slice(0, 3)}`;
    await seed(slug);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    const start = await allLangs(page);

    await blockAt(page, 3).getByTestId("para-remove").click(); // 문단
    await blockAt(page, 2).getByTestId("para-remove").click(); // 인포그래픽
    await blockAt(page, 2).getByTestId("para-remove").click(); // 요약 띠
    expect(await types(page)).toEqual(["lead", "paragraph", "closer"]);
    await page.screenshot({ path: `${SHOTS}/three-removed-${vp.name}.png`, fullPage: true });

    await page.getByTestId("undo-do").click();
    expect(await types(page)).toEqual(["lead", "paragraph", "hero", "closer"]);
    await page.getByTestId("undo-do").click();
    expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "hero", "closer"]);
    // 글 칸 안의 ⌘/Ctrl+Z 는 브라우저 글자 되돌리기 — 조각은 돌아오지 않는다
    await blockAt(page, 0).getByTestId("edit-block-text").focus();
    await page.keyboard.press("ControlOrMeta+z");
    expect(await types(page)).toEqual(["lead", "paragraph", "infographic", "hero", "closer"]);
    // 글 칸 밖(도구줄)에 초점을 두고 ⌘/Ctrl+Z — 마지막 하나
    await page.getByTestId("save-article").focus();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.getByTestId("undo-bar")).toHaveCount(0);
    expect(await allLangs(page)).toEqual(start);
    await page.screenshot({ path: `${SHOTS}/three-restored-${vp.name}.png`, fullPage: true });
    await expectNoConsoleErrors(errors);
  });

  test(`④ 저장 안 한 고침 — 대기함 다른 초안 고르기 확인 창 · 창 닫기 경고 (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const slug = `20261215-n8d${vp.name.slice(0, 3)}`;
    const other = `20261215-n8e${vp.name.slice(0, 3)}`;
    await seed(slug);
    await seed(other, "다른 초안 제목");
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);

    const seen: { type: string; message: string }[] = [];
    let answer: "dismiss" | "accept" = "dismiss";
    page.on("dialog", (d) => {
      seen.push({ type: d.type(), message: d.message() });
      void (answer === "accept" ? d.accept() : d.dismiss());
    });

    // 고침이 있으면 → 확인 창(승인 문구) → [취소] = 머묾 · 고침 그대로
    await blockAt(page, 1).getByTestId("edit-block-text").fill("저장하지 않은 고침");
    await page.locator(`[data-testid="draft-queue-row"][data-slug="${other}"] [data-testid="draft-queue-item"]`).click();
    await expect.poll(() => seen.length).toBe(1);
    await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
    expect(seen[0]).toEqual({ type: "confirm", message: "저장하지 않은 고침이 있습니다. 다른 기사로 옮기면 사라집니다. 옮길까요?" });
    await expect(page.getByTestId("edit-title")).not.toHaveValue("다른 초안 제목");
    await expect(blockAt(page, 1).getByTestId("edit-block-text")).toHaveValue("저장하지 않은 고침");
    await page.screenshot({ path: `${SHOTS}/leave-stay-${vp.name}.png`, fullPage: true });

    // [확인] = 옮김
    answer = "accept";
    await pickDraft(page, other);
    await expect.poll(() => seen.length).toBe(2);
    await expect(page.getByTestId("edit-title")).toHaveValue("다른 초안 제목");

    // 고침이 없으면 묻지 않고 옮긴다
    await pickDraft(page, slug);
    await expect(page.getByTestId("edit-title")).not.toHaveValue("다른 초안 제목");
    expect(seen).toHaveLength(2);

    // 고침을 다시 만들고 창을 닫으면 브라우저 기본 경고
    await blockAt(page, 1).getByTestId("edit-block-text").fill("저장하지 않은 고침 2");
    const closing = new Promise<string>((r) => page.once("dialog", (d) => r(d.type())));
    await page.close({ runBeforeUnload: true });
    expect(await closing).toBe("beforeunload");
  });
}
