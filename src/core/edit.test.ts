import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addPageNumbers, addWatermark, stripMetadata, protect, unlock, formatPageNumber, needsUnicodeFont, EditError } from './edit';

const fx = (f: string) => new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', f)));
const fontPath = path.join(__dirname, '../../public/fonts/NotoSansKR-Regular.ttf');
const hasPoppler = (() => { try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const itP = it.skipIf(!hasPoppler);

function text(pdf: Uint8Array, args: string[] = []): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tx-'));
  fs.writeFileSync(path.join(dir, 'a.pdf'), pdf);
  return execFileSync('pdftotext', [...args, path.join(dir, 'a.pdf'), '-']).toString();
}
/** 렌더링해서 글자(어두운 픽셀)가 있는 영역의 중심을 0~1 비율로 반환 */
function inkCenter(pdf: Uint8Array): { x: number; y: number } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-'));
  fs.writeFileSync(path.join(dir, 'a.pdf'), pdf);
  execFileSync('pdftoppm', ['-r', '30', '-gray', '-f', '1', '-l', '1', path.join(dir, 'a.pdf'), path.join(dir, 'o')]);
  const b = fs.readFileSync(path.join(dir, fs.readdirSync(dir).find((f) => f.endsWith('.pgm'))!));
  const head = b.toString('latin1', 0, 40).split(/\s+/);
  const w = Number(head[1]), h = Number(head[2]);
  const off = b.length - w * h;
  let sx = 0, sy = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (b[off + y * w + x] < 128) { sx += x; sy += y; n++; }
  return { x: sx / n / w, y: sy / n / h };
}
async function blank(n: number, rotate = 0) {
  const d = await PDFDocument.create();
  for (let i = 0; i < n; i++) { const p = d.addPage([400, 600]); if (rotate) p.setRotation({ type: 'degrees', angle: rotate } as never); }
  return d;
}

describe('page numbers', () => {
  it('formats', () => {
    expect(formatPageNumber('n/total', 3, 10)).toBe('3 / 10');
    expect(formatPageNumber('dash', 3, 10)).toBe('- 3 -');
  });
  itP('numbers chosen pages with start offset', async () => {
    const d = await blank(4);
    await addPageNumbers(d, { pages: [1, 2, 3], position: 'bc', format: 'n/total', start: 1, fontSize: 12, marginMm: 10, color: [0, 0, 0] });
    const t = text(await d.save()).split('\f').map((s) => s.replace(/\s/g, ''));
    expect(t.slice(0, 4)).toEqual(['', '1/3', '2/3', '3/3']);
  });
  itP('bottom-right stays bottom-right on a 90° rotated page', async () => {
    for (const r of [0, 90, 180, 270]) {
      const d = await blank(1, r);
      await addPageNumbers(d, { pages: [0], position: 'br', format: 'page', start: 1, fontSize: 20, marginMm: 10, color: [0, 0, 0] });
      const c = inkCenter(await d.save());
      expect(c.x, `rot ${r}`).toBeGreaterThan(0.6);
      expect(c.y, `rot ${r}`).toBeGreaterThan(0.85);
    }
  });
});

describe('watermark', () => {
  it('detects Korean needs font', () => {
    expect(needsUnicodeFont('CONFIDENTIAL')).toBe(false);
    expect(needsUnicodeFont('대외비')).toBe(true);
  });
  it('Korean text without font fails clearly', async () => {
    await expect(addWatermark(await blank(1), { pages: [0], text: '대외비', fontSize: 40, opacity: 0.3, angle: 45, color: [1, 0, 0], layout: 'center' })).rejects.toBeInstanceOf(EditError);
  });
  itP('Korean watermark is embedded (subset) and extractable, centered', async () => {
    const d = await blank(2);
    const font = new Uint8Array(fs.readFileSync(fontPath));
    await addWatermark(d, { pages: [0, 1], text: '대외비 문서', fontSize: 40, opacity: 0.3, angle: 0, color: [0, 0, 0], layout: 'center' }, font);
    const out = await d.save();
    expect(out.length).toBeLessThan(200_000); // 6MB 글꼴 전체가 아니라 쓴 글자만
    expect(text(out).replace(/\s/g, '')).toContain('대외비문서');
    const d2 = await blank(1);
    await addWatermark(d2, { pages: [0], text: '대외비 문서', fontSize: 40, opacity: 1, angle: 45, color: [0, 0, 0], layout: 'center' }, font);
    const c = inkCenter(await d2.save());
    expect(Math.abs(c.x - 0.5)).toBeLessThan(0.05);
    expect(Math.abs(c.y - 0.5)).toBeLessThan(0.05);
  });
  itP('tiled watermark covers the page', async () => {
    const d = await blank(1);
    await addWatermark(d, { pages: [0], text: 'DRAFT', fontSize: 30, opacity: 0.2, angle: 0, color: [0, 0, 0], layout: 'tile' });
    expect((text(await d.save()).match(/DRAFT/g) ?? []).length).toBeGreaterThanOrEqual(5);
  });
});

describe('metadata', () => {
  it('removes info and XMP', async () => {
    const d = await PDFDocument.create();
    d.addPage();
    d.setAuthor('Hong Gildong'); d.setTitle('Secret'); d.setProducer('X');
    const src = await PDFDocument.load(await d.save(), { updateMetadata: false });
    stripMetadata(src);
    const out = await src.save();
    const s = Buffer.from(out).toString('latin1');
    expect(s).not.toContain('Hong Gildong');
    expect(s).not.toContain('Secret');
  });
});

describe('protect / unlock', () => {
  it('encrypts with AES-256 and needs the password', async () => {
    const d = await blank(1);
    d.embedFont(StandardFonts.Helvetica);
    protect(d, 'pw1234', '', { printing: true, copying: false, modifying: false });
    const out = await d.save();
    await expect(unlock(out, 'wrong')).rejects.toMatchObject({ code: 'badPassword' });
    const opened = await unlock(out, 'pw1234');
    expect(opened.getPageCount()).toBe(1);
    expect(opened.isEncrypted).toBe(false);
    if (hasPoppler) {
      const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'enc-')), 'a.pdf');
      fs.writeFileSync(f, out);
      expect(execFileSync('qpdf', ['--show-encryption', '--password=pw1234', f]).toString()).toContain('R = 6');
    }
  });
  it('unlocks a qpdf-encrypted file and a permission-only file', async () => {
    const a = await unlock(fx('userpw.pdf'), 'user1');
    expect(a.getPageCount()).toBe(30);
    const saved = await a.save();
    expect((await PDFDocument.load(saved)).getPageCount()).toBe(30); // 이제 암호 없이 열림
    const b = await unlock(fx('ownerOnly.pdf'), '');
    expect((await PDFDocument.load(await b.save())).getPageCount()).toBe(30);
  });
  it('says when the file has no password', async () => {
    const d = await blank(1);
    await expect(unlock(await d.save(), 'x')).rejects.toMatchObject({ code: 'notEncrypted' });
  });
});
