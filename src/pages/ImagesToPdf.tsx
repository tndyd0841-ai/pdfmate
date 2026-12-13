// JPG/PNG → PDF. 이미지 원본 데이터를 재압축 없이 넣고, 휴대폰 사진의 EXIF 방향을 보정한다.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowDown, X, Plus } from 'lucide-react';
import { useI18n, useL } from '../i18n';
import { FileDrop, Alert, ProgressPanel, ResultList, overMobileLimit, type ResultFile } from '../components/common';
import { runJob, JobError } from '../lib/runJob';
import { formatBytes } from '../lib/download';
import type { ImagePageOptions } from '../core/organize';
import { errorText } from './SplitTool';

type Item = { id: number; file: File; url: string };
let nextId = 1;
const ACCEPT = 'image/jpeg,image/png,.jpg,.jpeg,.png';
const isImage = (f: File) => /^image\/(jpeg|png)$/.test(f.type) || /\.(jpe?g|png)$/i.test(f.name);

export default function ImagesToPdf({ kind }: { kind: 'jpg' | 'png' }) {
  const { t } = useI18n();
  const L = useL();
  const [items, setItems] = useState<Item[]>([]);
  const [opt, setOpt] = useState<ImagePageOptions>({ pageSize: 'a4', orientation: 'auto', marginMm: 0 });
  const [error, setError] = useState('');
  const [warn, setWarn] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ResultFile[] | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const job = useRef<ReturnType<typeof runJob> | null>(null);
  const addInput = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  // 화면을 떠날 때 미리보기용 Object URL 해제
  useEffect(() => () => { job.current?.cancel(); itemsRef.current.forEach((i) => URL.revokeObjectURL(i.url)); }, []);

  const add = async (files: File[]) => {
    setError('');
    // 확장자뿐 아니라 실제 파일 내용(JPG/PNG 시그니처)까지 확인
    const checks = await Promise.all(files.map(async (f) => {
      if (!isImage(f)) return false;
      const h = new Uint8Array(await f.slice(0, 4).arrayBuffer());
      return (h[0] === 0xff && h[1] === 0xd8) || (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47);
    }));
    const ok = files.filter((_, i) => checks[i]);
    if (ok.length < files.length) setError(t('err_badImage') + files.filter((_, i) => !checks[i]).map((f) => f.name).join(', '));
    let total = items.reduce((s, i) => s + i.file.size, 0);
    const accepted: File[] = [];
    for (const f of ok) {
      if (overMobileLimit(total + f.size)) { setError(t('err_mobileLimitTotal', { size: formatBytes(total + f.size) })); continue; }
      total += f.size; accepted.push(f);
    }
    // 파일명 순으로 정렬해서 추가 (사진 촬영 순서와 대체로 일치)
    accepted.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    setItems((s) => [...s, ...accepted.map((file) => ({ id: nextId++, file, url: URL.createObjectURL(file) }))]);
  };
  const remove = (id: number) => setItems((s) => { const it = s.find((x) => x.id === id); if (it) URL.revokeObjectURL(it.url); return s.filter((x) => x.id !== id); });
  const move = (i: number, d: number) => setItems((s) => { const j = i + d; if (j < 0 || j >= s.length) return s; const a = [...s]; [a[i], a[j]] = [a[j], a[i]]; return a; });
  const dropOn = (id: number) => {
    if (dragId === null || dragId === id) return;
    setItems((s) => { const a = [...s]; const [m] = a.splice(a.findIndex((x) => x.id === dragId), 1); a.splice(a.findIndex((x) => x.id === id), 0, m); return a; });
  };

  const run = async () => {
    if (!items.length) return;
    setError('');
    setProgress({ done: 0, total: items.length });
    const out: ResultFile[] = [];
    const j = runJob({ type: 'images', files: items.map((i) => i.file), options: opt }, (d, tt) => setProgress({ done: d, total: tt }),
      (f) => out.push({ name: items.length === 1 ? items[0].file.name.replace(/\.[^.]+$/, '') + '.pdf' : 'images.pdf', blob: f.blob, detail: `${items.length}${t('pages')}` }));
    job.current = j;
    try { await j.promise; setResult(out); }
    catch (e) {
      const code = e instanceof JobError ? e.code : 'generic';
      if (code === 'cancelled') setWarn(t('cancelled'));
      else setError(errorText(code, e instanceof JobError ? e.detail : String(e), t));
    } finally { setProgress(null); job.current = null; }
  };

  const title = kind === 'jpg' ? L('JPG → PDF 변환', 'JPG to PDF') : L('PNG → PDF 변환', 'PNG to PDF');
  const reset = () => { items.forEach((i) => URL.revokeObjectURL(i.url)); setItems([]); setResult(null); };
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-2 text-slate-500">{L('JPG·PNG 사진을 화질 손실 없이 PDF로 만듭니다. 여러 장을 넣으면 한 PDF로 묶입니다. 휴대폰 사진 방향도 자동 보정합니다.', 'Turn JPG/PNG images into one PDF without quality loss. Phone photo orientation is fixed automatically.')}</p>
      <div className="mt-6 space-y-4">
        {error && <Alert onClose={() => setError('')}>{error}</Alert>}
        {warn && <Alert kind="warn" onClose={() => setWarn('')}>{warn}</Alert>}
        {result ? <ResultList files={result} zipName="images.zip" onReset={reset} />
          : items.length === 0 ? <FileDrop multiple accept={ACCEPT} label={L('이미지 선택 (여러 장 가능)', 'Select images')} onFiles={add} />
          : (
            <>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4" data-testid="image-list">
                {items.map((it, i) => (
                  <li key={it.id} draggable={!progress} onDragStart={() => setDragId(it.id)} onDragEnd={() => setDragId(null)} onDragOver={(e) => e.preventDefault()} onDrop={() => dropOn(it.id)}
                    className={`card flex flex-col gap-2 p-2 ${dragId === it.id ? 'opacity-40' : ''}`}>
                    {/* 브라우저가 EXIF 방향을 반영해 보여주므로 결과 PDF와 같은 모습 */}
                    <div className="flex aspect-square items-center justify-center overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                      <img src={it.url} alt="" loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" />
                    </div>
                    <div className="truncate text-xs" title={it.file.name}>{i + 1}. {it.file.name}</div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{formatBytes(it.file.size)}</span>
                      <span className="flex">
                        <button className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-700" onClick={() => move(i, -1)} aria-label={L('앞으로', 'Up')}><ArrowUp className="size-4" /></button>
                        <button className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-700" onClick={() => move(i, 1)} aria-label={L('뒤로', 'Down')}><ArrowDown className="size-4" /></button>
                        <button className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950" onClick={() => remove(it.id)} aria-label={L('삭제', 'Remove')}><X className="size-4" /></button>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="card grid gap-4 p-4 sm:grid-cols-3">
                <label className="text-sm font-medium">{L('용지 크기', 'Page size')}
                  <select className="input mt-1" value={opt.pageSize} onChange={(e) => setOpt({ ...opt, pageSize: e.target.value as ImagePageOptions['pageSize'] })} data-testid="page-size">
                    <option value="a4">A4</option><option value="letter">Letter</option><option value="fit">{L('이미지 크기 그대로', 'Same as image')}</option>
                  </select>
                </label>
                <label className="text-sm font-medium">{L('방향', 'Orientation')}
                  <select className="input mt-1" value={opt.orientation} disabled={opt.pageSize === 'fit'} onChange={(e) => setOpt({ ...opt, orientation: e.target.value as ImagePageOptions['orientation'] })}>
                    <option value="auto">{L('자동 (이미지에 맞춤)', 'Auto')}</option><option value="portrait">{L('세로', 'Portrait')}</option><option value="landscape">{L('가로', 'Landscape')}</option>
                  </select>
                </label>
                <label className="text-sm font-medium">{L('여백 (mm)', 'Margin (mm)')}
                  <input type="number" min={0} max={50} className="input mt-1" value={opt.marginMm} onChange={(e) => setOpt({ ...opt, marginMm: Math.min(50, Math.max(0, Number(e.target.value) || 0)) })} />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button className="btn-ghost" onClick={() => addInput.current?.click()} disabled={!!progress}><Plus className="size-4" />{L('이미지 추가', 'Add images')}</button>
                <input ref={addInput} type="file" accept={ACCEPT} multiple className="hidden" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }} />
                <span className="text-sm text-slate-500">{items.length}{L('장', ' images')} · {formatBytes(items.reduce((s, i) => s + i.file.size, 0))}</span>
                {!progress && <button className="btn-primary ml-auto px-10 py-3 text-lg" onClick={run} data-testid="run">{L('PDF로 변환', 'Convert to PDF')}</button>}
              </div>
              {progress && <ProgressPanel done={progress.done} total={progress.total} label={t('processing')} onCancel={() => job.current?.cancel()} />}
            </>
          )}
      </div>
    </div>
  );
}
