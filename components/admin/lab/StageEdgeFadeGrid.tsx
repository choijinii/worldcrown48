/**
 * STAGE-EDGE-FADE-LAB (대표 2026-12-29) — "사진 끝을 부드럽게" 비교 격자. 칸 하나 = 무대 그림 칸과 같은 두 겹
 * (뒤 = 같은 사진 흐림 · 칸을 꽉 채움 · 1.15배 · 밝기 0.85 · 흐림 9px / 앞 = 사진 통째로).
 * 앞 사진은 칸 안에서 차지하는 크기 그대로 가운데에 놓고(= object-fit contain 과 같은 자리),
 * 흐린 배경과 맞닿는 쪽 끝만 마스크로 서서히 투명하게 한다. 실서비스 무대 코드는 바꾸지 않는다. 값 → lib/arena/stageEdgeFadeLab.ts
 */
import stage from "@/components/arena/stage.module.css";
import { labFilter } from "@/lib/arena/stageBlurLab";
import {
  EDGE_LAB_BLUR_PX,
  EDGE_LAB_BOXES,
  EDGE_LAB_BRIGHTNESS,
  edgeFadeCells,
  edgeFadeMask,
  fadeSides,
  photoRect,
} from "@/lib/arena/stageEdgeFadeLab";
import css from "./StageBlurLabGrid.module.css";

export type EdgePhotoData = { key: string; title: string; name: string; url: string; width: number; height: number };
type EdgePhotoMissing = { key: string; title: string; missing: true };

const round1 = (n: number) => Math.round(n * 10) / 10;

export function StageEdgeFadeGrid({ photos }: { photos: (EdgePhotoData | EdgePhotoMissing)[] }): JSX.Element {
  const cells = edgeFadeCells();
  const blur = labFilter(EDGE_LAB_BLUR_PX, EDGE_LAB_BRIGHTNESS);
  return (
    <div className={css.wrap} data-testid="edge-lab">
      <h1 className={css.sectionTitle}>사진 끝을 부드럽게 — 흐린 배경 밝기 0.85 · 흐림 9px 고정</h1>
      {photos.map((p) => (
        <section key={p.key} className={css.photo} data-photo={p.key}>
          {"missing" in p ? (
            <p className={css.missing} data-testid="edge-lab-missing">
              {p.title} — 사진을 읽지 못했습니다
            </p>
          ) : (
            <>
              <h2 className={css.photoTitle} data-testid="edge-lab-photo-title">
                {p.title} · {p.name} · 원본 {p.width}×{p.height}
              </h2>
              {EDGE_LAB_BOXES.map((box) => {
                const r = photoRect(box, p.width, p.height);
                const sides = fadeSides(p.width, p.height);
                return (
                  <div key={box} className={css.row} data-box-row={box}>
                    <h3 className={css.rowTitle}>{box === 544 ? "컴퓨터 칸 544" : "휴대폰 칸 177"}</h3>
                    <div className={css.cells} data-box={box}>
                      {cells
                        .filter((c) => c.box === box)
                        .map((c) => {
                          const mask = edgeFadeMask(box, c.pct, sides);
                          return (
                            <figure
                              key={c.pct}
                              className={css.cell}
                              style={{ width: box }}
                              data-testid="edge-lab-cell"
                              data-photo={p.key}
                              data-box={box}
                              data-pct={c.pct}
                              data-sides={sides}
                            >
                              <div className={css.box} style={{ width: box, height: box }} data-testid="edge-lab-box">
                                <div className={stage.poster}>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={p.url}
                                    alt=""
                                    aria-hidden="true"
                                    className={stage.stillBlur}
                                    style={{ filter: blur }}
                                    data-testid="edge-lab-still-blur"
                                  />
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={p.url}
                                    alt=""
                                    className={css.edgeFront}
                                    style={{
                                      width: `${r.width}px`,
                                      height: `${r.height}px`,
                                      left: `${round1((box - r.width) / 2)}px`,
                                      top: `${round1((box - r.height) / 2)}px`,
                                      ...(mask ? { WebkitMaskImage: mask, maskImage: mask } : {}),
                                    }}
                                    data-testid="edge-lab-still"
                                  />
                                </div>
                              </div>
                              <figcaption className={css.label} data-testid="edge-lab-label">
                                {c.label}
                              </figcaption>
                            </figure>
                          );
                        })}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </section>
      ))}
    </div>
  );
}
