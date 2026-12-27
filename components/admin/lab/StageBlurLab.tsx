/**
 * STAGE-BLUR-LAB (대표 2026-12-27) — 비교 격자에 넣을 사진 셋을 엔트리 문서(contestants)에서 읽는다(읽기만).
 * 무엇도 쓰지 않는다 · 엔트리를 고르지 않는다.
 */
"use client";

import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import { LAB_PHOTOS } from "@/lib/arena/stageBlurLab";
import { StageBlurLabGrid, type LabPhotoData } from "./StageBlurLabGrid";

type Slot = LabPhotoData | { kind: LabPhotoData["kind"]; title: string; missing: true };

export function StageBlurLab(): JSX.Element {
  const [photos, setPhotos] = useState<Slot[] | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all(
      LAB_PHOTOS.map(async (p): Promise<Slot> => {
        try {
          const snap = await getDoc(doc(getDb(), "contestants", p.contestantId));
          const d = snap.data() as { name?: string; media?: { image?: { url?: string; width?: number; height?: number } } } | undefined;
          const im = d?.media?.image;
          if (!im?.url) return { kind: p.kind, title: p.title, missing: true };
          return { kind: p.kind, title: p.title, name: d?.name ?? "", url: im.url, width: im.width ?? 0, height: im.height ?? 0 };
        } catch {
          return { kind: p.kind, title: p.title, missing: true };
        }
      }),
    ).then((r) => {
      if (alive) setPhotos(r);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!photos) return <div data-testid="blur-lab-loading" style={{ minHeight: "100vh" }} />;
  return <StageBlurLabGrid photos={photos} />;
}
