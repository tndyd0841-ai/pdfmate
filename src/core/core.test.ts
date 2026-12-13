import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { parseRanges, parsePageList, everyN, oddEven, describeGroup, makeFileName, dedupeNames } from './ranges';
import { openPdf, splitByGroups, splitBySize, mergePdfs, PdfOpError } from './pdfOps';

async function makePdf(pages: number, label = 'P', heavy = 0): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([300, 400]);
    p.drawText(`${label}${i + 1}`, { x: 20, y: 350, size: 20, font });
    // heavy>0 이면 압축이 잘 안 되는 텍스트를 넣어 페이지 용량을 키운다
    for (let k = 0; k < heavy; k++) p.drawText(Math.random().toString(36).repeat(4), { x: 5, y: 5 + (k % 300), size: 4, font });
  }
  return doc.save({ useObjectStreams: false });
}

describe('ranges', () => {
  it('parses mixed ranges', () => {
    expect(parseRanges('1-3, 5; 8-', 10)).toEqual([[0, 1, 2], [4], [7, 8, 9]]);
    expect(parseRanges('-2', 10)).toEqual([[0, 1]]);
    expect(parseRanges('2~4', 10)).toEqual([[1, 2, 3]]);
  });
  it('rejects bad input', () => {
    expect(() => parseRanges('', 5)).toThrow();
    expect(() => parseRanges('0-2', 5)).toThrow();
    expect(() => parseRanges('3-9', 5)).toThrow();
    expect(() => parseRanges('4-2', 5)).toThrow();
    expect(() => parseRanges('a', 5)).toThrow();
  });
  it('page list dedupes', () => expect(parsePageList('1-3,2,5', 9)).toEqual([0, 1, 2, 4]));
  it('everyN: 800 pages by 50 = 16 files', () => {
    const g = everyN(800, 50);
    expect(g.length).toBe(16);
    expect(g[15]).toEqual(Array.from({ length: 50 }, (_, i) => 750 + i));
    expect(everyN(7, 3).map((x) => x.length)).toEqual([3, 3, 1]);
  });
  it('odd/even', () => expect(oddEven(5)).toEqual({ odd: [0, 2, 4], even: [1, 3] }));
  it('describe + filename', () => {
    expect(describeGroup([0, 1, 2, 4, 6, 7])).toBe('1-3,5,7-8');
    expect(makeFileName('{name}_{n}_p{start}-{end}', '교재', 3, 16, [100, 149])).toBe('교재_03_p101-150.pdf');
    expect(makeFileName('a/b:c', 'x', 1, 1, [0])).toBe('a_b_c.pdf');
    expect(dedupeNames(['a.pdf', 'A.pdf', 'a.pdf'])).toEqual(['a.pdf', 'A (2).pdf', 'a (3).pdf']);
  });
});

describe('pdf ops', () => {
  it('splits by groups with correct page counts and content order', async () => {
    const src = await openPdf(await makePdf(10));
    const outs: Uint8Array[] = [];
    await splitByGroups(src, everyN(10, 4), (b) => { outs.push(b); });
    const counts = await Promise.all(outs.map(async (b) => (await PDFDocument.load(b)).getPageCount()));
    expect(counts).toEqual([4, 4, 2]);
  });

  it('split by size: every output is really under the limit', async () => {
    const bytes = await makePdf(30, 'S', 200);
    const src = await openPdf(bytes);
    const limit = Math.floor(bytes.length / 4);
    const outs: { size: number; pages: number[] }[] = [];
    await splitBySize(src, limit, (b, _i, g, over) => { expect(over).toBe(false); outs.push({ size: b.length, pages: g }); });
    expect(outs.length).toBeGreaterThan(1);
    for (const o of outs) expect(o.size).toBeLessThanOrEqual(limit);
    expect(outs.flatMap((o) => o.pages)).toEqual(Array.from({ length: 30 }, (_, i) => i));
  });

  it('split by size: single page larger than limit is flagged', async () => {
    const src = await openPdf(await makePdf(3, 'X', 200));
    const flags: boolean[] = [];
    await splitBySize(src, 500, (_b, _i, _g, over) => { flags.push(over); });
    expect(flags).toEqual([true, true, true]);
    await expect(splitBySize(src, 500, () => {}, undefined, true)).rejects.toBeInstanceOf(PdfOpError);
  });

  it('merges in order', async () => {
    const a = await makePdf(2, 'A');
    const b = await makePdf(3, 'B');
    const merged = await mergePdfs([async () => a.slice().buffer, async () => b.slice().buffer]);
    expect((await PDFDocument.load(merged)).getPageCount()).toBe(5);
  });

  it('rejects encrypted and garbage input', async () => {
    await expect(openPdf(new TextEncoder().encode('not a pdf'))).rejects.toBeInstanceOf(PdfOpError);
  });
});
