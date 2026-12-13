import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowDown, X, Plus, FileText, GripVertical } from 'lucide-react';
import { useI18n } from '../i18n';
import { FileDrop, Alert, ProgressPanel, ResultList, isPdfFile, MAX_BYTES, overMobileLimit, type ResultFile } from '../components/common';
import { runJob, JobError } from '../lib/runJob';
import { formatBytes } from '../lib/download';
import { errorText } from './SplitTool';

type Item = { id: number; file: File };
let nextId = 1;

export default function MergeTool() {
  const { t } = useI18n();
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState('');
  const [warn, setWarn] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ResultFile[] | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const job = useRef<ReturnType<typeof runJob> | null>(null);
  const addInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { job.current?.cancel(); }, []);

  const add = (files: File[]) => {
    setError('');
    const pdfs = files.filter(isPdfFile);
    if (pdfs.length < files.length) setError(t('err_notPdf'));
    // 휴대폰·태블릿: 합계 150MB를 넘기는 파일은 추가하지 않는다
    let total = items.reduce((s, i) => s + i.file.size, 0);
    const accepted: File[] = [];
    for (const f of pdfs) {
      if (overMobileLimit(total + f.size)) { setError(t('err_mobileLimitTotal', { size: formatBytes(total + f.size) })); continue; }
      total += f.size;
      accepted.push(f);
    }
    setItems((s) => [...s, ...accepted.map((file) => ({ id: nextId++, file }))]);
    if (total > MAX_BYTES) setWarn(t('err_tooBig'));
  };
  const move = (i: number, d: number) => setItems((s) => {
    const a = [...s]; const j = i + d;
    if (j < 0 || j >= a.length) return s;
    [a[i], a[j]] = [a[j], a[i]];
    return a;
  });
  const dropOn = (targetId: number) => {
    if (dragId === null || dragId === targetId) return;
    setItems((s) => {
      const a = [...s];
      const from = a.findIndex((x) => x.id === dragId);
      const to = a.findIndex((x) => x.id === targetId);
      const [m] = a.splice(from, 1);
      a.splice(to, 0, m);
      return a;
    });
  };

  const run = async () => {
    if (items.length < 2) return setError(t('needTwo'));
    setError('');
    setProgress({ done: 0, total: items.length });
    const out: ResultFile[] = [];
    const j = runJob({ type: 'merge', files: items.map((i) => i.file) }, (done, total) => setProgress({ done, total }),
      (f) => out.push({ name: 'merged.pdf', blob: f.blob, detail: `${items.length}${t('files')}` }));
    job.current = j;
    try {
      await j.promise;
      setResult(out);
    } catch (e) {
      const code = e instanceof JobError ? e.code : 'generic';
      if (code === 'cancelled') setWarn(t('cancelled'));
      else {
        const msg = errorText(code, e instanceof JobError ? e.detail : String(e), t);
        setError(msg);
      }
    } finally { setProgress(null); job.current = null; }
  };

  const total = items.reduce((s, i) => s + i.file.size, 0);
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-3xl font-bold">{t('merge_title')}</h1>
      <p className="mt-2 text-slate-500">{t('merge_desc')}</p>
      <div className="mt-6 space-y-4">
        {error && <Alert onClose={() => setError('')}>{error}</Alert>}
        {warn && <Alert kind="warn" onClose={() => setWarn('')}>{warn}</Alert>}
        {result ? (
          <ResultList files={result} zipName="merged.zip" onReset={() => { setResult(null); setItems([]); }} />
        ) : items.length === 0 ? (
          <FileDrop multiple onFiles={add} />
        ) : (
          <>
            <ul className="card divide-y divide-slate-100 dark:divide-slate-800" data-testid="merge-list">
              {items.map((it, i) => (
                <li key={it.id} draggable={!progress} onDragStart={() => setDragId(it.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => dropOn(it.id)}
                  className={`flex items-center gap-3 px-3 py-3 ${dragId === it.id ? 'opacity-50' : ''}`} onDragEnd={() => setDragId(null)}>
                  <GripVertical className="hidden size-5 cursor-grab text-slate-400 sm:block" />
                  <span className="w-6 text-center text-sm tabular-nums text-slate-500">{i + 1}</span>
                  <FileText className="size-6 shrink-0 text-blue-600" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{it.file.name}</div>
                    <div className="text-xs text-slate-500">{formatBytes(it.file.size)}</div>
                  </div>
                  <button className="rounded p-2 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => move(i, -1)} aria-label={t('moveUp')} disabled={!!progress}><ArrowUp className="size-4" /></button>
                  <button className="rounded p-2 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => move(i, 1)} aria-label={t('moveDown')} disabled={!!progress}><ArrowDown className="size-4" /></button>
                  <button className="rounded p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950" onClick={() => setItems((s) => s.filter((x) => x.id !== it.id))} aria-label={t('remove')} disabled={!!progress}><X className="size-4" /></button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn-ghost" onClick={() => addInput.current?.click()} disabled={!!progress}><Plus className="size-4" />{t('addMore')}</button>
              <input ref={addInput} type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }} />
              <span className="text-sm text-slate-500">{t('total')}: {items.length}{t('files')} · {formatBytes(total)}</span>
              {!progress && <button className="btn-primary ml-auto px-10 py-3 text-lg" onClick={run} data-testid="run">{t('runMerge')}</button>}
            </div>
            {progress && <ProgressPanel done={progress.done} total={progress.total} label={t('processing')} onCancel={() => job.current?.cancel()} />}
          </>
        )}
      </div>
    </div>
  );
}
