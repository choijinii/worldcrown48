/**
 * LOCKER-FIX-2 E2E 도우미 — 큰 사진 · 세로로 찍은 휴대폰 사진을 시험 그림(27KB)에서 만들어 낸다.
 * 큰 파일을 저장소에 넣지 않으려고 시험 때 만든다. 둘 다 올바른 JPEG 라 브라우저가 그대로 읽는다.
 */

/** JPEG 머리(SOI) 바로 뒤에 조각들을 끼운다. */
function insertAfterSoi(buf: Buffer, segments: Buffer[]): Buffer {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error("not a jpeg");
  return Buffer.concat([buf.subarray(0, 2), ...segments, buf.subarray(2)]);
}

/** 주석 조각(COM · 0xFFFE)을 끼워 파일 크기를 정확히 targetBytes 로 맞춘다 — 그림은 그대로다. */
export function padJpeg(buf: Buffer, targetBytes: number): Buffer {
  const MAX_SEG = 2 + 0xffff; // 표시 2바이트 + 길이 칸이 말하는 65535바이트
  const MIN_SEG = 4; // 표시 2 + 길이 2(내용 없음)
  let remaining = targetBytes - buf.length;
  if (remaining < MIN_SEG) throw new Error("target too small");
  const segments: Buffer[] = [];
  while (remaining > 0) {
    let size = Math.min(remaining, MAX_SEG);
    if (remaining - size > 0 && remaining - size < MIN_SEG) size -= MIN_SEG; // 마지막에 4바이트 미만이 남지 않게
    const seg = Buffer.alloc(size, 0x20);
    seg[0] = 0xff;
    seg[1] = 0xfe;
    seg.writeUInt16BE(size - 2, 2);
    segments.push(seg);
    remaining -= size;
  }
  return insertAfterSoi(buf, segments);
}

/** 방향 꼬리표(EXIF Orientation)를 단다 — 6 = 세로로 찍은 휴대폰 사진(시계 방향으로 90도 돌려 보여 주라는 뜻). */
export function withOrientation(buf: Buffer, orientation: number): Buffer {
  const tiff = Buffer.from([
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // "MM" · 42 · 첫 목록 위치 8
    0x00, 0x01, // 항목 1개
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00, // 0x0112 Orientation · SHORT · 1개 · 값
    0x00, 0x00, 0x00, 0x00, // 다음 목록 없음
  ]);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const head = Buffer.alloc(4);
  head[0] = 0xff;
  head[1] = 0xe1;
  head.writeUInt16BE(body.length + 2, 2);
  return insertAfterSoi(buf, [Buffer.concat([head, body])]);
}

/** JPEG 의 가로 · 세로(SOF 조각). */
export function jpegSize(buf: Buffer): { width: number; height: number } {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error("no SOF");
}
