/**
 * /admin/newsdesk/policy — TIOZ 편집 방침(PRESS-1 PR 2-2 · 추가지시1). 관리자만(AdminAuthGuard) · 색인 안 함.
 * 화면 알맹이는 NewsPolicyEditor 하나 — PR 4 설정창으로 옮길 때 이 페이지는 지운다.
 */
import type { Metadata } from "next";
import { AdminAuthGuard } from "@/components/admin/lab/AdminAuthGuard";
import { NewsPolicyEditor } from "@/components/admin/newsdesk/NewsPolicyEditor";
import styles from "@/components/admin/newsdesk/newsdesk.module.css";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function NewsPolicyPage(): JSX.Element {
  return (
    <AdminAuthGuard>
      <div className={styles.shell}>
        <NewsPolicyEditor />
      </div>
    </AdminAuthGuard>
  );
}
