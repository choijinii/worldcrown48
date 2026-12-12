/**
 * /admin/newsdesk layout — 화이트 테마(원장 D-40 · Admin 은 화이트 · NEWS-4 PR 4b 캔버스 ④).
 * 문 · 불러오는 중 · 본 화면이 모두 같은 밝은 바탕이 되도록 여기서 바탕을 칠한다.
 */
import type { ReactNode } from "react";

export default function NewsDeskLayout({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  return (
    <div data-theme="light" style={{ minHeight: "100vh", background: "var(--color-bg-light)" }}>
      {children}
    </div>
  );
}
