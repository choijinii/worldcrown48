/**
 * STAGE-BLUR-LAB (대표 2026-12-27) — 비교 격자에 넣을 사진을 엔트리 문서(contestants)에서 읽는다(읽기만).
 * 위 = "사진 끝을 부드럽게"(STAGE-EDGE-FADE-LAB · 2026-12-29) · 아래 = 밝기 · 흐림 비교(2026-12-27).
 * 무엇도 쓰지 않는다 · 엔트리를 고르지 않는다.
 */
"use client";

import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import { LAB_PHOTOS } from "@/lib/arena/stageBlurLab";
import { EDGE_FADE_PHOTOS } from "@/lib/arena/stageEdgeFadeLab";
import { StageBlurLabGrid, type LabPhotoData } from "./StageBlurLabGrid";
import { StageEdgeFadeGrid, type EdgePhotoData } from "./StageEdgeFadeGrid";

type Loaded = { name: string; url: string; width: number; height: number } | null;
type BlurSlot = LabPhotoData | { kind: LabPhotoData["kind"]; title: string; missing: true };
type EdgeSlot = EdgePhotoData | { key: string; title: string; missing: true };

async function loadPhoto(contestantId: string): Promise<Loaded> {
  try {
    const snap = await getDoc(doc(getDb(), "contestants", contestantId));
    const d = snap.data() as { name?: string; media?: { image?: { url?: string; width?: number; height?: number } } } | undefined;
    const im = d?.media?.image;
    if (!im?.url) return null;
    return { name: d?.name ?? "", url: im.url, width: im.width ?? 0, height: im.height ?? 0 };
  } catch {
    return null;
  }
}

export function StageBlurLab(): JSX.Element {
  const [data, setData] = useState<{ blur: BlurSlot[]; edge: EdgeSlot[] } | null>(null);

  useEffect(() => {
    let alive = true;
    const ids = Array.from(new Set([...EDGE_FADE_PHOTOS, ...LAB_PHOTOS].map((p) => p.contestantId)));
    void Promise.all(ids.map(async (id) => [id, await loadPhoto(id)] as const)).then((pairs) => {
      if (!alive) return;
      const got = new Map(pairs);
      setData({
        edge: EDGE_FADE_PHOTOS.map((p): EdgeSlot => {
          const x = got.get(p.contestantId);
          return x ? { key: p.key, title: p.title, ...x } : { key: p.key, title: p.title, missing: true };
        }),
        blur: LAB_PHOTOS.map((p): BlurSlot => {
          const x = got.get(p.contestantId);
          return x ? { kind: p.kind, title: p.title, ...x } : { kind: p.kind, title: p.title, missing: true };
        }),
      });
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!data) return <div data-testid="blur-lab-loading" style={{ minHeight: "100vh" }} />;
  return (
    <>
      <StageEdgeFadeGrid photos={data.edge} />
      <StageBlurLabGrid photos={data.blur} />
    </>
  );
}
