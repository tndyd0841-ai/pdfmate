// 페이지 정리: 삭제 · 순서 변경(드래그/버튼) · 회전 · 빈 페이지 삽입을 한 화면에서.
import { useEffect, useLayoutEffect, useRef, useState, memo, type ReactNode } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { RotateCcw, RotateCw, Trash2, ChevronLeft, ChevronRight, FilePlus2, Undo2, FileText } from 'lucide-react';
import { useI18n, useL } from '../i18n';
import { FileDrop, Alert, ProgressPanel, ResultList, type ResultFile } from '../components/common';
import { renderThumb, type PreviewDoc } from '../lib/preview';
import { runJob, JobError } from '../lib/runJob';
import { formatBytes } from '../lib/download';
import { useSinglePdf } from '../lib/useSinglePdf';
import { parsePageList, baseName, RangeError_ } from '../core/ranges';
import type { PageEdit } from '../core/organize';
import { errorText } from './SplitTool';

type Item = { key: number; from?: number; rotate: number };
let seq = 1;

/** 가상 스크롤 격자 (보이는 줄만 렌더링) */
export function VirtualGrid<T>({ items, cell, minCell = 150, extraH = 64 }: { items: T[]; cell: (item: T, index: number, width: number) => ReactNode; minCell?: number; extraH?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => { setWidth(el.clientWidth); setOffset(el.getBoundingClientRect().top + window.scrollY); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const GAP = 12;
  const cols = Math.max(2, Math.floor((width + GAP) / (minCell + GAP)));
  const cellW = Math.floor((width - GAP * (cols - 1)) / cols);
  const rowH = cellW + extraH + GAP;
  const v = useWindowVirtualizer({ count: Math.ceil(items.length / cols), estimateSize: () => rowH, overscan: 2, scrollMargin: offset });
  useEffect(() => { v.measure(); }, [rowH, v]);
  return (
    <div ref={wrap} data-testid="organize-grid">
      <div style={{ height: v.getTotalSize(), position: 'relative' }}>
        {v.getVirtualItems().map((row) => (
          <div key={row.key} style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${row.start - v.options.scrollMargin}px)`, display: 'grid', gridTemplateColumns: `repeat(${cols}, ${cellW}px)`, gap: GAP }}>
            {Array.from({ length: cols }, (_, c) => row.index * cols + c).filter((i) => i < items.length).map((i) => cell(items[i], i, cellW))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** 회전을 CSS로 미리 보여주는 썸네일. 정사각형 칸 안에서 긴 변이 92%를 넘지 않아 회전해도 넘치지 않는다 */
export const RotThumb = memo(function RotThumb({ doc, from, rotate, size }: { doc: PreviewDoc; from?: number; rotate: number; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (from === undefined || !ref.current) return;
    let cancel = () => {};
    const timer = setTimeout(() => { cancel = renderThumb(doc, from, ref.current!, size * 0.92); }, 80);
    return () => { clearTimeout(timer); cancel(); };
  }, [doc, from, size]);
  return (
    <div className="flex items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800" style={{ width: size, height: size }}>
      {from === undefined
        ? <div className="flex aspect-[1/1.41] items-center justify-center border border-dashed border-slate-300 bg-white text-xs text-slate-400 dark:bg-slate-900" style={{ height: '80%', transform: `rotate(${rotate}deg)`, transition: 'transform .15s' }}>＋</div>
        : <canvas ref={ref} style={{ maxWidth: '92%', maxHeight: '92%', transform: `rotate(${rotate}deg)`, transition: 'transform .15s', background: '#fff' }} />}
    </div>
  );
});

export default function OrganizeTool({ focus }: { focus?: 'delete' | 'reorder' | 'rotate' | 'blank' }) {
  const { t } = useI18n();
  const L = useL();
  const pdf = useSinglePdf();
  const [items, setItems] = useState<Item[]>([]);
  const [deleteText, setDeleteText] = useState('');
  const [dragKey, setDragKey] = useState<number | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ResultFile[] | null>(null);
  const job = useRef<ReturnType<typeof runJob> | null>(null);
  useEffect(() => () => { job.current?.cancel(); }, []);

  const initItems = (n: number) => setItems(Array.from({ length: n }, (_, i) => ({ key: seq++, from: i, rotate: 0 })));
  useEffect(() => { if (pdf.doc) initItems(pdf.pageCount); }, [pdf.doc, pdf.pageCount]);

  const update = (key: number, f: (it: Item) => Item | null) => setItems((s) => s.flatMap((it) => (it.key === key ? (f(it) ? [f(it)!] : []) : [it])));
  const move = (i: number, d: number) => setItems((s) => {
    const j = i + d;
    if (j < 0 || j >= s.length) return s;
    const a = [...s]; [a[i], a[j]] = [a[j], a[i]]; return a;
  });
  const insertBlankAfter = (i: number) => setItems((s) => [...s.slice(0, i + 1), { key: seq++, rotate: 0 }, ...s.slice(i + 1)]);
  const rotateAll = (d: number) => setItems((s) => s.map((it) => ({ ...it, rotate: it.rotate + d })));
  const deleteByText = () => {
    pdf.setError('');
    try {
      const del = new Set(parsePageList(deleteText, pdf.pageCount));
      setItems((s) => s.filter((it) => it.from === undefined || !del.has(it.from)));
      setDeleteText('');
    } catch (e) {
      pdf.setError(t('err_range') + (e instanceof RangeError_ ? e.detail || deleteText : deleteText));
    }
  };
  const dropOn = (key: number) => {
    if (dragKey === null || dragKey === key) return;
    setItems((s) => {
      const a = [...s];
      const from = a.findIndex((x) => x.key === dragKey);
      const [m] = a.splice(from, 1);
      a.splice(a.findIndex((x) => x.key === key), 0, m);
      return a;
    });
  };

  const changed = items.length !== pdf.pageCount || items.some((it, i) => it.from !== i || it.rotate % 360 !== 0);

  const run = async () => {
    if (!pdf.file) return;
    if (items.length === 0) return pdf.setError(t('err_empty'));
    pdf.setError('');
    // 빈 페이지는 바로 앞 원본 페이지와 같은 크기로
    let lastFrom: number | undefined;
    const edits: PageEdit[] = items.map((it) => {
      if (it.from !== undefined) { lastFrom = it.from; return { from: it.from, rotate: it.rotate }; }
      return { blank: true, like: lastFrom ?? items.find((x) => x.from !== undefined)?.from, rotate: it.rotate };
    });
    setProgress({ done: 0, total: edits.length });
    const out: ResultFile[] = [];
    const j = runJob({ type: 'organize', file: pdf.file, edits }, (d, tt) => setProgress({ done: d, total: tt }),
      (f) => out.push({ name: `${baseName(pdf.file!.name)}_edited.pdf`, blob: f.blob, detail: `${items.length}${t('pages')}` }));
    job.current = j;
    try { await j.promise; setResult(out); }
    catch (e) {
      const code = e instanceof JobError ? e.code : 'generic';
      if (code === 'cancelled') pdf.setWarn(t('cancelled'));
      else pdf.setError(errorText(code, e instanceof JobError ? e.detail : String(e), t));
    } finally { setProgress(null); job.current = null; }
  };

  const titles = {
    delete: L('페이지 삭제', 'Delete pages'), reorder: L('페이지 순서 변경', 'Reorder pages'),
    rotate: L('페이지 회전', 'Rotate pages'), blank: L('빈 페이지 삽입', 'Insert blank pages'),
  };
  const iconBtn = 'rounded p-1.5 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-700';

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-bold">{focus ? titles[focus] : L('페이지 정리', 'Organize pages')}</h1>
      <p className="mt-2 text-slate-500">{L('페이지를 삭제·회전하고, 끌어서 순서를 바꾸고, 빈 페이지를 넣을 수 있습니다. 한 번에 여러 작업을 한 뒤 저장하세요.', 'Delete, rotate, drag to reorder and insert blank pages — then save once.')}</p>
      <div className="mt-6 space-y-4">
        {pdf.error && <Alert onClose={() => pdf.setError('')}>{pdf.error}</Alert>}
        {pdf.warn && <Alert kind="warn" onClose={() => pdf.setWarn('')}>{pdf.warn}</Alert>}
        {!pdf.file && !pdf.loading && <FileDrop onFiles={pdf.pick} />}
        {pdf.loading && <ProgressPanel done={0} total={1} label={t('loading')} />}
        {result && pdf.file && <ResultList files={result} zipName="edited.zip" onReset={() => { setResult(null); pdf.reset(); setItems([]); }} />}
        {pdf.file && pdf.doc && !result && (
          <>
            <div className="card flex flex-wrap items-center gap-3 p-4">
              <FileText className="size-8 text-indigo-600" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{pdf.file.name}</div>
                <div className="text-sm text-slate-500" data-testid="file-meta">{pdf.pageCount} {t('pages')} · {formatBytes(pdf.file.size)} → <b data-testid="result-count">{items.length}</b> {t('pages')}</div>
              </div>
              <button className="btn-ghost text-sm" onClick={() => { pdf.reset(); setItems([]); }} disabled={!!progress}>{t('changeFile')}</button>
            </div>

            {progress ? <ProgressPanel done={progress.done} total={progress.total} label={t('processing')} onCancel={() => job.current?.cancel()} /> : (
              <div className="card z-10 flex flex-wrap items-center gap-2 p-3 sm:sticky sm:top-14">
                <button className="btn-ghost px-3 py-2 text-sm" onClick={() => rotateAll(-90)} data-testid="rotate-all-left"><RotateCcw className="size-4" />{L('모두 왼쪽', 'All left')}</button>
                <button className="btn-ghost px-3 py-2 text-sm" onClick={() => rotateAll(90)} data-testid="rotate-all-right"><RotateCw className="size-4" />{L('모두 오른쪽', 'All right')}</button>
                <button className="btn-ghost px-3 py-2 text-sm" onClick={() => insertBlankAfter(items.length - 1)} data-testid="blank-end"><FilePlus2 className="size-4" />{L('끝에 빈 페이지', 'Blank at end')}</button>
                <div className="flex items-center gap-1">
                  <input className="input w-36 py-2 text-sm" placeholder={L('삭제할 쪽: 2,5-7', 'Delete: 2,5-7')} value={deleteText} onChange={(e) => setDeleteText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && deleteByText()} data-testid="delete-input" />
                  <button className="btn-ghost px-3 py-2 text-sm" onClick={deleteByText} data-testid="delete-apply"><Trash2 className="size-4" />{L('삭제', 'Delete')}</button>
                </div>
                <button className="btn-ghost px-3 py-2 text-sm" onClick={() => initItems(pdf.pageCount)} disabled={!changed}><Undo2 className="size-4" />{L('원래대로', 'Reset')}</button>
                <button className="btn-primary ml-auto px-6" onClick={run} disabled={!changed} data-testid="run">{L('적용하고 저장', 'Apply & save')}</button>
              </div>
            )}
            <p className="text-xs text-slate-500">{L('PC에서는 페이지를 끌어서 순서를 바꿀 수 있고, 휴대폰에서는 ‹ › 버튼을 쓰세요.', 'Drag pages to reorder on desktop; use ‹ › on mobile.')}</p>

            <VirtualGrid items={items} minCell={150} extraH={64} cell={(it, i, w) => (
              <div key={it.key} draggable={!progress} onDragStart={() => setDragKey(it.key)} onDragEnd={() => setDragKey(null)} onDragOver={(e) => e.preventDefault()} onDrop={() => dropOn(it.key)}
                className={`flex flex-col items-center gap-1 rounded-lg p-1 ${dragKey === it.key ? 'opacity-40' : ''}`} data-testid="org-item">
                <RotThumb doc={pdf.doc!} from={it.from} rotate={it.rotate} size={w - 8} />
                <div className="text-xs text-slate-500" data-testid="org-label">{i + 1} · {it.from !== undefined ? `p.${it.from + 1}` : L('빈 페이지', 'Blank')}</div>
                <div className="flex">
                  <button className={iconBtn} onClick={() => move(i, -1)} disabled={i === 0 || !!progress} aria-label={L('앞으로', 'Move left')}><ChevronLeft className="size-4" /></button>
                  <button className={iconBtn} onClick={() => update(it.key, (x) => ({ ...x, rotate: x.rotate - 90 }))} aria-label={L('왼쪽 회전', 'Rotate left')}><RotateCcw className="size-4" /></button>
                  <button className={iconBtn} onClick={() => update(it.key, (x) => ({ ...x, rotate: x.rotate + 90 }))} aria-label={L('오른쪽 회전', 'Rotate right')} data-testid="rot-right"><RotateCw className="size-4" /></button>
                  <button className={iconBtn} onClick={() => insertBlankAfter(i)} aria-label={L('뒤에 빈 페이지', 'Blank after')}><FilePlus2 className="size-4" /></button>
                  <button className={`${iconBtn} text-red-600`} onClick={() => update(it.key, () => null)} aria-label={L('삭제', 'Delete')} data-testid="del"><Trash2 className="size-4" /></button>
                  <button className={iconBtn} onClick={() => move(i, 1)} disabled={i === items.length - 1 || !!progress} aria-label={L('뒤로', 'Move right')} data-testid="move-right"><ChevronRight className="size-4" /></button>
                </div>
              </div>
            )} />
          </>
        )}
      </div>
    </div>
  );
}
