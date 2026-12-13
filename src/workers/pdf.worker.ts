/// <reference lib="webworker" />
// PDF 처리 전용 Web Worker: 무거운 작업을 화면(메인 스레드)과 분리해 UI 멈춤을 막는다.
// 취소는 메인 스레드에서 worker.terminate() 로 즉시 처리한다 (메모리도 함께 해제됨).
import { openPdf, splitByGroups, splitBySize, mergePdfs, PdfOpError } from '../core/pdfOps';
import type { WorkerIn, WorkerOut } from '../lib/workerTypes';

const post = (m: WorkerOut, transfer: Transferable[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, transfer);

function toError(e: unknown): WorkerOut {
  if (e instanceof PdfOpError) return { type: 'error', code: e.code, detail: e.detail };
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
    }
  } catch (e) {
    post(toError(e));
  }
};
