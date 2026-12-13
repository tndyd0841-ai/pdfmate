import { downloadZip } from 'client-zip';

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 다운로드가 시작될 시간을 준 뒤 Object URL 해제
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

type SaveFilePicker = (o: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<FileSystemFileHandle>;

/**
 * ZIP 다운로드. PDF는 이미 압축된 형식이라 재압축 없이(store) 묶어 속도와 메모리를 아낀다.
 * PC 크롬/엣지: 저장 위치를 고르면 디스크로 바로 스트리밍 저장 → 결과 전체를 한 번 더 메모리에 올리지 않음.
 * 그 외 브라우저: Blob 으로 만든 뒤 다운로드.
 */
export async function downloadAllZip(files: { name: string; blob: Blob }[], zipName: string, onProgress?: (written: number, total: number) => void) {
  const total = files.reduce((s, f) => s + f.blob.size, 0);
  let written = 0;
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, c) { written += chunk.byteLength; onProgress?.(Math.min(written, total), total); c.enqueue(chunk); },
  });
  const res = downloadZip(files.map((f) => ({ name: f.name, input: f.blob, lastModified: new Date() })));
  const picker = (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
  if (picker && window.isSecureContext) {
    let handle: FileSystemFileHandle;
    try {
      handle = await picker({ suggestedName: zipName, types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }] });
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return false; // 사용자가 저장 창을 닫음
      throw e;
    }
    const writable = await handle.createWritable();
    await res.body!.pipeThrough(counter).pipeTo(writable);
    return true;
  }
  const blob = await new Response(res.body!.pipeThrough(counter)).blob();
  downloadBlob(blob, zipName);
  return true;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}

export const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
