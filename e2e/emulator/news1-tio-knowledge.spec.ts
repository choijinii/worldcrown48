/**
 * NEWS-1 — TIO 기본 지식 다섯 층 · 생성 뒤 검사 · 점유율 이름 (에뮬레이터 · AI 가짜 · 지시서 §11 E2E).
 *
 *   ① 관리자가 편집 방침 줄을 저장(saveNewsPolicy 콜러블) → 다음 개막 초안(대회를 열면 생김)의 지시문에 그 줄이 들어간다
 *      · 지시문은 사실표로 시작한다 · 31줄 · 이유 없는 줄은 서버가 거절한다
 *   ② 틀린 가짜 응답(「16경기」 · 「애정 전쟁」 · 「투표」)으로 만든 초안 문서에 checkWarnings 가 있다 · 상태는 draft
 *   ③ 차트 화면 "?" 설명창의 한국어 세 줄 = 세 비율 정본 이름(원장 D-108 · 2026-11-28 — 옛 "점유율")
 *
 * 가짜 AI 는 127.0.0.1:9313(scripts/e2e-emulator.sh 의 ANTHROPIC_BASE_URL). 바깥 사이트 · 진짜 AI 를 부르지 않는다.
 * 옛 손 생성 콜러블(generateNewsDraft)은 NEWS-4 PR 4b 에서 없앴다 — 자동 길(개막 초안)은 뉴스 AI 스위치를 켜야 돈다:
 * `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news1-tio-knowledge.spec.ts`.
 */
import { createServer, type Server } from "node:http";
import * as admin from "firebase-admin";
import { expect, test } from "@playwright/test";
import {
  ADMIN_UID,
  PROJECT_ID,
  adminApp,
  collectConsoleErrors,
  db,
  dismissConsent,
  expectNoConsoleErrors,
  resetEmulators,
  seedCategories,
  seedImageTournament,
  seedVideoTournament,
} from "./helpers";

const AI_PORT = 9313;
const POLICY_TEXT = "[E2E 편집 방침] 개막 기사는 대회의 첫 무대부터 소개한다.";
const AI_ON = (process.env.NEWS_DRAFT_AI ?? "").trim().toLowerCase() === "on";
const FACT_FIRST = "[1층 · WorldCrown48 기본 사실표";

let ai: Server;
const prompts: string[] = [];

test.beforeAll(async () => {
  ai = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const j = JSON.parse(body || "{}") as { messages?: { content: string }[]; system?: string };
      const prompt = j.messages?.[0]?.content ?? "";
      prompts.push(prompt);
      if (prompt.includes("교정 기자") || (typeof j.system === "string" && j.system.includes("교정 기자"))) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [{ type: "text", text: JSON.stringify({ items: [] }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }));
        return;
      }
      const isTranslate = /번역/.test(prompt) && /\((en|es)\)/.test(prompt);
      const l = prompt.includes("(en)") ? "en" : "es";
      // 틀린 응답(번역도 블록 수를 원문과 같게 — 다르면 원문으로 대신 채운다) — 초안 단계에 「16경기」 · 「애정 전쟁」 · 「투표」, 번역 단계에도 war · guerra.
      const text = isTranslate
        ? JSON.stringify({ title: l === "en" ? "A love war" : "Una guerra", subhead: "", body: [{ type: "lead", text: "fans" }, { type: "closer", text: "next week" }] })
        : JSON.stringify({
            title: "48개 팀의 애정 전쟁 시작",
            subhead: "팬들의 투표가 몰린다",
            blocks: [
              { type: "lead", text: "첫 라운드는 48개 팀이 16경기로 나뉘어 맞붙는다." },
              { type: "closer", text: "다음 주가 기다려진다." },
            ],
          });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "msg_e2e",
          type: "message",
          role: "assistant",
          model: "claude-haiku-4-5",
          content: [{ type: "text", text }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 10, output_tokens: 10 },
        }),
      );
    });
  });
  await new Promise<void>((r) => ai.listen(AI_PORT, "127.0.0.1", r));
});

test.afterAll(async () => {
  if (ai) await new Promise<void>((r) => ai.close(() => r()));
});

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
  prompts.length = 0;
});

async function idToken(): Promise<string> {
  const custom = await adminApp().auth().createCustomToken(ADMIN_UID, { admin: true });
  const r = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-api-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return ((await r.json()) as { idToken: string }).idToken;
}

async function callFn(name: string, data: unknown): Promise<{ ok: boolean; result?: unknown; error?: { details?: { code?: string } } }> {
  const r = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/asia-northeast3/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await idToken()}` },
    body: JSON.stringify({ data }),
  });
  const j = (await r.json()) as { result?: unknown; error?: { details?: { code?: string } } };
  return { ok: r.ok && !j.error, ...j };
}

test("① 편집 방침 저장 → 개막 초안 지시문에 그 줄 · ② 틀린 응답 → checkWarnings", async () => {
  test.skip(!AI_ON, "개막 초안이 AI 를 부른다 — NEWS_DRAFT_AI=on 으로만 돈다");
  test.setTimeout(180_000);

  // 서버가 거절하는 줄 — 31줄 · 이유 없음
  const tooMany = await callFn("saveNewsPolicy", { lines: Array.from({ length: 31 }, (_, i) => ({ text: `줄 ${i}`, reason: "r" })) });
  expect(tooMany.ok).toBe(false);
  expect(tooMany.error?.details?.code).toBe("too-many-lines");
  const noReason = await callFn("saveNewsPolicy", { lines: [{ text: "이유 없는 줄" }] });
  expect(noReason.error?.details?.code).toBe("reason-required");

  // ① 저장 → 읽기
  const saved = await callFn("saveNewsPolicy", { lines: [{ text: POLICY_TEXT, reason: "E2E 시험", kinds: ["open"] }] });
  expect(saved.ok).toBe(true);
  const read = (await callFn("getNewsPolicy", {})).result as { lines: { text: string; reason: string; addedAt: string; kinds?: string[] }[] };
  expect(read.lines).toEqual([{ text: POLICY_TEXT, reason: "E2E 시험", addedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), kinds: ["open"] }]);

  // 다음 개막 초안 — 대회를 열면 생긴다
  await seedVideoTournament("n1-open");
  const find = async () => (await db().collection("news").where("origin", "==", "event_open").get()).docs[0]?.id;
  await expect.poll(find, { timeout: 60_000 }).toBeTruthy();
  const slug = (await find())!;
  await expect.poll(async () => ((await db().collection("news").doc(slug).get()).get("checkWarnings") as unknown[] | undefined)?.length ?? 0, { timeout: 30_000 }).toBeGreaterThan(0);

  const draftPrompt = prompts.find((p) => p.includes("[3층 · 개막 기사]"));
  expect(draftPrompt, "개막 초안 지시문").toBeTruthy();
  expect(draftPrompt!.startsWith(FACT_FIRST)).toBe(true);
  expect(draftPrompt).toContain("35. 시험 대회(이름에 E2E 등)는 기사로 쓰지 않는다.");
  expect(draftPrompt).toContain(`- ${POLICY_TEXT}`);

  // ② 초안 문서 — 상태 draft · checkWarnings 에 한국어 경고
  const doc = (await db().collection("news").doc(slug).get()).data() as {
    status: string;
    checkWarnings: { rule: string; lang: string; field: string; match: string }[];
  };
  expect(doc.status).toBe("draft");
  const keys = doc.checkWarnings.map((w) => `${w.rule}:${w.lang}:${w.field}:${w.match}`);
  // NEWS-10(D-168) — 초안은 한국어만 · 검사도 한국어 판(영어 "war"는 발행 때 번역 뒤에 본다)
  expect(keys).toEqual(expect.arrayContaining(["forbidden_word:ko:title:전쟁", "forbidden_word:ko:subhead:투표"]));
  expect(doc.checkWarnings.every((w) => w.lang === "ko")).toBe(true);
  expect(doc.checkWarnings.some((w) => w.rule === "wrong_number" && w.match.includes("16"))).toBe(true);
});

test("③ 차트 설명창 한국어 세 줄 = 순위점수율 · 우승율 · 선택율(D-108)", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  const { id, contestantIds } = await seedImageTournament();
  const row = (i: number, score: number) => ({
    rank: i + 1,
    contestantId: contestantIds[i],
    name: `엔트리${String(i + 1).padStart(2, "0")}`,
    videoId: null,
    crownScore: score,
    placementRate: 0.5,
    winRate: 0.5,
    shareRate: 0.5,
  });
  await db().collection("ranking_cache").doc(id).set({
    tournamentId: id,
    rankings: [row(0, 800), row(1, 600)],
    generationSequence: 0,
    runsTotal: 20,
    generatedAt: admin.firestore.Timestamp.now(),
    previousGeneratedAt: null,
  });
  await page.goto(`/arena/${id}/ranking?lang=ko`);
  await dismissConsent(page);
  await page.getByTestId("chart-score-help").click();
  const panel = page.getByTestId("chart-score-help-panel");
  // RATE-1(대표 2026-11-28) — 설명창 글이 산식 · 점수표 · 예시까지 늘었다(세 비율 줄은 2 · 4 · 5번째).
  await expect(panel.locator("p").nth(2)).toHaveText("· 순위점수율 — 판마다 얼마나 높이 올랐는지");
  await expect(panel.locator("p").nth(4)).toHaveText("· 우승율 — 결승에서 선택받아 1등이 된 판의 비율");
  await expect(panel.locator("p").nth(5)).toHaveText("· 선택율 — Match에 나왔을 때 선택받은 비율");
  for (const old of ["선택 비율", "점유율", "1등 비율", "오른 순위"]) await expect(panel).not.toContainText(old);
  await panel.screenshot({ path: "test-results-emulator/news1-chart-help-ko.png" });
  await expectNoConsoleErrors(errors);
});
