/**
 * STAGE-BLUR-LAB (대표 2026-12-27) — 흐린 배경 비교 격자. 칸 하나 = 무대 그림 칸과 같은 두 겹
 * (뒤 = 같은 사진 흐림 · 칸을 꽉 채움 · 1.15배 / 앞 = 사진 통째로). 무대의 클래스(stage.module.css)를 그대로 쓰고,
 * 뒤 그림의 필터만 그 칸의 값으로 바꾼다 — 무대와 다른 곳은 필터 숫자 하나뿐이다.
 * 실서비스 무대 코드는 바꾸지 않는다. 값 → lib/arena/stageBlurLab.ts
 */
import stage from "@/components/arena/stage.module.css";
import { labCells, labFilter, type LabPhotoKind } from "@/lib/arena/stageBlurLab";
import css from "./StageBlurLabGrid.module.css";

export type LabPhotoData = { kind: LabPhotoKind; title: string; name: string; url: string; width: number; height: number };
type LabPhotoMissing = { kind: LabPhotoKind; title: string; missing: true };

export function StageBlurLabGrid({ photos }: { photos: (LabPhotoData | LabPhotoMissing)[] }): JSX.Element {
  const cells = labCells();
  return (
    <div className={css.wrap} data-testid="blur-lab">
      {photos.map((p) => (
        <section key={p.kind} className={css.photo} data-kind={p.kind}>
          {"missing" in p ? (
            <p className={css.missing} data-testid="blur-lab-missing">
              {p.title} — 사진을 읽지 못했습니다
            </p>
          ) : (
            <>
              <h2 className={css.photoTitle} data-testid="blur-lab-photo-title">
                {p.title} · {p.name} · 원본 {p.width}×{p.height}
              </h2>
              {[544, 177].map((box) => (
                <div key={box} className={css.row} data-box-row={box}>
                  <h3 className={css.rowTitle}>{box === 544 ? "컴퓨터 칸 544" : "휴대폰 칸 177"}</h3>
                  <div className={css.cells} data-box={box}>
                    {cells
                      .filter((c) => c.box === box)
                      .map((c) => (
                        <figure
                          key={`${c.mode}-${c.brightness}`}
                          className={css.cell}
                          data-testid="blur-lab-cell"
                          data-box={c.box}
                          data-mode={c.mode}
                          data-brightness={c.brightness}
                        >
                          <div className={css.box} style={{ width: c.box, height: c.box }} data-testid="blur-lab-box">
                            <div className={stage.poster}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={p.url}
                                alt=""
                                aria-hidden="true"
                                className={stage.stillBlur}
                                style={{ filter: labFilter(c.blurPx, c.brightness) }}
                                data-testid="blur-lab-still-blur"
                              />
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={p.url} alt="" className={stage.stillFit} data-testid="blur-lab-still" />
                            </div>
                          </div>
                          <figcaption className={css.label} data-testid="blur-lab-label">
                            {c.label}
                          </figcaption>
                        </figure>
                      ))}
                  </div>
                </div>
              ))}
            </>
          )}
        </section>
      ))}
    </div>
  );
}
