// PDF.js 미리보기. 파일 전체를 메모리에 올리지 않고 필요한 부분만 File.slice 로 읽는다 (범위 로딩).
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

class FileRangeTransport extends pdfjs.PDFDataRangeTransport {
  private file: File;
  constructor(file: File, initial: Uint8Array) {
    super(file.size, initial);
    this.file = file;
  }
  requestDataRange(begin: number, end: number) {
    this.file.slice(begin, end).arrayBuffer().then((b) => this.onDataRange(begin, new Uint8Array(b)));
  }
}

/** 미리보기 문서 + destroy(): 워커와 캐시 메모리 해제 */
export type PreviewDoc = pdfjs.PDFDocumentProxy & { destroy: () => Promise<void> };

export async function openPreview(file: File, password?: string): Promise<PreviewDoc> {
  const head = new Uint8Array(await file.slice(0, Math.min(file.size, 65536)).arrayBuffer());
  const task = pdfjs.getDocument({
    range: new FileRangeTransport(file, head),
    length: file.size,
    rangeChunkSize: 65536,
    disableAutoFetch: true, // 보이는 페이지에 필요한 부분만 읽기
    disableStream: true,
    isEvalSupported: false, // PDF 내부 코드 실행 방지
    enableXfa: false,
    password,
  } as Parameters<typeof pdfjs.getDocument>[0]);
  const doc = await task.promise;
  return Object.assign(doc, { destroy: () => task.destroy() });
}

/** 썸네일 렌더링. 반환 함수로 취소할 수 있다 (화면 밖으로 스크롤 시). */
export function renderThumb(doc: PreviewDoc, pageIndex: number, canvas: HTMLCanvasElement, cssWidth: number): () => void {
  let cancelled = false;
  let task: { cancel: () => void } | null = null;
  doc.getPage(pageIndex + 1).then((page) => {
    if (cancelled) return;
    const base = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vp = page.getViewport({ scale: (cssWidth / base.width) * dpr });
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    const rt = page.render({ canvas, viewport: vp } as Parameters<typeof page.render>[0]);
    task = rt;
    rt.promise.then(() => page.cleanup(), () => page.cleanup());
  }).catch(() => { /* 손상된 페이지는 빈 칸으로 */ });
  return () => { cancelled = true; task?.cancel(); };
}
