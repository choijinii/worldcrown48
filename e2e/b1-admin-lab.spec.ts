/**
 * B-1 The Lab critical-path E2E (handoff §11.2 / §11.4).
 *
 * Flow under test (B-2 5-step): operator gate → STEP 1 (제목·카테고리·키워드·
 * Deadline, 다음 게이트) → STEP 2 채우기 → publish → Arena 링크 → featured → 삭제.
 *
 * Auth: global-setup hydrates storageState for the OPERATOR account — the
 * preview's NEXT_PUBLIC_ADMIN_UID MUST equal that user's uid or AdminAuthGuard
 * redirects to "/" (see CI secrets in .github/workflows/b1-e2e.yml).
 *
 * The aiFillContestants callable is STUBBED via page.route so the suite never
 * spends a real Claude token and never flakes on model latency (trap #10 ethos
 * extends to CI). Firestore writes are REAL against the preview project; the
 * afterEach cleanup + firebase-admin teardown keep it idempotent.
 *
 * afterEach enforces "Console errors must be 0" (§11.6).
 *
 * NOTE: authored to the D-1 E2E pattern; verified in CI (needs preview +
 * secrets), not on the local box.
 */
import { expect, test, type Page } from "@playwright/test";
import { stubManageTournament } from "./labManage";
import * as admin from "firebase-admin";
import { countE2EDrafts, deleteE2EDrafts, openFreshLabEditor } from "./labDrafts";
import { attachVideosToFirstSlots, fillAsVideoTournament, stubVideoInspector } from "./labVideos";
import { e2eMark } from "./e2eMark";
import { LAB_E2E_TITLE_PREFIX, labE2ETitle } from "../lib/ops/e2eLeftovers";
import { stubNameLookup } from "./stubNameLookup";

/**
 * 대회 이름 = "E2E Tournament #실행번호.회차.재시도" (대표 승인 2026-11-26). 고정 이름일 때는 실패한 시도가 남긴
 * 대회가 다음 시도의 목록에서 같은 이름 두 줄로 잡혀 시험을 깨뜨렸고, 깨진 시도가 또 대회를 남겼다(11-26 실서비스 12개).
 * 재시도마다 테스트 안에서 새로 정한다. 옛 고정 이름 초안도 정리 대상에 함께 넣는다.
 */
let TITLE = "E2E Tournament";
const OLD_TITLE = "E2E Tournament";

let consoleErrors: string[] = [];
const createdTournamentIds: string[] = [];

function loadServiceAccount(): admin.ServiceAccount | null {
  const raw = process.env.FIREBASE_ADMIN_SDK_KEY;
  if (!raw) return null;
  const decoded = raw.trim().startsWith("{")
    ? raw
    : Buffer.from(raw, "base64").toString("utf8");
  return JSON.parse(decoded) as admin.ServiceAccount;
}

function ensureAdmin(): typeof admin | null {
  if (admin.apps.length > 0) return admin;
  const sa = loadServiceAccount();
  if (!sa) return null;
  admin.initializeApp({ credential: admin.credential.cert(sa) });
  return admin;
}

/**
 * 48 fake suggestions — **일부러 옛 계약(`position`)으로 답한다.**
 *
 * PR-2에서 응답 스키마가 affiliation으로 바뀌었는데, 프론트는 머지 즉시 Vercel로
 * 나가고 functions는 사람이 따로 배포한다. 그 **배포 순서 창** 동안 배포된 옛
 * 함수는 여전히 position으로 답한다. 그때 클라이언트가 affiliation을 undefined로
 * 만들면 Firestore가 거부해 발행이 통째로 실패한다 — 실제로 이 테스트가 그걸
 * 잡았다. 스텁을 옛 계약에 고정해 그 창을 계속 지킨다.
 */
function fakeContestants() {
  return Array.from({ length: 48 }, (_, i) => ({
    name: `E2E Player ${i + 1}`,
    nationality: "KR",
    position: "FW",
    imageSearchKeyword: `e2e player ${i + 1}`,
  }));
}

/** Stub the Firebase callables so no real Claude call happens (B-2 5-step flow). */
async function stubAiFill(page: Page) {
  await stubNameLookup(page);
  await page.route("**/aiFillContestants*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      // onCall v2 wire format: the SDK reads the top-level `result`.
      body: JSON.stringify({ result: { contestants: fakeContestants() } }),
    });
  });
  // Publish translates title/description once — stub so no Claude call / console
  // noise. (translateMeta would otherwise fall back to the original silently.)
  await page.route("**/translateTournamentMeta*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          titleI18n: { ko: TITLE, en: TITLE, es: TITLE },
          descriptionI18n: { ko: "", en: "", es: "" },
        },
      }),
    });
  });
  // NAME-I18N-1 PR 2 — 발행 때 엔트리 이름 3언어도 한 번 받는다. 받은 이름을 그대로 돌려준다
  // (en = "EN " + 이름) — 발행이 결과를 엔트리 문서에 싣는지 아래에서 확인한다.
  await page.route("**/translateContestantNames*", async (route) => {
    const entries = (route.request().postDataJSON()?.data?.entries ?? []) as { name: string }[];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          nameI18n: entries.map((e) => ({ ko: e.name, en: `EN ${e.name}`, es: `EN ${e.name}` })),
          unsure: [],
          failed: [],
          mismatch: [],
        },
      }),
    });
  });
}

test.use({ viewport: { width: 1600, height: 1000 } }); // ≥1440 (DesktopOnly)

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
});

test.afterEach(async () => {
  expect(consoleErrors, "Console errors must be 0").toHaveLength(0);
});

test.afterAll(async () => {
  // EDITOR-FIX-1 — 발행이 중간에 실패하면 자동 저장된 초안이 남는다.
  await deleteE2EDrafts([OLD_TITLE, TITLE]);
  const a = ensureAdmin();
  if (!a) return;
  const db = a.firestore();
  // 이 시도가 발행한 대회 — 목록 줄을 못 찾고 실패했어도 이름으로 찾아 지운다(시험 계정 것만).
  if (TITLE.startsWith(LAB_E2E_TITLE_PREFIX) && process.env.TEST_UID) {
    const mine = await db.collection("tournaments").where("title", "==", TITLE).get();
    for (const d of mine.docs) {
      if (d.get("hostUid") === process.env.TEST_UID && !createdTournamentIds.includes(d.id)) createdTournamentIds.push(d.id);
    }
  }
  for (const id of createdTournamentIds) {
    const cs = await db
      .collection("contestants")
      .where("tournamentId", "==", id)
      .get();
    const batch = db.batch();
    cs.forEach((d) => batch.delete(d.ref));
    batch.delete(db.collection("tournaments").doc(id));
    await batch.commit();
  }
});

test.describe("B-1 The Lab — operator critical path", () => {
  // Park the whole suite until a real B-1 preview is configured. b1-e2e.yml
  // maps the B1_PREVIEW_URL secret → PREVIEW_URL; with neither set, the spec
  // would otherwise hit playwright.config's localhost fallback and 404. Skipped
  // (not failed) keeps CI green; the B1_ secrets land post-merge on main.
  test.skip(
    !process.env.PREVIEW_URL,
    "B1_PREVIEW_URL not set — B-1 E2E parked until post-merge secret setup",
  );

  test("operator reaches the console (gate allows admin)", async ({ page }) => {
    await stubManageTournament(page);
    await page.goto("/admin/lab?lang=ko"); // §7: E2E ?lang=ko 강제 (한국어 셀렉터 정합)
    await expect(
      page.getByRole("heading", { name: "Tournament 만들기" }),
    ).toBeVisible();
  });

  test("STEP 1 (제목·카테고리·키워드·Deadline) → STEP 2 fill → publish → Arena 링크 → delete", async ({
    page,
  }, testInfo) => {
    TITLE = labE2ETitle({
      runId: process.env.GITHUB_RUN_ID,
      attempt: process.env.GITHUB_RUN_ATTEMPT,
      retry: testInfo.retry,
    });
    await stubAiFill(page);
    await stubVideoInspector(page, 2);
    // 앞선 실패 실행이 남긴 같은 제목 초안이 "발행 후 0건" 단언을 흐리지 않게 먼저 지운다.
    await deleteE2EDrafts([OLD_TITLE, TITLE]);
    await openFreshLabEditor(page); // §7 ?lang=ko · 초안 목록이 뜨면 [새로 시작]

    // STEP 1 — the 다음 button is the gate. It stays disabled until ①②④⑤ are met,
    // WITHOUT any AI call (핵심 AC#1: a hand-typed keyword is enough).
    const next = page.getByTestId("lab-next-button");
    await expect(next).toBeDisabled();

    await page.getByLabel("Tournament 제목").fill(TITLE);
    await page.getByLabel("카테고리").selectOption("KPOP");
    // Keyword typed by hand (no aiSuggestKeywords call) → satisfies ④.
    await page.getByLabel("키워드 추가").fill("e2e-keyword");
    await page.getByLabel("키워드 추가").press("Enter");
    await expect(page.getByTestId("keyword-chip")).toHaveText(/e2e-keyword/);
    // LAB-FIX-6 3-2 — 설명은 필수: 비어 있으면 아직 꺼져 있다.
    await expect(next).toBeDisabled();
    await page.getByTestId("lab-description").fill("E2E 시험 대회");
    // ⑤ Deadline defaults to the +7d preset, so the gate now opens.
    await expect(next).toBeEnabled();
    await next.click();

    // STEP 2 — [🎬 동영상 생성]으로 48칸을 스텁에서 채운다 → Publish 활성.
    // LAB-UX-1에서 부품 버튼(fill-all-button)이 사라지고 결과물 2버튼이 됐다.
    // LAB-FIX-3 추가분(D-90) — 아래에서 검수기로 영상을 붙이므로 영상 대회로 시작한다. 견적 창은
    // [취소]해 유튜브 search 콜을 한 번도 안 쓴다 — E2E가 프리뷰의 하루 100콜 버킷을 갉아먹으면 안 된다.
    await fillAsVideoTournament(page);
    await expect(page.getByTestId("contestant-grid")).toBeVisible();
    await expect(page.getByTestId("lab-step2-counter")).toContainText("48/48");
    const publish = page.getByRole("button", { name: /토너먼트 생성 \(48\/48\)/ });
    // THUMB-1 — 대표 매치 A·B 를 고르기 전에는 48칸이 다 차도 잠긴다(원장 D-35).
    await expect(publish).toBeDisabled();
    await attachVideosToFirstSlots(page, 2);
    await page.getByTestId("contestant-pick-0").click();
    await page.getByTestId("contestant-pick-1").click();
    await expect(publish).toBeEnabled();
    // EDITOR-FIX-1 — 발행 전에 초안이 실제로 서버에 있어야 "발행 후 0건"이 뜻을 갖는다.
    await expect(page.getByTestId("draft-save-status")).toHaveAttribute("data-status", "saved", {
      timeout: 15_000,
    });
    expect(await countE2EDrafts(TITLE)).toBeGreaterThan(0);
    await publish.click();
    // IMAGE-1(D-77 보충) — [토너먼트 생성]은 마지막 확인창을 연다. 체크 3칸을 다 해야 [발행하기]가 켜진다.
    await expect(page.getByTestId("publish-confirm")).toBeVisible();
    await expect(page.getByTestId("confirm-publish")).toBeDisabled();
    for (const n of [1, 2, 3]) await page.getByTestId(`confirm-check-${n}`).check();
    await page.getByTestId("confirm-publish").click();

    // OPS-FIX-1 · 원장 D-66 — 화면으로 발행한 대회는 처음부터 시험 표시를 달 수 없다. 발행 **직후**(목록 확인보다
    // 먼저) 이름으로 찾아 붙인다 — 뒤 단계가 실패해도 실서비스 목록(isPublicTournament)에서 빠지고 전역 마무리가
    // 나이를 보고 치운다(대표 승인 2026-11-26 · 예전엔 목록 줄 확인 뒤에 붙여 실패한 시도가 표시 없이 남았다).
    const markApp = ensureAdmin();
    let newId: string | undefined;
    if (markApp && process.env.TEST_UID) {
      const fs = markApp.firestore();
      await expect
        .poll(async () => {
          const q = await fs.collection("tournaments").where("title", "==", TITLE).get();
          newId = q.docs.find((d) => d.get("hostUid") === process.env.TEST_UID)?.id;
          return newId ?? "";
        }, { timeout: 30_000 })
        .not.toBe("");
      await fs.collection("tournaments").doc(newId!).update(e2eMark());
      createdTournamentIds.push(newId!);
    }

    // The new Tournament shows in the list.
    const row = page
      .locator('[data-testid^="tournament-row-"]')
      .filter({ hasText: TITLE });
    await expect(row).toBeVisible();

    // EDITOR-FIX-1 — 발행이 성공하면 같은 배치에서 초안이 지워진다.
    await expect.poll(() => countE2EDrafts(TITLE)).toBe(0);

    // 목록 줄이 방금 발행한 그 대회다.
    const rowId = (await row.getAttribute("data-testid"))?.replace("tournament-row-", "");
    if (newId) expect(rowId).toBe(newId);
    else newId = rowId;

    // THUMB-1 — 게시된 대회에 대표 매치가 contestant id 로 실린다(1번·2번 · 기본 위치 50).
    const adminApp = ensureAdmin();
    if (adminApp && newId) {
      const fs = adminApp.firestore();
      const t = (await fs.collection("tournaments").doc(newId).get()).data();
      expect(t?.thumbnailPair).toMatchObject({ aPos: 50, bPos: 50 });
      const a = (await fs.collection("contestants").doc(t!.thumbnailPair.a).get()).data();
      const b = (await fs.collection("contestants").doc(t!.thumbnailPair.b).get()).data();
      expect([a?.order, b?.order]).toEqual([1, 2]);
      // NAME-I18N-1 — 발행이 이름 3언어를 엔트리 문서에 싣는다(name 은 그대로 · 1번 칸 = 붙인 영상 A).
      expect(a?.name).toBe("E2E Video A");
      expect(a?.nameI18n).toEqual({ ko: "E2E Video A", en: "EN E2E Video A", es: "EN E2E Video A" });
    }

    // NAME-I18N-1 PR 2 — "이름 언어" 칸: 48명이 보이고, 영어를 고치면 es 가 따라가고, 저장된다.
    if (newId) {
      await row.getByTestId(`names-toggle-${newId}`).click();
      const panel = page.getByTestId(`name-panel-${newId}`);
      await expect(panel.locator('[data-testid^="name-row-"]')).toHaveCount(48);
      const en1 = panel.getByLabel("E2E Video A 영어 이름");
      await expect(en1).toHaveValue("EN E2E Video A");
      await en1.fill("Player One");
      await expect(panel.getByLabel("E2E Video A 스페인어 이름")).toHaveValue("Player One");
      await panel.getByRole("button", { name: "이름 저장" }).click();
      await expect(page.getByText(/이름을 저장했어요/)).toBeVisible();
      if (adminApp) {
        const fs = adminApp.firestore();
        await expect
          .poll(async () => {
            const q = await fs.collection("contestants").where("tournamentId", "==", newId).where("order", "==", 1).get();
            return q.docs[0]?.data().nameI18n;
          })
          .toEqual({ ko: "E2E Video A", en: "Player One", es: "Player One" });
      }
    }

    // AC#5 — "Arena에서 보기" links straight to /arena/{id}.
    if (newId) {
      await expect(row.getByTestId(`arena-link-${newId}`)).toHaveAttribute(
        "href",
        `/arena/${newId}`,
      );
    }

    // featured toggle → star fills.
    await row.getByRole("button", { name: /Feature/ }).click();
    await expect(row.getByRole("button", { name: /★ Featured/ })).toBeVisible();

    // ARENA-2 PR 3 (원장 D-86) — 참여 0명이면 [삭제] · [숨기기]. 숨기면 표시 '숨김' + [다시 보이기] + 대표 대회 표시 꺼짐.
    // (manageTournament 는 오가는 길만 가로챈다 — 판정·쓰기는 같은 저장 코드 · e2e/labManage.ts)
    if (newId) {
      await row.getByTestId(`hide-${newId}`).click();
      await expect(row.getByTestId(`admin-confirm-${newId}`)).toContainText("이 Tournament를 모든 화면에서 숨겨요.");
      await row.getByRole("button", { name: "숨기기 확인" }).click();
      await expect(row.getByTestId(`badge-hidden-${newId}`)).toHaveText("숨김");
      await expect(row.getByRole("button", { name: /☆ Feature/ })).toBeDisabled();
      await row.getByTestId(`unhide-${newId}`).click();
      await expect(row.getByTestId(`badge-hidden-${newId}`)).toHaveCount(0);
      await expect(row.getByTestId(`hide-${newId}`)).toBeVisible();
    }

    // delete → 안내 → confirm → row gone.
    await row.getByRole("button", { name: `${TITLE} 삭제` }).click();
    await expect(row).toContainText("이 Tournament와 딸린 기록을 모두 지워요. 되돌릴 수 없어요.");
    await row.getByRole("button", { name: "삭제 확인" }).click();
    await expect(row).toHaveCount(0);
  });
});
