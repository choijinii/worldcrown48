/**
 * /admin/lab/stage-blur — STAGE-BLUR-LAB (대표 2026-12-27). 이미지 대회 무대의 흐린 배경 수치(밝기 · 흐림)를
 * 대표가 눈으로 고르는 관리자 전용 비교 시험 페이지. 실서비스 무대는 바꾸지 않는다.
 * 관리자 문(AdminAuthGuard) 뒤에만 그린다 · 검색 엔진에 싣지 않는다.
 */
import type { Metadata } from "next";
import { AdminAuthGuard } from "@/components/admin/lab/AdminAuthGuard";
import { StageBlurLab } from "@/components/admin/lab/StageBlurLab";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function StageBlurLabPage(): JSX.Element {
  return (
    <AdminAuthGuard>
      <StageBlurLab />
    </AdminAuthGuard>
  );
}
