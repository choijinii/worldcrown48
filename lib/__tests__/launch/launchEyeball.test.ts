/**
 * 사전등록 페이지 눈검사 고침 (PRE-REG-1 · 원장 D-60 · 대표 2026-10-18 22:53).
 *
 * ① 슬로건 위 눈썹 줄 삭제 ② 맨 아래 배너 = 누르지 않는 글자 배너(문구 교체 · → 없음)
 * ③ 등록 안내 글 150% · 그림과의 간격 줄임 ④ 보관 기간 줄 아래 삭제 요청 메일 줄(처리방침 연락
 * 주소와 같아야 한다) ⑤ SNS 는 X 하나(https://x.com/worldcrown48) — Instagram·TikTok 계정 없음.
 *
 * LANDING-1 (2026-12-06) — 사전등록 화면이 랜딩 페이지의 사전 등록 박스로 바뀌었다. ① 눈썹 줄 · ② 맨 아래
 * 배너 · ③ 머리글 크기 · ⑤ SNS 링크는 화면에서 없어져 시험도 뺐다. 남은 것 = 글자 배너 그리기 · ④ 삭제 요청
 * 메일 줄 · 작은 글씨 줄바꿈(모양은 components/landing/SignupBoxes.module.css).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/lib/i18n/messages";
import { DELETION_REQUEST_EMAIL } from "@/lib/launch/retentionNote";

const ROOT = path.resolve(__dirname, "../../..");
const src = (p: string) => readFileSync(path.join(ROOT, p), "utf8");
const LANGS = ["ko", "en", "es"] as const;

describe("글자 배너", () => {
  it("BannerSlot 은 글자 배너(text)를 링크·버튼·화살표 없이 그린다", () => {
    const s = src("components/layout/BannerSlot.tsx");
    const at = s.indexOf('notice.action === "text"');
    expect(at).toBeGreaterThan(-1);
    const block = s.slice(at, s.indexOf(")", s.indexOf("</div>", at)));
    expect(block).not.toMatch(/<Link|<button|→/);
  });
});

describe("④ 삭제 요청 메일 줄", () => {
  it("주소 = 처리방침 연락 주소(정책·법적 문의) — 3언어 모두", () => {
    for (const lang of LANGS) {
      const md = src(`content/${lang}/privacy.md`);
      const row = md.split("\n").find((l) => l.startsWith("|") && /mailto:policy@/.test(l) && /정책·법적|Policy · legal|políticas/.test(l));
      expect(row, `${lang} 연락처 표`).toBeTruthy();
      expect(row).toContain(`mailto:${DELETION_REQUEST_EMAIL}`);
    }
    expect(DELETION_REQUEST_EMAIL).toBe("policy@worldcrown48.com");
  });

  it.each(LANGS)("%s — 문구에 주소가 그대로 들어 있다", (lang) => {
    expect(MESSAGES["launch.waitlist.deletion"][lang]).toContain(DELETION_REQUEST_EMAIL);
  });

  it("ko = 대표 문안 그대로", () => {
    expect(MESSAGES["launch.waitlist.deletion"].ko).toBe("삭제 요청: policy@worldcrown48.com");
  });

  it("보관 기간 줄 바로 아래 · 주소는 mailto 링크", () => {
    const s = src("components/launch/WaitlistForm.tsx");
    const retention = s.indexOf('<p className="wl-retention">');
    const deletion = s.indexOf('<p className="wl-deletion">');
    expect(retention).toBeGreaterThan(-1);
    expect(deletion).toBeGreaterThan(retention);
    expect(s).toContain("href={`mailto:${DELETION_REQUEST_EMAIL}`}");
  });
});

describe("작은 글씨 세 줄 — 낱말 가운데서 끊지 않는다(390 · 대표 승인 2026-10-19)", () => {
  it("wl-privacy · wl-retention · wl-deletion 에 word-break: keep-all", () => {
    const css = src("components/landing/SignupBoxes.module.css");
    const at = css.indexOf(".box :global(.wl-privacy),\n.box :global(.wl-retention),\n.box :global(.wl-deletion) {");
    expect(at).toBeGreaterThan(-1);
    expect(css.slice(at, css.indexOf("}", at))).toMatch(/word-break:\s*keep-all/);
  });
});
