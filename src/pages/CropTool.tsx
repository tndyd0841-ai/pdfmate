// PDF 자르기: 위/오른쪽/아래/왼쪽 여백(mm)을 잘라낸다. 화면에 보이는 방향 기준.
import { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { useI18n, useL } from '../i18n';
import { FileDrop, Alert, ProgressPanel, ResultList, type ResultFile } from '../components/common';
import { renderThumb } from '../lib/preview';
import { runJob, JobError } from '../lib/runJob';
import { formatBytes } from '../lib/download';
import { useSinglePdf } from '../lib/useSinglePdf';
import { parsePageList, baseName, RangeError_, range } from '../core/ranges';
import { MM } from '../core/units';
import type { PageEdit } from '../core/organize';
import { errorText } from './SplitTool';

type Side = 'top' | 'right' | 'bottom' | 'left';

export default function CropTool() {
  const { t } = useI18n();
  const L = useL();
  const pdf = useSinglePdf();
  const [m, setM] = useState<Record<Side, number>>({ top: 10, right: 10, bottom: 10, left: 10 });
  const [scope, setScope] = useState<'all' | 'range'>('all');
  const [rangeText, setRangeText] = useState('');
  const [previewPage, setPreviewPage] = useState(1);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ResultFile[] | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const job = useRef<ReturnType<typeof runJob> | null>(null);
  useEffect(() => () => { job.current?.cancel(); }, []);

  useEffect(() => {
    if (!pdf.doc || !canvas.current) return;
    const p = Math.min(Math.max(1, previewPage), pdf.pageCount);
    let alive = true;
    pdf.doc.getPage(p).then((pg) => { if (alive) { const v = pg.getViewport({ scale: 1 }); setSize({ w: v.width, h: v.height }); } });
    const cancel = renderThumb(pdf.doc, p - 1, canvas.current, 360);
    return () => { alive = false; cancel(); };
  }, [pdf.doc, pdf.pageCount, previewPage, result]);

  const pct = (mm: number, total?: number) => (total ? Math.min(100, ((mm * MM) / total) * 100) : 0);

  const run = async () => {
    if (!pdf.file) return;
    pdf.setError('');
    let targets: Set<number>;
    try { targets = new Set(scope === 'all' ? range(0, pdf.pageCount - 1) : parsePageList(rangeText, pdf.pageCount)); }
    catch (e) { return pdf.setError(t('err_range') + (e instanceof RangeError_ ? e.detail || rangeText : rangeText)); }
    const crop = { top: m.top * MM, right: m.right * MM, bottom: m.bottom * MM, left: m.left * MM };
    const edits: PageEdit[] = range(0, pdf.pageCount - 1).map((i) => (targets.has(i) ? { from: i, crop } : { from: i }));
    setProgress({ done: 0, total: edits.length });
    const out: ResultFile[] = [];
    const j = runJob({ type: 'organize', file: pdf.file, edits }, (d, tt) => setProgress({ done: d, total: tt }),
      (f) => out.push({ name: `${baseName(pdf.file!.name)}_cropped.pdf`, blob: f.blob, detail: `${targets.size}/${pdf.pageCount}${t('pages')}` }));
    job.current = j;
    try { await j.promise; setResult(out); }
    catch (e) {
      const code = e instanceof JobError ? e.code : 'generic';
      if (code === 'cancelled') pdf.setWarn(t('cancelled'));
      else pdf.setError(errorText(code, e instanceof JobError ? e.detail : String(e), t));
    } finally { setProgress(null); job.current = null; }
  };

  const sides: [Side, string][] = [['top', L('위', 'Top')], ['bottom', L('아래', 'Bottom')], ['left', L('왼쪽', 'Left')], ['right', L('오른쪽', 'Right')]];
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-bold">{L('PDF 자르기', 'Crop PDF')}</h1>
      <p className="mt-2 text-slate-500">{L('페이지 가장자리 여백을 잘라냅니다. 원본 내용은 지워지지 않고 보이는 영역만 바뀝니다.', 'Trim page margins. Content is not deleted; only the visible area changes.')}</p>
      <div className="mt-6 space-y-4">
        {pdf.error && <Alert onClose={() => pdf.setError('')}>{pdf.error}</Alert>}
        {pdf.warn && <Alert kind="warn" onClose={() => pdf.setWarn('')}>{pdf.warn}</Alert>}
        {!pdf.file && !pdf.loading && <FileDrop onFiles={pdf.pick} />}
        {pdf.loading && <ProgressPanel done={0} total={1} label={t('loading')} />}
        {result && <ResultList files={result} zipName="cropped.zip" onReset={() => { setResult(null); pdf.reset(); }} />}
        {pdf.file && pdf.doc && !result && (
          <>
            <div className="card flex flex-wrap items-center gap-3 p-4">
              <FileText className="size-8 text-teal-600" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{pdf.file.name}</div>
                <div className="text-sm text-slate-500" data-testid="file-meta">{pdf.pageCount} {t('pages')} · {formatBytes(pdf.file.size)}</div>
              </div>
              <button className="btn-ghost text-sm" onClick={pdf.reset} disabled={!!progress}>{t('changeFile')}</button>
            </div>
            <div className="grid gap-6 md:grid-cols-[1fr_380px]">
              <div className="card space-y-4 p-5">
                <div className="grid grid-cols-2 gap-3">
                  {sides.map(([k, label]) => (
                    <label key={k} className="text-sm font-medium">{label} (mm)
                      <input type="number" min={0} step={1} className="input mt-1" value={m[k]} data-testid={`crop-${k}`}
                        onChange={(e) => setM((s) => ({ ...s, [k]: Math.max(0, Number(e.target.value) || 0) }))} />
                    </label>
                  ))}
                </div>
                <div className="space-y-2 text-sm">
                  <label className="flex items-center gap-2"><input type="radio" checked={scope === 'all'} onChange={() => setScope('all')} /> {L('모든 페이지', 'All pages')}</label>
                  <label className="flex items-center gap-2"><input type="radio" checked={scope === 'range'} onChange={() => setScope('range')} data-testid="scope-range" /> {L('지정한 페이지만', 'Only these pages')}</label>
                  {scope === 'range' && <input className="input" placeholder="1-3, 7" value={rangeText} onChange={(e) => setRangeText(e.target.value)} data-testid="crop-range" />}
                </div>
                {progress ? <ProgressPanel done={progress.done} total={progress.total} label={t('processing')} onCancel={() => job.current?.cancel()} />
                  : <button className="btn-primary w-full py-3 text-lg" onClick={run} data-testid="run">{L('PDF 자르기', 'Crop PDF')}</button>}
              </div>
              <div className="card p-4">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-medium">{L('미리보기', 'Preview')}</span>
                  <label className="flex items-center gap-1">p.<input type="number" min={1} max={pdf.pageCount} className="input w-20 py-1" value={previewPage} onChange={(e) => setPreviewPage(Number(e.target.value) || 1)} /></label>
                </div>
                <div className="relative mx-auto w-fit overflow-hidden">
                  <canvas ref={canvas} className="block max-w-full border border-slate-200 bg-white dark:border-slate-700" />
                  {size && (
                    <div className="pointer-events-none absolute border-2 border-blue-600 bg-blue-500/5" data-testid="crop-overlay"
                      style={{ top: `${pct(m.top, size.h)}%`, bottom: `${pct(m.bottom, size.h)}%`, left: `${pct(m.left, size.w)}%`, right: `${pct(m.right, size.w)}%`, boxShadow: '0 0 0 9999px rgba(15,23,42,.35)' }} />
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-500">{L('파란 사각형 안쪽만 남습니다.', 'Only the area inside the blue box is kept.')}</p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
