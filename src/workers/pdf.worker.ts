/// <reference lib="webworker" />
// PDF 처리 전용 Web Worker: 무거운 작업을 화면(메인 스레드)과 분리해 UI 멈춤을 막는다.
// 취소는 메인 스레드에서 worker.terminate() 로 즉시 처리한다 (메모리도 함께 해제됨).
import { openPdf, splitByGroups, splitBySize, mergePdfs, PdfOpError } from '../core/pdfOps';
import { organize, imagesToPdf, OrganizeError } from '../core/organize';
import { addPageNumbers, addWatermark, stripMetadata, protect, unlock, needsUnicodeFont, EditError } from '../core/edit';
import type { WorkerIn, WorkerOut } from '../lib/workerTypes';

const post = (m: WorkerOut, transfer: Transferable[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, transfer);

class OrganizeErrorLike extends Error {
  code: 'badImage' | 'fontLoad';
  detail: string;
  constructor(code: 'badImage' | 'fontLoad', detail: string) { super(code); this.code = code; this.detail = detail; }
}

function toError(e: unknown): WorkerOut {
  if (e instanceof OrganizeErrorLike) return { type: 'error', code: e.code, detail: e.detail };
  if (e instanceof PdfOpError || e instanceof OrganizeError) return { type: 'error', code: e.code, detail: e.detail };
  if (e instanceof EditError) return { type: 'error', code: e.code, detail: '' };
  const msg = String((e as Error)?.message ?? e);
  if (e instanceof RangeError || /allocation|out of memory|Invalid array length|Invalid typed array length/i.test(msg)) return { type: 'error', code: 'memory', detail: msg };
  return { type: 'error', code: 'generic', detail: msg.slice(0, 300) };
}

self.onmessage = async (ev: MessageEvent<WorkerIn>) => {
  const msg = ev.data;
  try {
    if (msg.type === 'split') {
      // File → ArrayBuffer 는 워커 안에서만 1회 생성 (메인 스레드에 원본 사본을 두지 않음)
      let buf: ArrayBuffer | null = await msg.file.arrayBuffer();
      const src = await openPdf(buf);
      buf = null;
      const send = (bytes: Uint8Array, index: number, group: number[], oversize = false) =>
        post({ type: 'file', index, group, bytes, oversize }, [bytes.buffer as ArrayBuffer]);
      const progress = (done: number, total: number) => post({ type: 'progress', done, total });
      if (msg.plan.kind === 'groups') await splitByGroups(src, msg.plan.groups, (b, i, g) => send(b, i, g), progress);
      else await splitBySize(src, msg.plan.maxBytes, send, progress);
      post({ type: 'done' });
    } else if (msg.type === 'merge') {
      const bytes = await mergePdfs(msg.files.map((f) => () => f.arrayBuffer()), (d, t) => post({ type: 'progress', done: d, total: t }));
      post({ type: 'file', index: 0, group: [], bytes, oversize: false }, [bytes.buffer as ArrayBuffer]);
      post({ type: 'done' });
    } else if (msg.type === 'organize') {
      const src = await openPdf(await msg.file.arrayBuffer());
      const bytes = await organize(src, msg.edits, (d, t) => post({ type: 'progress', done: d, total: t }));
      post({ type: 'file', index: 0, group: [], bytes, oversize: false }, [bytes.buffer as ArrayBuffer]);
      post({ type: 'done' });
    } else if (msg.type === 'images') {
      const inputs = [];
      for (const f of msg.files) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        // 확장자가 아니라 실제 파일 내용(시그니처)으로 형식 판별
        const type = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpg' : bytes[0] === 0x89 && bytes[1] === 0x50 ? 'png' : null;
        if (!type) throw new OrganizeErrorLike('badImage', f.name);
        inputs.push({ bytes, type: type as 'jpg' | 'png' });
      }
      let bytes: Uint8Array;
      try { bytes = await imagesToPdf(inputs, msg.options, (d, t) => post({ type: 'progress', done: d, total: t })); }
      catch (e) { if (e instanceof OrganizeError) throw e; throw new OrganizeErrorLike('badImage', String((e as Error)?.message ?? e).slice(0, 120)); }
      post({ type: 'file', index: 0, group: [], bytes, oversize: false }, [bytes.buffer as ArrayBuffer]);
      post({ type: 'done' });
    } else if (msg.type === 'edit') {
      const op = msg.op;
      const step = (done: number, note?: string) => post({ type: 'progress', done, total: 3, note });
      step(0, 'read');
      const bytesIn = await msg.file.arrayBuffer();
      const doc = op.kind === 'unlock' ? await unlock(bytesIn, op.password) : await openPdf(bytesIn);
      step(1, 'apply');
      if (op.kind === 'pageNumbers') await addPageNumbers(doc, op.options);
      else if (op.kind === 'watermark') {
        let font: Uint8Array | undefined;
        if (needsUnicodeFont(op.options.text)) {
          step(1, 'font');
          // 한글 글꼴은 같은 사이트(정적 파일)에서만 불러온다. 브라우저 캐시에 남아 두 번째부터는 빠름
          const res = await fetch(msg.fontUrl).catch(() => null);
          if (!res || !res.ok) throw new OrganizeErrorLike('fontLoad', String(res?.status ?? 'network'));
          font = new Uint8Array(await res.arrayBuffer());
        }
        await addWatermark(doc, op.options, font);
      } else if (op.kind === 'strip') stripMetadata(doc);
      else if (op.kind === 'protect') protect(doc, op.userPassword, op.ownerPassword, op.permissions);
      step(2, 'save');
      const bytes = await doc.save({ useObjectStreams: true });
      post({ type: 'file', index: 0, group: [], bytes, oversize: false }, [bytes.buffer as ArrayBuffer]);
      post({ type: 'done' });
    }
  } catch (e) {
    post(toError(e));
  }
};
