/// <reference lib="webworker" />
// PDF 처리 전용 Web Worker: 무거운 작업을 화면(메인 스레드)과 분리해 UI 멈춤을 막는다.
// 취소는 메인 스레드에서 worker.terminate() 로 즉시 처리한다 (메모리도 함께 해제됨).
import { openPdf, splitByGroups, splitBySize, mergePdfs, PdfOpError } from '../core/pdfOps';
import { organize, imagesToPdf, OrganizeError } from '../core/organize';
import type { WorkerIn, WorkerOut } from '../lib/workerTypes';

const post = (m: WorkerOut, transfer: Transferable[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, transfer);

class OrganizeErrorLike extends Error {
  code: 'badImage';
  detail: string;
  constructor(code: 'badImage', detail: string) { super(code); this.code = code; this.detail = detail; }
}

function toError(e: unknown): WorkerOut {
  if (e instanceof OrganizeErrorLike) return { type: 'error', code: e.code, detail: e.detail };
  if (e instanceof PdfOpError || e instanceof OrganizeError) return { type: 'error', code: e.code, detail: e.detail };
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
    }
  } catch (e) {
    post(toError(e));
  }
};
