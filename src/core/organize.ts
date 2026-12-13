// 페이지 정리(삭제·순서 변경·회전·빈 페이지 삽입·자르기)와 이미지→PDF 변환. 순수 로직, 워커와 Node 테스트 공용.
import { PDFDocument, degrees } from '@cantoo/pdf-lib';
import type { Progress } from './pdfOps';

/** 여백(포인트 단위, 1mm = 2.8346pt). 화면에 보이는 방향 기준 */
export type Margins = { top: number; right: number; bottom: number; left: number };

/** 결과 PDF의 한 페이지: 원본 페이지 또는 빈 페이지 */
export type PageEdit =
  | { from: number; rotate?: number; crop?: Margins }
  | { blank: true; like?: number; size?: [number, number]; rotate?: number };

import { MM } from './units';
export { MM };
const A4: [number, number] = [595.28, 841.89];

const norm = (deg: number) => (((Math.round(deg / 90) * 90) % 360) + 360) % 360;

/**
 * 화면 기준 여백을 회전 전 좌표계 여백으로 바꾼다.
 * 페이지가 90° 회전돼 있으면 화면의 "위"는 원래 좌표의 "왼쪽"이다.
 */
export function visualToBox(m: Margins, rotation: number): Margins {
  switch (norm(rotation)) {
    case 90: return { top: m.right, right: m.bottom, bottom: m.left, left: m.top };
    case 180: return { top: m.bottom, right: m.left, bottom: m.top, left: m.right };
    case 270: return { top: m.left, right: m.top, bottom: m.right, left: m.bottom };
    default: return m;
  }
}

export class OrganizeError extends Error {
  code: 'empty' | 'cropTooBig';
  detail: string;
  constructor(code: 'empty' | 'cropTooBig', detail = '') {
    super(`${code}:${detail}`);
    this.code = code;
    this.detail = detail;
  }
}

/** 편집 목록대로 새 PDF 생성. 원본 페이지 내용은 재압축 없이 복사하므로 품질이 그대로 유지된다. */
export async function organize(src: PDFDocument, edits: PageEdit[], progress?: Progress): Promise<Uint8Array> {
  if (edits.length === 0) throw new OrganizeError('empty');
  const out = await PDFDocument.create({ updateMetadata: false });
  const fromIdx = [...new Set(edits.flatMap((e) => ('from' in e ? [e.from] : [])))];
  // 같은 원본 페이지는 한 번만 복사하고, 여러 번 쓰이면 그때 다시 복사 (중복 사용 지원)
  const firstCopy = new Map<number, Awaited<ReturnType<typeof out.copyPages>>[number]>();
  const copied = fromIdx.length ? await out.copyPages(src, fromIdx) : [];
  fromIdx.forEach((i, k) => firstCopy.set(i, copied[k]));
  const used = new Set<number>();
  const srcPages = src.getPages();

  for (let k = 0; k < edits.length; k++) {
    const e = edits[k];
    if ('from' in e) {
      let page = firstCopy.get(e.from)!;
      if (used.has(e.from)) [page] = await out.copyPages(src, [e.from]);
      used.add(e.from);
      out.addPage(page);
      const rot = norm(page.getRotation().angle + (e.rotate ?? 0));
      if (e.rotate) page.setRotation(degrees(rot));
      if (e.crop) {
        const box = page.getCropBox();
        const m = visualToBox(e.crop, rot);
        const w = box.width - m.left - m.right;
        const h = box.height - m.top - m.bottom;
        if (w < 10 || h < 10) throw new OrganizeError('cropTooBig', String(e.from + 1));
        page.setCropBox(box.x + m.left, box.y + m.bottom, w, h);
        page.setTrimBox(box.x + m.left, box.y + m.bottom, w, h);
      }
    } else {
      let size = e.size ?? A4;
      if (e.like !== undefined && srcPages[e.like]) {
        const b = srcPages[e.like].getCropBox();
        const r = norm(srcPages[e.like].getRotation().angle);
        size = r === 90 || r === 270 ? [b.height, b.width] : [b.width, b.height];
      }
      const p = out.addPage(size);
      if (e.rotate) p.setRotation(degrees(norm(e.rotate)));
    }
    progress?.(k + 1, edits.length);
  }
  return out.save({ useObjectStreams: true, addDefaultPage: false });
}

// ---------------- 이미지 → PDF ----------------

export type ImageInput = { bytes: Uint8Array; type: 'jpg' | 'png' };
export type ImagePageOptions = {
  /** 'fit' = 이미지 크기 그대로, 'a4'/'letter' = 용지에 맞춰 배치 */
  pageSize: 'fit' | 'a4' | 'letter';
  /** 'auto' = 이미지 비율에 따라 가로/세로 자동 */
  orientation: 'auto' | 'portrait' | 'landscape';
  marginMm: number;
};

/** JPEG EXIF 방향값(1~8). 휴대폰 사진이 옆으로 누워 보이는 문제를 막기 위해 사용 */
export function jpegOrientation(b: Uint8Array): number {
  if (b[0] !== 0xff || b[1] !== 0xd8) return 1;
  let i = 2;
  while (i + 4 < b.length) {
    if (b[i] !== 0xff) return 1;
    const marker = b[i + 1];
    const len = (b[i + 2] << 8) | b[i + 3];
    if (marker === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66) {
      const t = i + 10; // TIFF 헤더 시작
      const le = b[t] === 0x49;
      const u16 = (o: number) => (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
      const u32 = (o: number) => (le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
      const ifd = t + u32(t + 4);
      const n = u16(ifd);
      for (let k = 0; k < n; k++) {
        const e = ifd + 2 + k * 12;
        if (e + 10 > b.length) break;
        if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : 1; }
      }
      return 1;
    }
    if (marker === 0xda) return 1; // 이미지 데이터 시작 → EXIF 없음
    i += 2 + len;
  }
  return 1;
}

export async function imagesToPdf(images: ImageInput[], opt: ImagePageOptions, progress?: Progress): Promise<Uint8Array> {
  if (images.length === 0) throw new OrganizeError('empty');
  const doc = await PDFDocument.create();
  const margin = Math.max(0, opt.marginMm) * MM;
  for (let k = 0; k < images.length; k++) {
    const { bytes, type } = images[k];
    // 원본 이미지 데이터를 그대로 넣는다 (재압축 없음 → 화질 유지)
    const img = type === 'jpg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
    const o = type === 'jpg' ? jpegOrientation(bytes) : 1;
    const swap = o >= 5; // 5~8: 90°/270° 회전 → 보이는 가로세로가 바뀜
    const vw = swap ? img.height : img.width;
    const vh = swap ? img.width : img.height;

    let pw: number, ph: number;
    if (opt.pageSize === 'fit') { pw = vw * 0.75 + margin * 2; ph = vh * 0.75 + margin * 2; } // 96dpi 기준 px → pt
    else {
      const [a, b] = opt.pageSize === 'a4' ? A4 : [612, 792];
      const land = opt.orientation === 'landscape' || (opt.orientation === 'auto' && vw > vh);
      [pw, ph] = land ? [b, a] : [a, b];
    }
    const page = doc.addPage([pw, ph]);
    const s = Math.min((pw - margin * 2) / vw, (ph - margin * 2) / vh);
    const dw = vw * s, dh = vh * s;
    const x = (pw - dw) / 2, y = (ph - dh) / 2;
    // EXIF 방향에 맞춰 그리기 (1·3·6·8 회전, 2·4·5·7 좌우반전은 드물어 회전만 보정)
    const w = img.width * s, h = img.height * s;
    if (o === 3 || o === 4) page.drawImage(img, { x: x + dw, y: y + dh, width: w, height: h, rotate: degrees(180) });
    else if (o === 6 || o === 5) page.drawImage(img, { x, y: y + dh, width: w, height: h, rotate: degrees(-90) });
    else if (o === 8 || o === 7) page.drawImage(img, { x: x + dw, y, width: w, height: h, rotate: degrees(90) });
    else page.drawImage(img, { x, y, width: dw, height: dh });
    progress?.(k + 1, images.length);
  }
  return doc.save({ useObjectStreams: true });
}
