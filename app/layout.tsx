import type { Metadata } from "next";
// FONT-1 — Pretendard 가변 글꼴 woff2 구간별 분할(만든 곳: scripts/build-pretendard-css.mjs).
import "./pretendard.css";
import "./globals.css";
// ARENA-1 (원장 D-20) — 아레나 무대 층 토큰. 클로드 디자인 내보내기 사본, 손편집 금지.
import "./arena_stage_tokens.css";
import { I18nProvider } from "@/lib/i18n";
import { TranslateGuard } from "@/components/i18n/TranslateGuard";
import { TranslateRemount } from "@/components/i18n/TranslateRemount";
import { CookieBanner } from "@/components/policy/CookieBanner";
import { ConsentModal } from "@/components/policy/ConsentModal";
import { CookieConsentProvider } from "@/components/policy/CookieConsentProvider";
import { FirstTouchCapture } from "@/components/launch/FirstTouchCapture";
import { CurtainPreviewCookie } from "@/components/launch/CurtainPreviewCookie";
import { FooterPolicyRow } from "@/components/policy/FooterPolicyRow";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { Navbar } from "@/components/layout/Navbar";
import { DevNavFab } from "@/components/dev/DevNavFab";
import { Toaster } from "@/components/Toaster";
import { SurveyGateModal } from "@/components/beta/SurveyGateModal";

export const metadata: Metadata = {
  // A-1 The Pitch is the homepage as of the route swap (handoff §3, Phase A).
  // A-0 Launch Pad's metadata moved to app/launch/layout.tsx.
  title: "WorldCrown48 — Who Wears the Ultimate Crown?",
  description:
    "The Pitch — WorldCrown48's trending tournament feed. 48 contestants, one crown. Pick who you love and crown your Champion.",
  openGraph: {
    title: "전 세계 팬들의 선택이 모이는 곳",
    description:
      "A global fan arena where every pick counts toward crowning one Champion.",
    url: "https://worldcrown48.com",
    siteName: "WorldCrown48",
    type: "website",
    images: [{ url: "/og.jpg", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
  },
};

/**
 * RootLayout — wraps the entire app with the I18n + cookie consent
 * providers and mounts the banner/modal once at the root.
 *
 * Theme scoping (handoff §9 trap 1):
 *   - Domain 0~3 surfaces (e.g. `.lp` in app/page.tsx) keep using the
 *     dark `:root` tokens from globals.css.
 *   - The cookie banner and consent modal carry their OWN
 *     `data-theme="light"` so the light tokens apply only inside their
 *     subtree, no matter what page they overlay.
 *   - Policy pages (PR-B) wrap their root in `.domain-policy` for the
 *     same effect over the body content.
 *
 * Footer (handoff §5 / §10):
 *   - 공용 바닥 띠(개인정보처리방침 · 이용약관 · 콘텐츠 신고 · 쿠키 설정 — 쿠키 설정은 Provider.reopen())
 *   These need consent context, so they live in a client component
 *   (FooterPolicyRow) under the Provider.
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <head>
        {/* Inter · JetBrains Mono via Google Fonts (allowed by brief).
            Playfair Display italics + Pretendard are self-hosted via @font-face
            in globals.css · pretendard.css (brand-mandatory, no CDN).
            요청 굵기는 실제로 쓰는 것만 — Inter 400~900 · JetBrains Mono 400~700 (FONT-1 실측). */}
        {/* FONT-1 — 글꼴 미리 받기(preload)는 두지 않는다. Playfair 900 하나를 미리 받아 보니 첫 화면을
            막는 CSS 와 대역폭을 다퉈 피치 첫 그림이 1.4초 → 1.6초로 늦어졌고 사전등록은 그대로였다.
            Pretendard 는 화면 글자에 따라 받는 조각이 달라 미리 받을 대상을 고를 수 없다. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        {/* 크롬 번역이 글자를 바꿔 끼워도 화면이 멈추지 않게(번역은 그대로 둔다 · 2026-11-20 대표 승인 B 방법). */}
        <TranslateGuard />
        <I18nProvider>
          <CookieConsentProvider>
            {/* PRE-REG-1 — 처음 들어온 경로(UTM). 그리지 않는다 · 7일 기억은 분석 동의 뒤(원장 D-53). */}
            <FirstTouchCapture />
            <AuthProvider>
              {/* CURTAIN-1 — 관리자면 런칭 전 커튼 통과 쿠키를 심는다. 그리지 않는다. */}
              <CurtainPreviewCookie />
              {/* 번역이 켜진 채 언어를 바꾸면 이 안을 새로 그린다 — 옛 언어 글자가 남지 않게(평소에는 그대로). */}
              <TranslateRemount>
                <Navbar />
                {children}
                <FooterPolicyRow />
                {/* Banner + modal are themed locally — they overlay any page. */}
                <div data-theme="light">
                  <CookieBanner />
                  <ConsentModal />
                </div>
              </TranslateRemount>
              {/* BETA-GATE-3 — [설문 참여하기]를 눌렀을 때만 뜨는 큰 안내 창. 페이지가 바뀌어도 남게 여기 한 번만 놓는다. */}
              <SurveyGateModal />
              <Toaster />
              {/* Dev-only nav aid — renders null unless Cmd/Ctrl+Shift+D is on. */}
              <DevNavFab />
            </AuthProvider>
          </CookieConsentProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
