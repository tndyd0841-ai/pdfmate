import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { organize, imagesToPdf, jpegOrientation, visualToBox, MM, OrganizeError } from './organize';

const fx = (f: string) => new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', f)));

async function makePdf(sizes: [number, number][]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  sizes.forEach((s, i) => doc.addPage(s).drawText(`P${i + 1}`, { x: 10, y: 10, size: 12, font }));
  return PDFDocument.load(await doc.save());
}

/** pdftoppm 으로 1페이지를 렌더링해 (x,y) 비율 위치의 색을 읽는다 */
function pixel(pdf: Uint8Array, fx_: number, fy: number): [number, number, number] {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'px-'));
  fs.writeFileSync(path.join(dir, 'a.pdf'), pdf);
  execFileSync('pdftoppm', ['-r', '36', '-f', '1', '-l', '1', path.join(dir, 'a.pdf'), path.join(dir, 'o')]);
  const file = fs.readdirSync(dir).find((f) => f.endsWith('.ppm'))!;
  const b = fs.readFileSync(path.join(dir, file));
  const head = b.toString('latin1', 0, 50).split(/\s+/);
  const w = Number(head[1]), h = Number(head[2]);
  const off = b.length - w * h * 3;
  const x = Math.floor(fx_ * w), y = Math.floor(fy * h);
  const i = off + (y * w + x) * 3;
  return [b[i], b[i + 1], b[i + 2]];
}
// 렌더링 검사는 pdftoppm(poppler)이 있는 환경에서만 실행
const hasPoppler = (() => { try { execFileSync('pdftoppm', ['-v'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const itRender = it.skipIf(!hasPoppler);
const isRed = (p: number[]) => p[0] > 200 && p[1] < 80 && p[2] < 80;
const isWhite = (p: number[]) => p.every((c) => c > 200);

describe('organize', () => {
  it('reorders, deletes, duplicates, rotates and inserts blanks', async () => {
    const src = await makePdf([[300, 400], [300, 400], [500, 300]]);
    const out = await PDFDocument.load(await organize(src, [
      { from: 2 }, { from: 0, rotate: 90 }, { blank: true, like: 2 }, { from: 0 }, { blank: true },
    ]));
    expect(out.getPageCount()).toBe(5);
    expect(out.getPage(0).getSize()).toEqual({ width: 500, height: 300 });
    expect(out.getPage(1).getRotation().angle).toBe(90);
    expect(out.getPage(2).getSize()).toEqual({ width: 500, height: 300 });
    expect(out.getPage(3).getRotation().angle).toBe(0); // 중복 사용한 페이지는 독립적
    expect(Math.round(out.getPage(4).getWidth())).toBe(595);
  });

  it('accumulates rotation on already rotated pages', async () => {
    const src = await makePdf([[300, 400]]);
    src.getPage(0).setRotation({ type: 'degrees', angle: 270 } as never);
    const out = await PDFDocument.load(await organize(src, [{ from: 0, rotate: 180 }]));
    expect(out.getPage(0).getRotation().angle).toBe(90);
  });

  it('crops with visual margins, also on rotated pages', async () => {
    const src = await makePdf([[300, 400]]);
    const m = { top: 10 * MM, right: 0, bottom: 0, left: 0 };
    let out = await PDFDocument.load(await organize(src, [{ from: 0, crop: m }]));
    let cb = out.getPage(0).getCropBox();
    expect(Math.round(cb.height)).toBe(Math.round(400 - 10 * MM));
    // 90° 회전한 페이지에서 화면 위쪽을 자르면 원래 좌표의 왼쪽이 줄어든다
    out = await PDFDocument.load(await organize(src, [{ from: 0, rotate: 90, crop: m }]));
    cb = out.getPage(0).getCropBox();
    expect(Math.round(cb.x)).toBe(Math.round(10 * MM));
    expect(Math.round(cb.width)).toBe(Math.round(300 - 10 * MM));
    expect(visualToBox({ top: 1, right: 2, bottom: 3, left: 4 }, 180)).toEqual({ top: 3, right: 4, bottom: 1, left: 2 });
  });

  it('rejects empty result and too-large crop', async () => {
    const src = await makePdf([[300, 400]]);
    await expect(organize(src, [])).rejects.toBeInstanceOf(OrganizeError);
    await expect(organize(src, [{ from: 0, crop: { top: 300, right: 0, bottom: 200, left: 0 } }])).rejects.toBeInstanceOf(OrganizeError);
  });
});

describe('images to pdf', () => {
  it('reads EXIF orientation', () => {
    expect(jpegOrientation(fx('exif6.jpg'))).toBe(6);
    expect(jpegOrientation(fx('exif1.jpg'))).toBe(1);
  });

  itRender('plain JPG keeps orientation: red stays top-left', async () => {
    const pdf = await imagesToPdf([{ bytes: fx('exif1.jpg'), type: 'jpg' }], { pageSize: 'fit', orientation: 'auto', marginMm: 0 });
    const d = await PDFDocument.load(pdf);
    expect(d.getPage(0).getWidth()).toBeGreaterThan(d.getPage(0).getHeight());
    expect(isRed(pixel(pdf, 0.25, 0.25))).toBe(true);
    expect(isWhite(pixel(pdf, 0.75, 0.75))).toBe(true);
  });

  itRender('EXIF 6 photo is rotated upright: portrait page, red top-right', async () => {
    const pdf = await imagesToPdf([{ bytes: fx('exif6.jpg'), type: 'jpg' }], { pageSize: 'fit', orientation: 'auto', marginMm: 0 });
    const d = await PDFDocument.load(pdf);
    expect(d.getPage(0).getHeight()).toBeGreaterThan(d.getPage(0).getWidth());
    expect(isRed(pixel(pdf, 0.75, 0.25))).toBe(true);
    expect(isWhite(pixel(pdf, 0.25, 0.25))).toBe(true);
    expect(isWhite(pixel(pdf, 0.75, 0.75))).toBe(true);
  });

  itRender('A4 with margin, PNG, multiple pages', async () => {
    const pdf = await imagesToPdf([{ bytes: fx('plain.png'), type: 'png' }, { bytes: fx('exif6.jpg'), type: 'jpg' }], { pageSize: 'a4', orientation: 'auto', marginMm: 10 });
    const d = await PDFDocument.load(pdf);
    expect(d.getPageCount()).toBe(2);
    expect(Math.round(d.getPage(0).getWidth())).toBe(842); // 가로 이미지 → 가로 A4
    expect(Math.round(d.getPage(1).getWidth())).toBe(595); // 회전 후 세로 → 세로 A4
    expect(isWhite(pixel(pdf, 0.01, 0.5))).toBe(true); // 여백
  });
});
