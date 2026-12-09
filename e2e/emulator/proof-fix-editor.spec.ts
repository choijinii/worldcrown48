/**
 * PROOF-FIX-1 — 발행된 기사를 열어도 노랑 칸이 보이고, [다시 발행]이 막히면 이유가 보인다 (에뮬레이터 · 바깥 사이트를 부르지 않는다).
 * 원장 D-126(노랑 = [제안대로 고치기] · [그대로 두기]) · D-133(빨강 0 · 노랑 처리 끝이어야 [다시 발행]).
 *
 *   A 발행된 외신 기사 + 남은 노랑 2줄
 *     ① 편집기를 열면 노랑 칸 2줄(언어 · 원문 → 제안 · 이유 · 단추 둘)
 *     ② 사진을 고르면 고친 판이 생기지만 [다시 발행]은 꺼져 있고 이유 줄이 보인다(KO · EN · ES)
 *     ③ [제안대로 고치기] → 서버가 글을 고침 · 줄이 사라짐 · 아직 한 줄 남아 그대로 막힘
 *     ④ [그대로 두기] → 노랑 칸이 사라짐 · 이유 줄 사라짐 · [다시 발행] 켜짐
 *     ⑤ [다시 발행] → 지면에 사진 + 고친 시각
 *   B 화면은 통과로 봤는데 서버가 거절(blocked) → 이유 줄이 보인다(말없이 지나가지 않는다)
 *   C 초안 — 노랑이 남으면 [발행] 꺼짐 · [그대로 두기] 뒤 켜짐
 */
import { mkdirSync, readFileSync } from "node:fs";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { adminApp, collectConsoleErrors, db, dismissConsent, fixture, resetEmulators, signInAsAdmin, storageUrl } from "./helpers";

const SHOTS = "test-results-emulator/proof-fix-editor";
mkdirSync(SHOTS, { recursive: true });

const LANGS = ["ko", "en", "es"] as const;
const COPY = {
  ko: { fix: "제안대로 고치기", keep: "그대로 두기", blocked: "처리하지 않은 경고가 남아 있어 다시 발행할 수 없습니다. 위쪽 경고를 모두 처리해 주세요." },
  en: { fix: "Apply suggestion", keep: "Keep as is", blocked: "Can't republish yet: some warnings are still open. Resolve every warning above first." },
  es: { fix: "Aplicar sugerencia", keep: "Dejar como está", blocked: "Aún no se puede volver a publicar: quedan avisos sin resolver. Resuelve primero todos los avisos de arriba." },
} as const;

const news = (slug: string) => db().collection("news").doc(slug);

const TEXT = {
  title: { ko: "새 음반  소식", en: "New album news", es: "Noticias del nuevo álbum" },
  subhead: { ko: "", en: "", es: "" },
  body: {
    ko: [{ type: "lead", text: "새 음반이 나왔다." }, { type: "paragraph", text: "팬들이 반겼다." }],
    en: [{ type: "lead", text: "A new album is out." }, { type: "paragraph", text: "Fans welcomed it." }],
    es: [{ type: "lead", text: "Salió un nuevo álbum." }, { type: "paragraph", text: "Los fans lo recibieron bien." }],
  },
};
const langText = (l: (typeof LANGS)[number]) => ({ title: TEXT.title[l], subhead: TEXT.subhead[l], body: TEXT.body[l] });
const yellow = (lang: string, field: string, original: string, suggestion: string, reason: string) => ({
  id: `${lang}|${field}|${original}|${suggestion}`,
  lang,
  field,
  original,
  suggestion,
  reason,
  state: "open",
});
const Y_KO = yellow("ko", "title", "음반  소식", "음반 소식", "이중 띄어쓰기 오류.");
const Y_EN = yellow("en", "body.1", "welcomed it", "welcomed it warmly", "원문과 뜻이 달라짐.");

/** 검사가 끝난 외신 기사 한 건 — 서버가 다시 검사하지 않도록 검사한 글(checkedText · proofCheckedText)을 지금 글과 같게 심는다. */
async function seedPress(slug: string, status: "published" | "draft", proof: { items: unknown[]; blocked: boolean }) {
  await news(slug).set({
    slug,
    status,
    template: "column",
    origin: "cron_press",
    category: "kpop",
    sources: [],
    photoKeyword: "chart",
    rewriteCount: 0,
    ...TEXT,
    evidence: { asOf: "", stats: [] },
    checkWarnings: [],
    checkedText: TEXT,
    checkBlocked: false,
    proofItems: proof.items,
    proofCheckedText: { ko: langText("ko"), en: langText("en"), es: langText("es") },
    proofBlocked: proof.blocked,
    proofStatus: "done",
    createdAt: Timestamp.now(),
    publishedAt: status === "published" ? Timestamp.now() : null,
  });
}

async function seedPhoto(name: string, fix: string): Promise<{ id: string; url: string }> {
  const id = `kpop_chart_${name}`;
  const path = `news-default/kpop/chart/_d/${name}.jpg`;
  const thumbPath = `news-default/kpop/chart/_t/${name}.jpg`;
  const bucket = adminApp().storage().bucket();
  const bytes = readFileSync(fixture(fix));
  await bucket.file(path).save(bytes, { contentType: "image/jpeg" });
  await bucket.file(thumbPath).save(bytes, { contentType: "image/jpeg" });
  await db().collection("news_default_photos").doc(id).set({
    photoId: id,
    category: "kpop",
    keyword: "chart",
    file: `${name}.jpg`,
    url: storageUrl(path),
    thumbUrl: storageUrl(thumbPath),
    originalPath: `news-default/kpop/chart/${name}.jpg`,
    author: "Alice",
    license: "by",
    licenseVersion: "2.0",
    licenseName: "CC BY 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    sourcePageUrl: `https://photos.example.com/${name}`,
    title: name,
    source: "flickr",
  });
  return { id, url: storageUrl(path) };
}

async function openDesk(page: Page, slug: string, lang: (typeof LANGS)[number] = "ko") {
  await page.goto(`/admin/newsdesk?lang=${lang}`);
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
}

test.beforeEach(async () => {
  await resetEmulators();
  await db().collection("categories").doc("KPOP").set({ name: { ko: "K-POP", en: "K-POP", es: "K-POP" }, status: "live", phase: 1, order: 1 });
});

test("A 발행된 기사 — 노랑 칸 · 막힌 이유(KO · EN · ES) · 고치기 · 그대로 두기 · 다시 발행", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectConsoleErrors(page);
  const slug = "proof-fix-a";
  const photo = await seedPhoto("a", "01.jpg");
  await seedPress(slug, "published", { items: [Y_KO, Y_EN], blocked: true });

  // ① 발행된 기사를 열어도 노랑 칸이 보인다
  await openDesk(page, slug);
  await expect(page.getByTestId("press-photo-box")).toBeVisible();
  const rows = page.getByTestId("proof-item");
  await expect(rows).toHaveCount(2);
  const ko = page.locator(`[data-testid="proof-item"][data-proof-id="${Y_KO.id}"]`);
  const en = page.locator(`[data-testid="proof-item"][data-proof-id="${Y_EN.id}"]`);
  await expect(ko.getByTestId("proof-lang")).toHaveText("KO");
  await expect(ko.getByTestId("proof-original")).toHaveText("음반  소식", { useInnerText: false });
  await expect(ko.getByTestId("proof-suggestion")).toHaveText("음반 소식");
  await expect(ko.getByTestId("proof-reason")).toHaveText("이중 띄어쓰기 오류.");
  await expect(en.getByTestId("proof-lang")).toHaveText("EN");
  await expect(ko.getByTestId("proof-fix")).toBeEnabled();
  await expect(ko.getByTestId("proof-keep")).toBeEnabled();
  // 고친 판이 아직 없다 — [다시 발행]은 꺼져 있고(내보낼 것이 없음) 이유 줄은 없다
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  await expect(page.getByTestId("republish-blocked")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/A1-proof-box-published.png`, fullPage: true });

  // ② 사진을 고르면 고친 판이 생긴다 — 노랑이 남아 [다시 발행]은 꺼진 채, 이유 줄이 보인다
  await page.getByTestId("press-photo-choose").click();
  await page.getByTestId(`press-photo-pick-${photo.id}`).click();
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", photo.id);
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  await expect(page.getByTestId("republish-blocked")).toHaveText(COPY.ko.blocked);
  expect((await news(slug).get()).get("photo") ?? null).toBeNull();
  for (const lang of LANGS) {
    await openDesk(page, slug, lang);
    await expect(page.getByTestId("republish-blocked")).toHaveText(COPY[lang].blocked, { timeout: 30_000 });
    await expect(page.getByTestId("proof-fix").first()).toHaveText(COPY[lang].fix);
    await expect(page.getByTestId("proof-keep").first()).toHaveText(COPY[lang].keep);
    await page.screenshot({ path: `${SHOTS}/A2-blocked-${lang}.png`, fullPage: true });
  }

  // ③ [제안대로 고치기] — 서버가 글을 고치고 그 줄이 사라진다. 한 줄이 남아 아직 막혀 있다.
  await openDesk(page, slug);
  await ko.getByTestId("proof-fix").click();
  await expect.poll(async () => (await news(slug).get()).get("title.ko"), { timeout: 20_000 }).toBe("새 음반 소식");
  await expect(rows).toHaveCount(1, { timeout: 30_000 });
  await expect(page.getByTestId("edit-title")).toHaveValue("새 음반 소식");
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  await expect(page.getByTestId("republish-blocked")).toHaveText(COPY.ko.blocked);

  // ④ [그대로 두기] — 글은 그대로 · 노랑 칸과 이유 줄이 사라지고 [다시 발행]이 켜진다
  await en.getByTestId("proof-keep").click();
  await expect.poll(async () => (await news(slug).get()).get("proofBlocked"), { timeout: 20_000 }).toBe(false);
  expect((await news(slug).get()).get("body.en")[1].text).toBe("Fans welcomed it.");
  await expect(page.getByTestId("editor-proof")).toHaveCount(0);
  await expect(page.getByTestId("republish-blocked")).toHaveCount(0);
  await expect(page.getByTestId("republish-article")).toBeEnabled();
  await page.screenshot({ path: `${SHOTS}/A4-all-resolved.png`, fullPage: true });

  // ⑤ [다시 발행] → 지면에 사진 + 고친 시각
  await page.getByTestId("republish-article").click();
  await expect.poll(async () => (await news(slug).get()).get("photo.photoId") ?? null, { timeout: 20_000 }).toBe(photo.id);
  expect((await db().collection("news_revisions").doc(slug).get()).exists).toBe(false);
  await expect(page.getByTestId("republish-blocked")).toHaveCount(0);
  await page.goto(`/news/${slug}?lang=ko`);
  await expect(page.getByTestId("article-photo").locator("img")).toHaveAttribute("src", photo.url, { timeout: 30_000 });
  await expect(page.getByTestId("revised-at")).toHaveText(/^고친 시각 \d{4}-\d\d-\d\d \d\d:\d\d KST$/);
  expect(errors).toEqual([]);
});

test("B 서버가 [다시 발행]을 거절하면 이유 줄이 보인다", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  const slug = "proof-fix-b";
  const photo = await seedPhoto("b", "02.jpg");
  // 화면이 볼 노랑 줄은 없는데 서버 칸은 막혀 있다 — 화면은 단추를 켜고, 서버가 blocked 로 거절한다.
  await seedPress(slug, "published", { items: [], blocked: true });
  await openDesk(page, slug);
  await page.getByTestId("press-photo-choose").click();
  await page.getByTestId(`press-photo-pick-${photo.id}`).click();
  await expect(page.getByTestId("republish-article")).toBeEnabled();
  await expect(page.getByTestId("republish-blocked")).toHaveCount(0);
  await page.getByTestId("republish-article").click();
  await expect(page.getByTestId("republish-blocked")).toHaveText(COPY.ko.blocked);
  expect((await news(slug).get()).get("photo") ?? null).toBeNull();
  expect((await db().collection("news_revisions").doc(slug).get()).exists).toBe(true);
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/B-server-blocked.png` });
  expect(errors).toEqual([]);
});

test("C 초안 — 노랑이 남으면 [발행] 꺼짐 · [그대로 두기] 뒤 켜짐", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  const slug = "proof-fix-c";
  await seedPress(slug, "draft", { items: [Y_EN], blocked: true });
  await openDesk(page, slug);
  await expect(page.getByTestId("proof-item")).toHaveCount(1);
  await expect(page.getByTestId("publish-article")).toBeDisabled();
  await page.getByTestId("proof-keep").click();
  await expect(page.getByTestId("editor-proof")).toHaveCount(0);
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("publish-article").click();
  await expect.poll(async () => (await news(slug).get()).get("status"), { timeout: 20_000 }).toBe("published");
  expect(errors).toEqual([]);
});
