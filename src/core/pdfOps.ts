// PDF 처리 핵심 로직 (Web Worker 와 Node 테스트에서 공용으로 사용)
import { PDFDocument } from '@cantoo/pdf-lib';
import type { PageGroup } from './ranges';

export type Progress = (done: number, total: number, note?: string) => void;

export class PdfOpError extends Error {
  code: 'encrypted' | 'invalid' | 'singlePageTooBig' | 'noPages';
  detail: string;
  constructor(code: 'encrypted' | 'invalid' | 'singlePageTooBig' | 'noPages', detail = '') {
    super(`${code}:${detail}`);
    this.code = code;
    this.detail = detail;
  }
}

/** 원본 PDF 열기. 암호화·손상 파일은 이해하기 쉬운 오류 코드로 변환 */
export async function openPdf(bytes: Uint8Array | ArrayBuffer): Promise<PDFDocument> {
  try {
    // updateMetadata:false → 원본 정보(작성자 등) 임의 변경 방지
    return await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (/encrypt/i.test(msg)) throw new PdfOpError('encrypted');
    throw new PdfOpError('invalid', msg.slice(0, 200));
  }
}

/** 원본에서 지정한 페이지만 복사해 새 PDF 바이트를 만든다. 페이지 내용은 재압축하지 않으므로 품질 그대로. */
export async function buildPdf(src: PDFDocument, pages: number[]): Promise<Uint8Array> {
  const out = await PDFDocument.create({ updateMetadata: false });
  const copied = await out.copyPages(src, pages);
  for (const p of copied) out.addPage(p);
  const title = src.getTitle();
  if (title) out.setTitle(title);
  return out.save({ useObjectStreams: true, addDefaultPage: false });
}

/** 그룹 목록대로 차례로 PDF 생성. onFile 로 하나씩 넘겨 메모리에 모아두지 않는다. */
export async function splitByGroups(
  src: PDFDocument,
  groups: PageGroup[],
  onFile: (bytes: Uint8Array, index: number, group: PageGroup) => void | Promise<void>,
  progress?: Progress,
): Promise<void> {
  const total = groups.reduce((s, g) => s + g.length, 0);
  let done = 0;
  for (let i = 0; i < groups.length; i++) {
    const bytes = await buildPdf(src, groups[i]);
    await onFile(bytes, i, groups[i]);
    done += groups[i].length;
    progress?.(done, total);
  }
}

/**
 * 목표 용량 기준 분할. 추정이 아니라 실제로 저장(save)한 결과의 크기로 판단한다.
 * 각 조각마다 페이지 수를 늘려가며(2배씩) 한도를 넘는 지점을 찾고, 이분 탐색으로 최대 페이지 수를 확정한다.
 * 단일 페이지가 한도보다 크면: strict=true 면 오류, 아니면 그 페이지 하나만 담아 경고와 함께 내보낸다.
 */
export async function splitBySize(
  src: PDFDocument,
  maxBytes: number,
  onFile: (bytes: Uint8Array, index: number, group: PageGroup, oversize: boolean) => void | Promise<void>,
  progress?: Progress,
  strict = false,
): Promise<void> {
  const n = src.getPageCount();
  let start = 0, index = 0;
  let guess = 1; // 직전 조각의 페이지 수를 다음 추정의 출발점으로 사용
  const pages = (a: number, len: number) => Array.from({ length: len }, (_, k) => a + k);

  while (start < n) {
    const remain = n - start;
    const single = await buildPdf(src, [start]);
    if (single.length > maxBytes) {
      if (strict) throw new PdfOpError('singlePageTooBig', String(start + 1));
      await onFile(single, index++, [start], true);
      start += 1;
      progress?.(start, n);
      continue;
    }
    // good = 한도 이내로 확인된 최대 길이와 그 결과, bad = 한도를 넘은 최소 길이
    let good = 1, goodBytes = single, bad = remain + 1;
    let probe = Math.min(Math.max(guess, 2), remain);
    while (good < remain && bad === remain + 1) {
      if (probe <= good) probe = Math.min(good * 2, remain);
      const b = await buildPdf(src, pages(start, probe));
      if (b.length <= maxBytes) { good = probe; goodBytes = b; probe = Math.min(probe * 2, remain); }
      else bad = probe;
      progress?.(start, n, 'probe');
    }
    while (bad - good > 1) {
      const mid = (good + bad) >> 1;
      const b = await buildPdf(src, pages(start, mid));
      if (b.length <= maxBytes) { good = mid; goodBytes = b; } else bad = mid;
      progress?.(start, n, 'probe');
    }
    await onFile(goodBytes, index++, pages(start, good), false);
    guess = good;
    start += good;
    progress?.(start, n);
  }
}

/** 여러 PDF 병합. 파일을 하나씩 열고 닫아 동시에 메모리에 올라가는 원본을 최소화한다. */
export async function mergePdfs(
  inputs: Array<() => Promise<ArrayBuffer>>,
  progress?: Progress,
): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (let i = 0; i < inputs.length; i++) {
    const src = await openPdf(await inputs[i]());
    const copied = await out.copyPages(src, src.getPageIndices());
    for (const p of copied) out.addPage(p);
    progress?.(i + 1, inputs.length);
  }
  if (out.getPageCount() === 0) throw new PdfOpError('noPages');
  return out.save({ useObjectStreams: true });
}
