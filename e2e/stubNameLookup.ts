import type { Page } from "@playwright/test";

/**
 * ENTRY-NAME 화면 PR A (D-170) — 채운 뒤 공식 이름 찾기를 가짜로(모든 칸 못 찾음).
 * 이 시험은 실서비스 함수를 부르므로, 막지 않으면 가짜 이름으로 진짜 웹 검색 · AI 비용이 든다.
 */
export async function stubNameLookup(page: Page): Promise<void> {
  await page.route("**/lookupOfficialNames*", async (route) => {
    const entries = (route.request().postDataJSON()?.data?.entries ?? []) as { name: string }[];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: { results: entries.map((e) => ({ ko: e.name, en: "", status: "check", source: "none", reason: "not-found" })), budgetReached: false },
      }),
    });
  });
}
