import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Eye, EyeOff } from 'lucide-react';
import { useI18n, type Key } from '../i18n';
import { FileDrop, Alert, ProgressPanel, ResultList, isPdfFile, MAX_BYTES, overMobileLimit, type ResultFile } from '../components/common';
import { PageGrid } from '../components/PageGrid';
import { openPreview, type PreviewDoc } from '../lib/preview';
import { runJob, JobError, type JobFile } from '../lib/runJob';
import { formatBytes, isMobile } from '../lib/download';
import { parseRanges, parsePageList, everyN, oddEven, range, describeGroup, makeFileName, dedupeNames, baseName, RangeError_, type PageGroup } from '../core/ranges';
import type { SplitPlan } from '../lib/workerTypes';

type Mode = 'ranges' | 'every' | 'oddeven' | 'each' | 'extract' | 'size';
const MODES: Mode[] = ['ranges', 'every', 'oddeven', 'each', 'extract', 'size'];
const DEFAULT_TPL: Record<Mode, string> = {
  ranges: '{name}_p{start}-{end}', every: '{name}_{n}_p{start}-{end}', oddeven: '{name}_{label}',
  each: '{name}_p{start}', extract: '{name}_extract_{n}', size: '{name}_part{n}',
};

export default function SplitTool({ initialMode = 'ranges' }: { initialMode?: Mode }) {
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<PreviewDoc | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [warn, setWarn] = useState('');
  const [mode, setMode] = useState<Mode>(initialMode);
  const [rangesText, setRangesText] = useState('');
  const [mergeAll, setMergeAll] = useState(false);
  const [every, setEvery] = useState(50);
  const [extractText, setExtractText] = useState('');
  const [extractOne, setExtractOne] = useState(true);
  const [sizeMB, setSizeMB] = useState(20);
  const [tpl, setTpl] = useState(DEFAULT_TPL[initialMode]);
  const [showPreview, setShowPreview] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [results, setResults] = useState<ResultFile[] | null>(null);
  const [oversizeCount, setOversizeCount] = useState(0);
  const job = useRef<ReturnType<typeof runJob> | null>(null);

  useEffect(() => setTpl(DEFAULT_TPL[mode]), [mode]);
  // 화면을 떠날 때 진행 중 작업·미리보기 정리 (메모리 해제)
  useEffect(() => () => { job.current?.cancel(); }, []);
  useEffect(() => () => { doc?.destroy(); }, [doc]);

  const pickFile = async (files: File[]) => {
    setError(''); setWarn(''); setResults(null);
    const f = files[0];
    if (!f) return;
    if (!isPdfFile(f)) return setError(t('err_notPdf'));
    if (overMobileLimit(f.size)) return setError(t('err_mobileLimit', { size: formatBytes(f.size) }));
    setLoading(true);
    doc?.destroy();
    setDoc(null);
    try {
      const d = await openPreview(f);
      setFile(f); setDoc(d); setPageCount(d.numPages);
      setRangesText(`1-${Math.min(d.numPages, 50)}`);
      setExtractText('');
      setShowPreview(!(isMobile() && d.numPages > 300));
      if (f.size > MAX_BYTES) setWarn(t('err_tooBig'));
    } catch (e) {
      const name = (e as Error)?.name;
      setError(name === 'PasswordException' ? t('err_encrypted') : t('err_invalid'));
    } finally { setLoading(false); }
  };

  const selected = useMemo(() => {
    if (mode !== 'extract' || !extractText.trim()) return new Set<number>();
    try { return new Set(parsePageList(extractText, pageCount)); } catch { return new Set<number>(); }
  }, [mode, extractText, pageCount]);

  const toggle = (i: number) => {
    const s = new Set(selected);
    if (s.has(i)) s.delete(i); else s.add(i);
    setExtractText(describeGroup([...s].sort((a, b) => a - b)));
  };

  /** 현재 설정으로 만들 파일 그룹과 이름 붙이는 방법 */
  function plan(): { plan: SplitPlan; labels?: string[] } {
    switch (mode) {
      case 'ranges': {
        const g = parseRanges(rangesText, pageCount);
        return { plan: { kind: 'groups', groups: mergeAll ? [g.flat()] : g } };
      }
      case 'every': return { plan: { kind: 'groups', groups: everyN(pageCount, every) } };
      case 'oddeven': {
        const { odd, even } = oddEven(pageCount);
        return { plan: { kind: 'groups', groups: even.length ? [odd, even] : [odd] }, labels: ['odd', 'even'] };
      }
      case 'each': return { plan: { kind: 'groups', groups: range(0, pageCount - 1).map((i) => [i]) } };
      case 'extract': {
        const list = parsePageList(extractText, pageCount);
        return { plan: { kind: 'groups', groups: extractOne ? [list] : list.map((i) => [i]) } };
      }
      case 'size': return { plan: { kind: 'size', maxBytes: Math.floor(sizeMB * 1048576) } };
    }
  }

  const everyCount = pageCount ? Math.ceil(pageCount / Math.max(1, every)) : 0;

  const run = async () => {
    if (!file) return;
    setError('');
    let p: ReturnType<typeof plan>;
    try {
      if (mode === 'extract' && !extractText.trim()) return setError(t('err_noSelection'));
      p = plan();
    } catch (e) {
      return setError(e instanceof RangeError_ ? t('err_range') + (e.detail || rangesText) : t('err_generic') + String(e));
    }
    const base = baseName(file.name);
    const out: JobFile[] = [];
    setProgress({ done: 0, total: 1 });
    const j = runJob({ type: 'split', file, plan: p.plan }, (done, total) => setProgress({ done, total }), (f) => out.push(f));
    job.current = j;
    try {
      await j.promise;
      out.sort((a, b) => a.index - b.index);
      const total = out.length;
      const names = dedupeNames(out.map((f, i) => makeFileName((p.labels ? tpl.replaceAll('{label}', p.labels[i] ?? '') : tpl), base, i + 1, total, f.group)));
      setOversizeCount(out.filter((f) => f.oversize).length);
      setResults(out.map((f, i) => ({
        name: names[i], blob: f.blob,
        detail: `p.${shortPages(f.group)} (${f.group.length}${t('pages')})`,
        warn: f.oversize ? t('oversize') : undefined,
      })));
    } catch (e) {
      const code = e instanceof JobError ? e.code : 'generic';
      if (code === 'cancelled') setWarn(t('cancelled'));
      else setError(errorText(code, e instanceof JobError ? e.detail : String(e), t));
    } finally { setProgress(null); job.current = null; }
  };

  const reset = () => { setResults(null); setFile(null); doc?.destroy(); setDoc(null); setPageCount(0); setWarn(''); setError(''); };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-bold">{t('split_title')}</h1>
      <p className="mt-2 text-slate-500">{t('split_desc')}</p>
      <div className="mt-6 space-y-4">
        {error && <Alert onClose={() => setError('')}>{error}</Alert>}
        {warn && <Alert kind="warn" onClose={() => setWarn('')}>{warn}</Alert>}
        {!file && !loading && <FileDrop onFiles={pickFile} />}
        {loading && <ProgressPanel done={0} total={1} label={t('loading')} />}
        {results && file && (
          <ResultList files={results} zipName={`${baseName(file.name)}_split.zip`} onReset={reset}
            note={oversizeCount > 0 ? <Alert kind="warn">{t('oversizeNote', { n: oversizeCount })}</Alert> : undefined} />
        )}
        {file && doc && !results && (
          <>
            <div className="card flex flex-wrap items-center gap-3 p-4" data-testid="file-info">
              <FileText className="size-8 text-rose-600" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{file.name}</div>
                <div className="text-sm text-slate-500" data-testid="file-meta">{pageCount.toLocaleString()} {t('pages')} · {formatBytes(file.size)}</div>
              </div>
              <button className="btn-ghost text-sm" onClick={reset} disabled={!!progress}>{t('changeFile')}</button>
            </div>

            {progress ? (
              <ProgressPanel done={progress.done} total={progress.total} label={t('processing')} onCancel={() => job.current?.cancel()} />
            ) : (
              <div className="card space-y-5 p-5">
                <div className="flex flex-wrap gap-2" role="tablist">
                  {MODES.map((m) => (
                    <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} data-testid={`mode-${m}`}
                      className={`rounded-lg px-3 py-2 text-sm font-medium ${mode === m ? 'bg-blue-600 text-white' : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700'}`}>
                      {t(`mode_${m}` as Key)}
                    </button>
                  ))}
                </div>

                {mode === 'ranges' && (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium">{t('rangesLabel')}</label>
                    <input className="input" value={rangesText} onChange={(e) => setRangesText(e.target.value)} data-testid="ranges-input" />
                    <p className="text-xs text-slate-500">{t('rangesHint')}</p>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mergeAll} onChange={(e) => setMergeAll(e.target.checked)} /> {t('mergeRanges')}</label>
                  </div>
                )}
                {mode === 'every' && (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium">{t('everyLabel')}</label>
                    <input type="number" min={1} max={pageCount} className="input max-w-40" value={every} onChange={(e) => setEvery(Math.max(1, Number(e.target.value) || 1))} data-testid="every-input" />
                    <p className="text-sm text-slate-500">{t('everyPreview', { n: everyCount })}</p>
                  </div>
                )}
                {mode === 'oddeven' && <p className="text-sm">{t('oddEvenBody')}</p>}
                {mode === 'each' && <p className="text-sm">{t('eachBody')} ({pageCount}{t('files')})</p>}
                {mode === 'extract' && (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium">{t('extractLabel')}</label>
                    <div className="flex gap-2">
                      <input className="input" value={extractText} onChange={(e) => setExtractText(e.target.value)} placeholder="1,3,5-9" data-testid="extract-input" />
                      <button className="btn-ghost shrink-0 text-sm" onClick={() => setExtractText('')}>{t('clearSel')}</button>
                    </div>
                    <p className="text-sm text-slate-500">{selected.size} {t('selected')}</p>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={extractOne} onChange={(e) => setExtractOne(e.target.checked)} /> {t('extractOne')}</label>
                  </div>
                )}
                {mode === 'size' && (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium">{t('sizeLabel')}</label>
                    <input type="number" min={0.1} step={0.5} className="input max-w-40" value={sizeMB} onChange={(e) => setSizeMB(Math.max(0.1, Number(e.target.value) || 1))} data-testid="size-input" />
                    <p className="text-xs text-slate-500">{t('sizeBody')}</p>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-sm font-medium">{t('fileNameLabel')}</label>
                  <input className="input font-mono text-sm" value={tpl} onChange={(e) => setTpl(e.target.value)} data-testid="tpl-input" />
                  <p className="text-xs text-slate-500">{t('fileNameHint')}</p>
                </div>

                <button className="btn-primary w-full py-4 text-lg sm:w-auto sm:px-12" onClick={run} data-testid="run">{t('runSplit')}</button>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <h2 className="text-lg font-semibold">{t('previewTitle')}</h2>
              <button className="btn-ghost text-sm" onClick={() => setShowPreview((s) => !s)}>
                {showPreview ? <><EyeOff className="size-4" />{t('previewOff')}</> : <><Eye className="size-4" />{t('previewOn')}</>}
              </button>
            </div>
            {showPreview && (
              <PageGrid doc={doc} pageCount={pageCount} selected={mode === 'extract' ? selected : undefined}
                onToggle={mode === 'extract' && !progress ? toggle : undefined} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function shortPages(g: number[]) {
  const d = describeGroup(g);
  return d.length <= 40 ? d : `${d.slice(0, 30)}…${g[g.length - 1] + 1}`;
}

export function errorText(code: string, detail: string, t: (k: Key) => string) {
  if (code === 'encrypted') return t('err_encrypted');
  if (code === 'invalid') return t('err_invalid');
  if (code === 'memory') return t('err_memory');
  if (code === 'empty') return t('err_empty');
  if (code === 'cropTooBig') return t('err_cropTooBig') + detail + ')';
  if (code === 'badImage') return t('err_badImage') + detail;
  if (code === 'badPassword') return t('err_badPassword');
  if (code === 'notEncrypted') return t('err_notEncrypted');
  if (code === 'emptyText') return t('err_emptyText');
  if (code === 'fontLoad' || code === 'needFont') return t('err_fontLoad');
  return t('err_generic') + detail;
}

export type { PageGroup };
