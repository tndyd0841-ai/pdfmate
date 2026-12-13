// PDF → JPG/PNG. PDF.js 로 한 페이지씩 그려 이미지로 저장한다 (동시에 한 장만 메모리에 둠).
import { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { useI18n, useL } from '../i18n';
import { FileDrop, Alert, ProgressPanel, ResultList, type ResultFile } from '../components/common';
import { formatBytes, isMobile } from '../lib/download';
import { useSinglePdf } from '../lib/useSinglePdf';
import { parsePageList, baseName, RangeError_, range } from '../core/ranges';

/** 캔버스 최대 크기: 브라우저 한도(모바일은 약 1,600만 픽셀) 아래로 유지 */
const maxPixels = () => (isMobile() ? 16e6 : 40e6);

export default function PdfToImages({ kind }: { kind: 'jpg' | 'png' }) {
  const { t } = useI18n();
  const L = useL();
  const pdf = useSinglePdf();
  const [dpi, setDpi] = useState(150);
  const [quality, setQuality] = useState(90);
  const [scope, setScope] = useState<'all' | 'range'>('all');
  const [rangeText, setRangeText] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ResultFile[] | null>(null);
  const [note, setNote] = useState('');
  const cancelled = useRef(false);
  const current = useRef<{ cancel: () => void } | null>(null);
  useEffect(() => () => { cancelled.current = true; current.current?.cancel(); }, []);

  const run = async () => {
    if (!pdf.doc || !pdf.file) return;
    pdf.setError(''); setNote('');
    let pages: number[];
    try { pages = scope === 'all' ? range(0, pdf.pageCount - 1) : parsePageList(rangeText, pdf.pageCount); }
    catch (e) { return pdf.setError(t('err_range') + (e instanceof RangeError_ ? e.detail || rangeText : rangeText)); }
    cancelled.current = false;
    setProgress({ done: 0, total: pages.length });
    const out: ResultFile[] = [];
    const base = baseName(pdf.file.name);
    const pad = String(pdf.pageCount).length;
    let reduced = 0;
    const mime = kind === 'jpg' ? 'image/jpeg' : 'image/png';
    try {
      for (let k = 0; k < pages.length; k++) {
        if (cancelled.current) throw new Error('cancelled');
        const page = await pdf.doc.getPage(pages[k] + 1);
        let scale = dpi / 72;
        const v1 = page.getViewport({ scale: 1 });
        const limit = Math.sqrt(maxPixels() / (v1.width * v1.height));
        if (scale > limit) { scale = limit; reduced++; }
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext('2d')!;
        if (kind === 'jpg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); } // JPG는 투명 배경 대신 흰색
        const task = page.render({ canvas, viewport: vp, background: kind === 'jpg' ? '#ffffff' : undefined } as Parameters<typeof page.render>[0]);
        current.current = task;
        await task.promise;
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, mime, quality / 100));
        canvas.width = canvas.height = 0; // 캔버스 메모리 즉시 해제
        page.cleanup();
        if (!blob) throw new Error('memory');
        out.push({ name: `${base}_p${String(pages[k] + 1).padStart(pad, '0')}.${kind}`, blob, detail: `p.${pages[k] + 1} · ${Math.round(vp.width)}×${Math.round(vp.height)}px` });
        setProgress({ done: k + 1, total: pages.length });
      }
      if (reduced) setNote(L(`${reduced}개 페이지는 기기 한도 때문에 해상도를 낮춰 저장했습니다.`, `${reduced} page(s) were saved at lower resolution due to device limits.`));
      setResult(out);
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (cancelled.current || /cancel/i.test(msg)) pdf.setWarn(t('cancelled'));
      else if (/memory/i.test(msg)) pdf.setError(t('err_memory'));
      else pdf.setError(t('err_generic') + msg);
    } finally { setProgress(null); current.current = null; }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-3xl font-bold">{kind === 'jpg' ? L('PDF → JPG 변환', 'PDF to JPG') : L('PDF → PNG 변환', 'PDF to PNG')}</h1>
      <p className="mt-2 text-slate-500">{L('PDF의 각 페이지를 이미지 파일로 저장합니다.', 'Save each PDF page as an image.')}</p>
      <div className="mt-6 space-y-4">
        {pdf.error && <Alert onClose={() => pdf.setError('')}>{pdf.error}</Alert>}
        {pdf.warn && <Alert kind="warn" onClose={() => pdf.setWarn('')}>{pdf.warn}</Alert>}
        {!pdf.file && !pdf.loading && <FileDrop onFiles={pdf.pick} />}
        {pdf.loading && <ProgressPanel done={0} total={1} label={t('loading')} />}
        {result && pdf.file && <ResultList files={result} zipName={`${baseName(pdf.file.name)}_${kind}.zip`} onReset={() => { setResult(null); pdf.reset(); }} note={note ? <Alert kind="warn">{note}</Alert> : undefined} />}
        {pdf.file && pdf.doc && !result && (
          <>
            <div className="card flex flex-wrap items-center gap-3 p-4">
              <FileText className="size-8 text-pink-600" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{pdf.file.name}</div>
                <div className="text-sm text-slate-500" data-testid="file-meta">{pdf.pageCount} {t('pages')} · {formatBytes(pdf.file.size)}</div>
              </div>
              <button className="btn-ghost text-sm" onClick={pdf.reset} disabled={!!progress}>{t('changeFile')}</button>
            </div>
            {progress ? <ProgressPanel done={progress.done} total={progress.total} label={t('processing')} onCancel={() => { cancelled.current = true; current.current?.cancel(); }} /> : (
              <div className="card space-y-4 p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-medium">{L('해상도', 'Resolution')}
                    <select className="input mt-1" value={dpi} onChange={(e) => setDpi(Number(e.target.value))} data-testid="dpi">
                      <option value={72}>72 DPI ({L('작은 용량', 'small')})</option>
                      <option value={150}>150 DPI ({L('화면용, 권장', 'screen, recommended')})</option>
                      <option value={300}>300 DPI ({L('인쇄용', 'print')})</option>
                    </select>
                  </label>
                  {kind === 'jpg' && (
                    <label className="text-sm font-medium">{L('JPG 품질', 'JPG quality')} ({quality})
                      <input type="range" min={50} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="mt-3 w-full" />
                    </label>
                  )}
                </div>
                <div className="space-y-2 text-sm">
                  <label className="flex items-center gap-2"><input type="radio" checked={scope === 'all'} onChange={() => setScope('all')} /> {L('모든 페이지', 'All pages')} ({pdf.pageCount})</label>
                  <label className="flex items-center gap-2"><input type="radio" checked={scope === 'range'} onChange={() => setScope('range')} data-testid="scope-range" /> {L('지정한 페이지만', 'Only these pages')}</label>
                  {scope === 'range' && <input className="input" placeholder="1-3, 7" value={rangeText} onChange={(e) => setRangeText(e.target.value)} data-testid="img-range" />}
                </div>
                {pdf.pageCount > 200 && scope === 'all' && <Alert kind="warn">{L('페이지가 많아 시간이 오래 걸리고 결과 용량이 클 수 있습니다. 필요한 페이지만 지정하는 것을 권장합니다.', 'Many pages: this may take a while and produce large output. Consider selecting pages.')}</Alert>}
                <button className="btn-primary w-full py-3 text-lg sm:w-auto sm:px-12" onClick={run} data-testid="run">{kind === 'jpg' ? L('JPG로 변환', 'Convert to JPG') : L('PNG로 변환', 'Convert to PNG')}</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
