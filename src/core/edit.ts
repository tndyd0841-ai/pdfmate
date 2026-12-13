// 페이지 번호 · 워터마크 · 메타데이터 제거 · 암호 설정/해제. 워커와 Node 테스트 공용.
import { PDFDocument, PDFName, PDFRef, PDFDict, StandardFonts, rgb, degrees, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import fontkit from '@cantoo/fontkit';
import { MM, needsUnicodeFont, formatPageNumber } from './units';
export { needsUnicodeFont, formatPageNumber };

export type Position = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br';
export type PageNumberOptions = {
  pages: number[];            // 번호를 넣을 페이지 (0부터)
  position: Position;
  format: 'n' | 'n/total' | 'dash' | 'page';
  start: number;              // 첫 번호
  fontSize: number;
  marginMm: number;
  color: [number, number, number];
};
export type WatermarkOptions = {
  pages: number[];
  text: string;
  fontSize: number;
  opacity: number;            // 0~1
  angle: number;              // 화면 기준 반시계 각도
  color: [number, number, number];
  layout: 'center' | 'tile';
};
export type Permissions = { printing: boolean; copying: boolean; modifying: boolean };

export class EditError extends Error {
  code: 'badPassword' | 'notEncrypted' | 'needFont' | 'emptyText';
  constructor(code: 'badPassword' | 'notEncrypted' | 'needFont' | 'emptyText') { super(code); this.code = code; }
}


async function pickFont(doc: PDFDocument, text: string, unicodeFont?: Uint8Array): Promise<PDFFont> {
  if (!needsUnicodeFont(text)) return doc.embedFont(StandardFonts.Helvetica);
  if (!unicodeFont) throw new EditError('needFont');
  doc.registerFontkit(fontkit);
  return doc.embedFont(unicodeFont, { subset: true }); // 사용한 글자만 넣어 용량 최소화
}

/**
 * 화면에 보이는 방향 기준 좌표로 글자를 그린다. 페이지에 /Rotate 가 걸려 있어도 똑바로 보이게 변환.
 * (cx, cy) = 글자 중심, angle = 화면 기준 반시계 각도.
 */
function drawVisual(page: PDFPage, text: string, o: { cx: number; cy: number; angle: number; font: PDFFont; size: number; color: [number, number, number]; opacity: number }) {
  const box = page.getCropBox();
  const r = ((page.getRotation().angle % 360) + 360) % 360;
  const w = o.font.widthOfTextAtSize(text, o.size);
  const h = o.font.heightAtSize(o.size, { descender: false });
  const a = (o.angle * Math.PI) / 180;
  // 글자 시작점 = 중심 - 회전(a)·(w/2, h/2)
  const sx = o.cx - (Math.cos(a) * w) / 2 + (Math.sin(a) * h) / 2;
  const sy = o.cy - (Math.sin(a) * w) / 2 - (Math.cos(a) * h) / 2;
  const W = box.width, H = box.height;
  const [x, y] = r === 90 ? [W - sy, sx] : r === 180 ? [W - sx, H - sy] : r === 270 ? [sy, H - sx] : [sx, sy];
  page.drawText(text, {
    x: box.x + x, y: box.y + y, size: o.size, font: o.font,
    color: rgb(...o.color), opacity: o.opacity, rotate: degrees(o.angle + r),
  });
}

function visualSize(page: PDFPage) {
  const b = page.getCropBox();
  const r = ((page.getRotation().angle % 360) + 360) % 360;
  return r === 90 || r === 270 ? { w: b.height, h: b.width } : { w: b.width, h: b.height };
}


export async function addPageNumbers(doc: PDFDocument, o: PageNumberOptions) {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = o.start + o.pages.length - 1;
  const m = o.marginMm * MM;
  o.pages.forEach((idx, k) => {
    const page = pages[idx];
    if (!page) return;
    const text = formatPageNumber(o.format, o.start + k, total);
    const { w, h } = visualSize(page);
    const tw = font.widthOfTextAtSize(text, o.fontSize);
    const cx = o.position[1] === 'l' ? m + tw / 2 : o.position[1] === 'r' ? w - m - tw / 2 : w / 2;
    const cy = o.position[0] === 't' ? h - m - o.fontSize / 2 : m + o.fontSize / 2;
    drawVisual(page, text, { cx, cy, angle: 0, font, size: o.fontSize, color: o.color, opacity: 1 });
  });
}

export async function addWatermark(doc: PDFDocument, o: WatermarkOptions, unicodeFont?: Uint8Array) {
  const text = o.text.trim();
  if (!text) throw new EditError('emptyText');
  const font = await pickFont(doc, text, unicodeFont);
  const pages = doc.getPages();
  for (const idx of o.pages) {
    const page = pages[idx];
    if (!page) continue;
    const { w, h } = visualSize(page);
    const base = { angle: o.angle, font, size: o.fontSize, color: o.color, opacity: o.opacity };
    if (o.layout === 'center') { drawVisual(page, text, { ...base, cx: w / 2, cy: h / 2 }); continue; }
    const tw = font.widthOfTextAtSize(text, o.fontSize);
    const stepX = tw + o.fontSize * 3, stepY = o.fontSize * 5;
    for (let y = stepY / 2; y < h + stepY; y += stepY) {
      const shift = (Math.round(y / stepY) % 2) * (stepX / 2);
      for (let x = -stepX / 2 + shift; x < w + stepX; x += stepX) drawVisual(page, text, { ...base, cx: x, cy: y });
    }
  }
}

/** 작성자·제목·작성 프로그램·날짜 등 문서 정보와 XMP 메타데이터를 지운다 */
export function stripMetadata(doc: PDFDocument) {
  const trailer = doc.context.trailerInfo as { Info?: unknown };
  trailer.Info = undefined;
  doc.catalog.delete(PDFName.of('Metadata'));
  doc.catalog.delete(PDFName.of('PieceInfo'));
  for (const p of doc.getPages()) { p.node.delete(PDFName.of('Metadata')); p.node.delete(PDFName.of('PieceInfo')); }
}

/** AES-256 암호화. 소유자 암호가 없으면 무작위로 만들어 권한 제한을 우회할 수 없게 한다 */
export function protect(doc: PDFDocument, userPassword: string, ownerPassword: string, perm: Permissions) {
  const owner = ownerPassword || Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
  doc.encrypt({
    userPassword, ownerPassword: owner,
    permissions: {
      printing: perm.printing ? 'highResolution' : false,
      copying: perm.copying, contentAccessibility: true,
      modifying: perm.modifying, annotating: perm.modifying, fillingForms: perm.modifying, documentAssembly: perm.modifying,
    },
  });
}

/** 사용자가 아는 암호로 열어 암호 없는 PDF로 저장 */
export async function unlock(bytes: Uint8Array | ArrayBuffer, password: string): Promise<PDFDocument> {
  // 암호화 여부 먼저 확인 (암호 없이 열리는 '권한 제한' PDF도 암호화된 것으로 본다)
  const probe = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  if (!probe.isEncrypted) throw new EditError('notEncrypted');
  try {
    const doc = await PDFDocument.load(bytes, { password, updateMetadata: false });
    // 복호화 후에도 저장 시 암호화 표시(/Encrypt)가 남지 않도록 제거
    const t = doc.context.trailerInfo as { Encrypt?: unknown };
    if (t.Encrypt instanceof PDFRef) doc.context.delete(t.Encrypt);
    t.Encrypt = undefined;
    // 원본의 교차참조 스트림(XRef)과 암호 사전(/Filter /Standard)이 복호화 후 그대로 복사돼
    // 다시 열 때 '암호화됨'으로 인식되는 문제를 막기 위해 제거
    for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
      const inner = (obj as unknown as { dict?: unknown }).dict;
      const dict = obj instanceof PDFDict ? obj : inner instanceof PDFDict ? inner : null;
      if (!dict) continue;
      const type = dict.get(PDFName.of('Type'));
      const isXRef = type === PDFName.of('XRef');
      const isEncryptDict = dict.get(PDFName.of('Filter')) === PDFName.of('Standard') && dict.has(PDFName.of('O')) && dict.has(PDFName.of('U'));
      if (isXRef || isEncryptDict) doc.context.delete(ref);
    }
    return doc;
  } catch (e) {
    if (/password/i.test(String((e as Error)?.message))) throw new EditError('badPassword');
    throw e;
  }
}
