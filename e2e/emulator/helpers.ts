/**
 * 에뮬레이터 E2E 공용 (IMAGE-1 PR 1).
 *
 * firebase emulators:exec 가 FIRESTORE_EMULATOR_HOST · FIREBASE_AUTH_EMULATOR_HOST ·
 * FIREBASE_STORAGE_EMULATOR_HOST 를 채워 준다 — admin SDK 는 그 값을 보고 에뮬레이터만 부른다.
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as admin from "firebase-admin";
import { expect, type Page } from "@playwright/test";

export const PROJECT_ID = "demo-wc48";
export const BUCKET = "demo-wc48.appspot.com";
export const ADMIN_UID = process.env.E2E_ADMIN_UID ?? "e2e-admin";
export const FIXTURES = join(__dirname, "..", "fixtures", "entry-images");
export const fixture = (name: string) => join(FIXTURES, name);
export const FIXTURE_48 = Array.from({ length: 48 }, (_, i) => fixture(`${String(i + 1).padStart(2, "0")}.jpg`));

export function adminApp(): admin.app.App {
  if (admin.apps.length === 0) admin.initializeApp({ projectId: PROJECT_ID, storageBucket: BUCKET });
  return admin.app();
}
export const db = () => adminApp().firestore();

/** 에뮬레이터 전체 비우기(시험 사이 독립). */
export async function resetEmulators(): Promise<void> {
  const fs = process.env.FIRESTORE_EMULATOR_HOST;
  if (fs) await fetch(`http://${fs}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: "DELETE" });
  const [files] = await adminApp().storage().bucket().getFiles().catch(() => [[]] as never);
  await Promise.all((files as { delete: () => Promise<unknown> }[]).map((f) => f.delete().catch(() => undefined)));
}

/** 편집기 1단계에 필요한 카테고리 하나(K-POP · live). */
export async function seedCategories(): Promise<void> {
  await db().collection("categories").doc("KPOP").set({
    name: { ko: "K-POP", en: "K-POP", es: "K-POP" },
    status: "live",
    phase: 1,
    order: 1,
  });
}

/** [다시 발행] 뒤 사진 칸이 부르는 "고친 판 읽기"를 늦추는 시간 — 끝나기 전에 페이지를 떠나면 반드시 드러나게. */
export const REVISION_READ_DELAY_MS = 2000;

/**
 * 뉴스데스크 [다시 발행]을 누른다.
 *
 * 사진 칸은 [다시 발행] 때 서버를 두 번 부른다(republishArticle → getArticleRevision · PressPhotoBox run()).
 * 기사 문서는 첫 번째 부르기 안에서 바뀌므로, DB 만 보고 곧바로 page.goto 하면 떠나는 페이지의 요청이 끊겨
 * Firebase 가 "internal" · "Response is not valid JSON object" 를 콘솔 오류로 찍는다(press3-photo A ·
 * photo-all-articles B 가 가끔 깨진 원인 · 2026-12-13 확정). 그 틈을 늘 드러나게 "고친 판 읽기"를 일부러 늦추고,
 * 그 답이 올 때까지(사진 칸이 할 일을 다 마칠 때까지) 기다렸다가 돌아간다 — 그 뒤에는 페이지를 떠나도 끊길 요청이 없다.
 */
export async function clickRepublish(page: Page): Promise<void> {
  const isRevisionRead = (url: string) => /\/getArticleRevision$/.test(new URL(url).pathname);
  await page.route((url) => isRevisionRead(url.href), async (route) => {
    await new Promise((r) => setTimeout(r, REVISION_READ_DELAY_MS));
    await route.continue();
  });
  const settled = page.waitForResponse((r) => isRevisionRead(r.url()) && r.request().method() === "POST", { timeout: 30_000 });
  await page.getByTestId("republish-article").click();
  await settled;
}

/** 뉴스데스크 머리의 두 읽기("오늘 자동 초안" · "이번 달 외신 금액")를 늦추는 시간 — 끝나기 전에 페이지를 떠나면 반드시 드러나게. */
export const DESK_SETTINGS_READ_DELAY_MS = 2000;

/**
 * 뉴스데스크 머리가 함께 부르는 두 서버 기능을 지켜본다 — getNewsSettings("오늘 자동 초안" 칸 · 화면 함수 이름은
 * getAutoDraftStatus)와 getPressUsage("이번 달 외신 금액" 칸).
 *
 * 뉴스데스크는 처음 열릴 때, 그리고 대기함 기사 수가 바뀔 때마다 이 둘을 한꺼번에 다시 부른다. 시험이 서버로 초안을
 * 만들면(열린 대기함 0 → 1건) 곧바로 다시 부르는데, 그 답을 기다리지 않고 page.goto 하면 떠나는 페이지의 요청이
 * 끊겨(net::ERR_ABORTED) Firebase 가 "[NewsDesk] getAutoDraftStatus FirebaseError: internal"(또는 getPressUsage)을
 * 콘솔 오류로 찍는다(press2-desk-screen ① 이 가끔 깨진 원인 · 2026-12-14 늦춤 재현으로 확정 · FLAKY-3(2026-12-22)에서
 * getPressUsage 만 4초 늦추면 10번 중 10번 깨지는 것을 보고 함께 기다리게 함). 그 틈을 늘 드러나게 두 답을 일부러 늦추고,
 *   · idle()            — 두 읽기 중 지금 가는 중인 요청이 하나도 없을 때까지 기다린다(페이지를 떠나기 전).
 *   · started()         — 지금까지 시작된 "오늘 자동 초안" 읽기 수(다시 읽기가 시작됐다는 신호).
 *   · idleAfter(n)      — 그 수가 n 개를 넘은 뒤(새로 부른 것까지) 두 읽기가 모두 답을 받을 때까지 기다린다.
 */
export async function watchDeskSettingsReads(page: Page) {
  const pathOf = (url: string) => new URL(url).pathname;
  const isSettings = (url: string) => /\/getNewsSettings$/.test(pathOf(url));
  const isRead = (url: string) => /\/(getNewsSettings|getPressUsage)$/.test(pathOf(url));
  let started = 0;
  let inFlight = 0;
  await page.route((url) => isRead(url.href), async (route) => {
    await new Promise((r) => setTimeout(r, DESK_SETTINGS_READ_DELAY_MS));
    await route.continue().catch(() => undefined);
  });
  page.on("request", (r) => {
    if (isRead(r.url()) && r.method() === "POST") {
      if (isSettings(r.url())) started += 1;
      inFlight += 1;
    }
  });
  const done = (r: { url(): string; method(): string }) => {
    if (isRead(r.url()) && r.method() === "POST") inFlight -= 1;
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  const idle = () => expect.poll(() => inFlight, { timeout: 30_000 }).toBe(0);
  return {
    idle,
    started: () => started,
    idleAfter: async (n: number) => {
      await expect.poll(() => started, { timeout: 30_000 }).toBeGreaterThan(n);
      await idle();
    },
  };
}

/** 콘솔 오류를 모은다 — 끝에 `expect(errors).toHaveLength(0)`. */
export function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  // FLAKY-FIX(2026-12-12) — 시험이 시작한 페이지 이동(주소 이동 요청 → 새 페이지가 들어설 때까지)이 진행 중인가.
  let leaving = false;
  page.on("request", (r) => {
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) leaving = true;
  });
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) leaving = false;
  });
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    // Next.js 링크 미리 받기(prefetch)가 시험의 page.goto 로 끊기면 "Failed to fetch RSC payload … Falling back to browser
    // navigation" 이 콘솔 오류로 찍힌다 — 화면은 그냥 주소로 이동해 사용자에게 보이는 결함이 없다. 실서비스 판 시험
    // (pitch · arena2-home · thumb1-pitch · nd1 · a1-i18n · hf3)과 같은 예외이고 이 문구에만 좁힌다
    // (PITCH-2 ⑭ 가 3번 중 2번 이 한 줄로 실패 — 2026-11-19 반복 실행으로 확인).
    if (/Failed to fetch RSC payload/i.test(m.text())) return;
    // 시험이 다른 주소로 넘어가면 브라우저가 떠나는 페이지의 Firestore 연결을 끊는다(ERR_ABORTED). 컴퓨터가 바쁘면
    // 페이지가 사라지기 전 1~5ms 사이에 Firestore 가 "Could not reach Cloud Firestore backend" 를 찍는다 — 떠난
    // 페이지의 흔적이라 팬이 보는 결함이 아니다(beta-gate-2 ⑦ 가 가끔 깨진 원인 · 2026-12-12 기록으로 확인 ·
    // e2e/emulator/console-errors-helper.spec.ts). 이동 중일 때 그 문구만 뺀다 — 머무는 페이지에서 찍히면 그대로 잡는다.
    if (leaving && /Could not reach Cloud Firestore backend/.test(m.text())) return;
    errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

/** 관리자(e2e-admin)로 로그인 — 앱의 에뮬레이터 전용 손잡이(lib/firebase.ts)로 토큰을 넣는다. */
export async function signInAsAdmin(page: Page): Promise<void> {
  // 실서비스 운영자 계정처럼 관리자 표시(admin: true)를 단다 — storage.rules 그림 쓰기 조건(D-77 보충).
  const token = await adminApp().auth().createCustomToken(ADMIN_UID, { admin: true });
  await page.waitForFunction(() => typeof (window as unknown as { __wc48SignIn?: unknown }).__wc48SignIn === "function");
  await page.evaluate(async (t) => {
    await (window as unknown as { __wc48SignIn: (x: string) => Promise<unknown> }).__wc48SignIn(t);
  }, token);
}

/** 쿠키 동의 바가 아래를 덮지 않게 동의 흔적을 미리 둔다(필수만). */
export async function dismissConsent(page: Page): Promise<void> {
  await page.getByTestId("consent-bar-reject").or(page.getByTestId("consent-reject")).first().click({ timeout: 3000 }).catch(() => undefined);
}

/** 바깥 사이트 대신 쓰는 로컬 가짜 그림 서버. */
export async function startFakeImageServer(): Promise<{ base: string; close: () => Promise<void> }> {
  const server: Server = createServer((req, res) => {
    const url = req.url ?? "";
    if (url.startsWith("/img/")) {
      const name = url.slice(5).split("?")[0];
      try {
        const body = readFileSync(fixture(name));
        res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": body.length });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end();
      }
    } else if (url.startsWith("/page.html")) {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end("<html><body>not an image</body></html>");
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    base,
    close: () =>
      new Promise<void>((r) => {
        server.closeAllConnections();
        server.close(() => r());
      }),
  };
}

/** 편집기 AI 콜러블(번역 · 이름 3언어)은 이 판에서 부르지 않는다 — 원문 그대로 돌려준다. */
export async function stubAiCallables(page: Page): Promise<void> {
  await page.route(/\/translateTournamentMeta$/, async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as { data?: { title?: string; description?: string } };
    const t = body.data?.title ?? "";
    const d = body.data?.description ?? "";
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ result: { titleI18n: { ko: t, en: t, es: t }, descriptionI18n: { ko: d, en: d, es: d } } }),
    });
  });
  await page.route(/\/translateContestantNames$/, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ result: { names: [] } }) }),
  );
  await stubNameLookup(page);
}

/**
 * ENTRY-NAME 화면 PR A (D-170) — 채운 뒤 공식 이름 찾기를 가짜로: 모든 칸 "이름 확인 필요"(못 찾음).
 * 이름 찾기가 주제가 아닌 시험이 진짜 함수의 분당 5번 한도(인스턴스 메모리 · 시험 사이에 남음)에 걸리지 않게.
 * 진짜 함수를 쓰는 시험(entry-name-screen-a)은 `page.unroute(LOOKUP_ROUTE)` 로 뗀다.
 */
export const LOOKUP_ROUTE = /\/lookupOfficialNames$/;
export async function stubNameLookup(page: Page): Promise<void> {
  await page.route(LOOKUP_ROUTE, async (route) => {
    const entries = (route.request().postDataJSON()?.data?.entries ?? []) as { name: string }[];
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        result: { results: entries.map((e) => ({ ko: e.name, en: "", status: "check", source: "none", reason: "not-found" })), budgetReached: false },
      }),
    });
  });
}

export async function expectNoConsoleErrors(errors: string[]): Promise<void> {
  expect(errors, errors.join("\n")).toHaveLength(0);
}

// ── 시드 ──────────────────────────────────────────────────────────────────────

export const DRAFT_TITLE = "IMAGE-1 시험 대회";
export const MISMATCH_SLOT = 10;

/**
 * STEP 2 에 바로 들어가는 초안 — 48칸 이름.
 * 대회 종류(원장 D-90): "video"(기본) = 영상 대회 · 10번 칸만 영상(제목·채널이 이름과 다름 → 불일치) ·
 * "image" = 이미지 대회 · 영상 없음. `storeKind: false` 면 종류 칸 없이 심는다(옛 초안 — 칸에서 추론).
 */
export async function seedDraft(
  id = "e2eDraft1",
  kind: "video" | "image" = "video",
  { storeKind = true }: { storeKind?: boolean } = {},
): Promise<string> {
  const contestants = Array.from({ length: 48 }, (_, i) => ({
    name: `엔트리${String(i + 1).padStart(2, "0")}`,
    nationality: "KR",
    affiliation: `그룹${i + 1}`,
    imageSearchKeyword: "",
    ...(kind === "video" && i === MISMATCH_SLOT
      ? { videoId: "dQw4w9WgXcQ", videoStartSec: 0, videoEndSec: 15, videoSourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", videoTitle: "Other MV", videoChannel: "Other Channel" }
      : {}),
  }));
  await db().collection("tournamentDrafts").doc(id).set({
    hostUid: ADMIN_UID,
    schemaVersion: 1,
    step: 2,
    title: DRAFT_TITLE,
    category: "KPOP",
    description: "",
    keywords: ["시험"],
    campaignSlug: "",
    deadlineMs: Date.now() + 7 * 86_400_000,
    contestants,
    ...(storeKind ? { mediaKind: kind } : {}),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return id;
}

export const storageUrl = (path: string) =>
  `http://127.0.0.1:9199/v0/b/${BUCKET}/o/${encodeURIComponent(path)}?alt=media`;

/**
 * 발행된 그림 대회(엔트리 48개 전부 그림 · 출처 news.example.com) — 무대 · 표지 · 차트 · 카드 시험용.
 * 그림 파일은 대회 경로에 실제로 올린다(우리 Storage 복사본).
 */
export async function seedImageTournament(id = "imgT1"): Promise<{ id: string; contestantIds: string[] }> {
  const bucket = adminApp().storage().bucket();
  const contestantIds: string[] = [];
  const batch = db().batch();
  for (let i = 0; i < 48; i++) {
    const path = `entry-images/tournaments/${id}/${i}.jpg`;
    const body = readFileSync(FIXTURE_48[i]);
    await bucket.file(path).save(body, { contentType: "image/jpeg", resumable: false });
    await bucket.file(path.replace(/\.jpg$/, "_600.jpg")).save(body, { contentType: "image/jpeg", resumable: false });
    const cid = `${id}c${i}`;
    contestantIds.push(cid);
    batch.set(db().collection("contestants").doc(cid), {
      tournamentId: id,
      hostUid: ADMIN_UID,
      order: i + 1,
      name: `엔트리${String(i + 1).padStart(2, "0")}`,
      nationality: "KR",
      affiliation: "",
      imageSearchKeyword: "",
      media: {
        type: "image",
        image: {
          url: storageUrl(path),
          thumbUrl: storageUrl(path.replace(/\.jpg$/, "_600.jpg")),
          storagePath: path,
          origin: "url",
          sourceUrl: "https://news.example.com/a.jpg",
          sourcePage: "https://www.news.example.com/article/1",
          width: 1600,
          height: 900,
          addedAt: 1,
        },
      },
    });
  }
  batch.set(db().collection("tournaments").doc(id), {
    title: "IMAGE-1 그림 대회",
    titleI18n: { ko: "IMAGE-1 그림 대회", en: "IMAGE-1 Image Tournament", es: "IMAGE-1 Image Tournament" },
    description: { ko: "", en: "", es: "" },
    keywords: ["시험"],
    category: "KPOP",
    status: "active",
    hostUid: ADMIN_UID,
    tournamentDeadline: admin.firestore.Timestamp.fromMillis(Date.now() + 7 * 86_400_000),
    currentRound: 1,
    totalContestants: 48,
    settings: { aiNews: false, multiLang: false, showRanking: true },
    featured: true,
    entryUnit: "individual",
    thumbnailPair: { a: contestantIds[0], b: contestantIds[1], aPos: 50, bPos: 50 },
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return { id, contestantIds };
}

/** 금지 낱말(지시서 2-E) — 페이지 글자에 하나도 없어야 한다. "표"는 낱말일 때만(대표·표지는 괜찮다). */
export async function expectNoForbiddenWords(page: Page): Promise<void> {
  const text = await page.locator("body").innerText();
  const hits = [/투표/, /참가자/, /48명/, /월드컵/, /FIFA/, /\bVote\b/, /(^|\s)표(\s|$)/m, /팀 경로/].filter((re) => re.test(text));
  expect(hits.map(String), "금지 낱말").toEqual([]);
}

/** 유튜브 포스터(바깥 사이트)는 시험 그림으로 대신 준다 — CI 에서 바깥을 부르지 않는다. */
export async function stubYouTubeImages(page: Page): Promise<void> {
  await page.route(/i\.ytimg\.com/, (route) =>
    route.fulfill({ contentType: "image/jpeg", body: readFileSync(FIXTURE_48[0]) }),
  );
}

/** IMAGE-1 PR 3 — 영상 대회의 시험 영상 id(11자). 마지막 칸은 썸네일을 못 받는 영상(가짜 서버가 404). */
export const videoIdAt = (i: number) => (i === 47 ? "failThumb47" : `vid${String(i).padStart(2, "0")}AAAAAA`);

/**
 * 발행된 영상 대회(엔트리 48개 전부 유튜브 영상 · 대회 종류 칸 없음 = 옛 대회처럼 영상 대회로 본다).
 * 유튜브 포스터는 화면에서 stubYouTubeImages 로, 서버 카드 썸네일은 가짜 서버(YT_THUMB_BASE · 9312)로 대신한다.
 */
export async function seedVideoTournament(id = "vidT1"): Promise<{ id: string; contestantIds: string[] }> {
  const contestantIds: string[] = [];
  const batch = db().batch();
  for (let i = 0; i < 48; i++) {
    const cid = `${id}c${i}`;
    contestantIds.push(cid);
    batch.set(db().collection("contestants").doc(cid), {
      tournamentId: id,
      hostUid: ADMIN_UID,
      order: i + 1,
      name: `엔트리${String(i + 1).padStart(2, "0")}`,
      nationality: "KR",
      affiliation: "",
      imageSearchKeyword: "",
      media: {
        type: "embed",
        embed: { videoId: videoIdAt(i), start: 0, end: 15, sourceUrl: `https://www.youtube.com/watch?v=${videoIdAt(i)}` },
      },
    });
  }
  batch.set(db().collection("tournaments").doc(id), {
    title: "IMAGE-1 영상 대회",
    titleI18n: { ko: "IMAGE-1 영상 대회", en: "IMAGE-1 Video Tournament", es: "IMAGE-1 Video Tournament" },
    description: { ko: "", en: "", es: "" },
    keywords: ["시험"],
    category: "KPOP",
    status: "active",
    hostUid: ADMIN_UID,
    tournamentDeadline: admin.firestore.Timestamp.fromMillis(Date.now() + 7 * 86_400_000),
    currentRound: 1,
    totalContestants: 48,
    settings: { aiNews: false, multiLang: false, showRanking: true },
    featured: true,
    entryUnit: "individual",
    thumbnailPair: { a: contestantIds[0], b: contestantIds[1], aPos: 50, bPos: 50 },
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return { id, contestantIds };
}

/** 유튜브 재생기(바깥 사이트)는 시험에서 열지 않는다 — 재생기 틀은 빈 문서, 재생기 스크립트는 빈 스크립트로 대신한다. */
export async function stubYouTubePlayer(page: Page): Promise<void> {
  await page.route(/youtube(-nocookie)?\.com\/embed/, (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
  await page.route(/youtube\.com\/(iframe_api|s\/player)/, (route) => route.fulfill({ contentType: "application/javascript", body: "" }));
}

/**
 * NEWS-10(원장 D-168) — 가짜 AI(9313)의 기사 번역 답. translateArticleCore 의 번역 지시문("다음 뉴스 기사를 …로")이면
 * 제목 · 부제 · 본문 글자 앞에 "EN:" · "ES:"를 붙여 돌려준다(숫자 · 모양은 그대로). 번역 지시문이 아니면 null.
 * dropNumbers = 번역본에서 숫자를 빼 세 언어 맞대기 빨강(lang_mismatch)을 일부러 낸다.
 */
export function fakeArticleTranslation(prompt: string, opts: { dropNumbers?: boolean } = {}): string | null {
  const m = /다음 뉴스 기사를 .+?\((en|es)\)로/.exec(prompt);
  if (!m) return null;
  const tag = `${m[1].toUpperCase()}:`;
  const lines = prompt.split("\n");
  const after = (head: string): unknown => {
    const l = lines.find((x) => x.startsWith(head));
    return l ? JSON.parse(l.slice(head.length)) : "";
  };
  const tr = (s: unknown) => (typeof s === "string" && s ? tag + (opts.dropNumbers ? s.replace(/\d+/g, "").trim() : s) : s);
  const KEYS = new Set(["text", "title", "label", "heading", "desc", "caption", "kicker", "name"]);
  const walk = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(walk)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, KEYS.has(k) && typeof x === "string" ? tr(x) : walk(x)]))
        : v;
  return JSON.stringify({ title: tr(after("제목: ")), subhead: tr(after("부제: ")), body: walk(after("본문 블록: ")) });
}
