import type { ErrorCode, WorkerIn } from './workerTypes';

export type JobFile = { index: number; group: number[]; blob: Blob; oversize: boolean };
export class JobError extends Error {
  code: ErrorCode | 'cancelled';
  detail: string;
  constructor(code: ErrorCode | 'cancelled', detail = '') {
    super(code);
    this.code = code;
    this.detail = detail;
  }
}

/**
 * 작업마다 새 워커를 만들고 끝나면 종료한다. → 작업 사이에 메모리가 누적되지 않음.
 * 결과 바이트는 즉시 Blob 으로 바꿔 보관한다 (브라우저가 큰 Blob 은 디스크로 내려보낼 수 있음).
 */
export function runJob(msg: WorkerIn, onProgress: (done: number, total: number, note?: string) => void, onFile: (f: JobFile) => void) {
  const worker = new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), { type: 'module' });
  let settle: { resolve: () => void; reject: (e: JobError) => void };
  const promise = new Promise<void>((resolve, reject) => { settle = { resolve, reject }; });
  worker.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === 'progress') onProgress(m.done, m.total, m.note);
    else if (m.type === 'file') onFile({ index: m.index, group: m.group, oversize: m.oversize, blob: new Blob([m.bytes], { type: 'application/pdf' }) });
    else if (m.type === 'done') { worker.terminate(); settle.resolve(); }
    else if (m.type === 'error') { worker.terminate(); settle.reject(new JobError(m.code, m.detail)); }
  };
  worker.onerror = (e) => {
    worker.terminate();
    const memory = /memory|allocation/i.test(e.message ?? '');
    settle.reject(new JobError(memory ? 'memory' : 'generic', e.message ?? 'worker crashed'));
  };
  worker.postMessage(msg);
  return {
    promise,
    cancel: () => { worker.terminate(); settle.reject(new JobError('cancelled')); },
  };
}
