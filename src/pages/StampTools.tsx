// 페이지 번호 추가 · 워터마크 추가
import { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { useI18n, useL } from '../i18n';
import { FileDrop, Alert, ProgressPanel, ResultList } from '../components/common';
import { PageScope, resolveScope, type Scope } from '../components/PageScope';
import { renderThumb } from '../lib/preview';
import { formatBytes } from '../lib/download';
import { useSinglePdf } from '../lib/useSinglePdf';
import { useEditJob } from '../lib/useEditJob';
import { baseName, RangeError_ } from '../core/ranges';
import { formatPageNumber, needsUnicodeFont } from '../core/units';
import type { Position, PageNumberOptions } from '../core/edit';

const hexToRgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

/** 첫 적용 페이지 미리보기 + 위에 겹쳐 그릴 내용 */
function Preview({ doc, page, children }: { doc: NonNullable<ReturnType<typeof useSinglePdf>['doc']>; page: number; children: (size: { w: number; h: number; scale: number }) => React.ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const CSS_W = 320;
  useEffect(() => {
    let alive = true;
    doc.getPage(page + 1).then((p) => { if (alive) { const v = p.getViewport({ scale: 1 }); setSize({ w: v.width, h: v.height }); } });
    const cancel = renderThumb(doc, page, canvas.current!, CSS_W);
    return () => { alive = false; cancel(); };
  }, [doc, page]);
  return (
    <div className="relative mx-auto w-fit overflow-hidden border border-slate-200 bg-white dark:border-slate-700">
      <canvas ref={canvas} className="block" style={{ width: CSS_W }} />
      {size && children({ w: size.w, h: size.h, scale: CSS_W / size.w })}
    </div>
  );
}

function Frame({ title, desc, pdf, job, children, preview }: { title: string; desc: string; pdf: ReturnType<typeof useSinglePdf>; job: ReturnType<typeof useEditJob>; children: React.ReactNode; preview: React.ReactNode }) {
  const { t } = useI18n();
  const L = useL();
  const noteText: Record<string, string> = { read: L('파일 읽는 중…', 'Reading…'), apply: L('적용 중…', 'Applying…'), font: L('한글 글꼴 불러오는 중 (처음 한 번 약 6MB)…', 'Loading Korean font (~6MB, first time only)…'), save: L('저장 중…', 'Saving…') };
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-2 text-slate-500">{desc}</p>
      <div className="mt-6 space-y-4">
        {pdf.error && <Alert onClose={() => pdf.setError('')}>{pdf.error}</Alert>}
        {pdf.warn && <Alert kind="warn" onClose={() => pdf.setWarn('')}>{pdf.warn}</Alert>}
        {!pdf.file && !pdf.loading && <FileDrop onFiles={pdf.pick} />}
        {pdf.loading && <ProgressPanel done={0} total={1} label={t('loading')} />}
        {job.result && <ResultList files={job.result} zipName="result.zip" onReset={() => { job.setResult(null); pdf.reset(); }} />}
        {pdf.file && pdf.doc && !job.result && (
          <>
            <div className="card flex flex-wrap items-center gap-3 p-4">
              <FileText className="size-8 text-blue-600" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{pdf.file.name}</div>
                <div className="text-sm text-slate-500" data-testid="file-meta">{pdf.pageCount} {t('pages')} · {formatBytes(pdf.file.size)}</div>
              </div>
              <button className="btn-ghost text-sm" onClick={pdf.reset} disabled={!!job.progress}>{t('changeFile')}</button>
            </div>
            <div className="grid gap-6 md:grid-cols-[1fr_360px]">
              <div className="card space-y-5 p-5">
                {job.progress ? <ProgressPanel done={job.progress.done} total={job.progress.total} label={noteText[job.progress.note ?? ''] ?? t('processing')} onCancel={job.cancel} /> : children}
              </div>
              <div className="card p-4"><div className="mb-2 text-sm font-medium">{L('미리보기', 'Preview')}</div>{preview}</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function PageNumberTool() {
  const { t } = useI18n();
  const L = useL();
  const pdf = useSinglePdf();
  const job = useEditJob(pdf.setError, pdf.setWarn);
  const [pos, setPos] = useState<Position>('bc');
  const [format, setFormat] = useState<PageNumberOptions['format']>('n');
  const [start, setStart] = useState(1);
  const [fontSize, setFontSize] = useState(11);
  const [margin, setMargin] = useState(10);
  const [color, setColor] = useState('#000000');
  const [scope, setScope] = useState<Scope>({ mode: 'all', text: '' });

  let pages: number[] = [];
  try { pages = pdf.doc ? resolveScope(scope, pdf.pageCount) : []; } catch { pages = []; }

  const run = () => {
    if (!pdf.file) return;
    let list: number[];
    try { list = resolveScope(scope, pdf.pageCount); } catch (e) { return pdf.setError(t('err_range') + (e instanceof RangeError_ ? e.detail : '')); }
    if (!list.length) return pdf.setError(t('err_noSelection'));
    pdf.setError('');
    job.run(pdf.file, { kind: 'pageNumbers', options: { pages: list, position: pos, format, start, fontSize, marginMm: margin, color: hexToRgb(color) } }, `${baseName(pdf.file.name)}_numbered.pdf`, `${list.length}${t('pages')}`);
  };
  const posGrid: Position[] = ['tl', 'tc', 'tr', 'bl', 'bc', 'br'];
  const sample = formatPageNumber(format, start, start + Math.max(pages.length, 1) - 1);

  return (
    <Frame title={L('페이지 번호 추가', 'Add page numbers')} desc={L('원하는 위치와 형식으로 쪽 번호를 넣습니다.', 'Add page numbers in the position and style you want.')} pdf={pdf} job={job}
      preview={pdf.doc && (pages.length ? (
        <Preview doc={pdf.doc} page={pages[0]}>{({ w, h, scale }) => {
          const m = margin * 2.8346 * scale, fs = fontSize * scale;
          return <div className="absolute whitespace-nowrap font-[Helvetica,Arial,sans-serif] leading-none" style={{ fontSize: fs, color, [pos[0] === 't' ? 'top' : 'bottom']: m, ...(pos[1] === 'l' ? { left: m } : pos[1] === 'r' ? { right: m } : { left: (w * scale) / 2, transform: 'translateX(-50%)' }), maxHeight: h * scale }}>{sample}</div>;
        }}</Preview>) : <p className="text-sm text-slate-500">{L('선택된 페이지가 없습니다.', 'No pages selected.')}</p>)}>
      <div>
        <div className="mb-1 text-sm font-medium">{L('위치', 'Position')}</div>
        <div className="grid w-48 grid-cols-3 gap-1 rounded-lg border border-slate-200 p-1 dark:border-slate-700">
          {posGrid.map((p) => (
            <button key={p} onClick={() => setPos(p)} data-testid={`pos-${p}`} aria-label={p}
              className={`h-9 rounded ${pos === p ? 'bg-blue-600' : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800'} ${p[0] === 'b' ? 'mt-6' : ''}`} />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm font-medium">
        <label>{L('형식', 'Format')}
          <select className="input mt-1" value={format} onChange={(e) => setFormat(e.target.value as PageNumberOptions['format'])} data-testid="num-format">
            <option value="n">1</option><option value="n/total">1 / 10</option><option value="dash">- 1 -</option><option value="page">Page 1</option>
          </select>
        </label>
        <label>{L('시작 번호', 'Start at')}<input type="number" min={0} className="input mt-1" value={start} onChange={(e) => setStart(Math.max(0, Number(e.target.value) || 0))} data-testid="num-start" /></label>
        <label>{L('글자 크기', 'Font size')}<input type="number" min={6} max={72} className="input mt-1" value={fontSize} onChange={(e) => setFontSize(Math.min(72, Math.max(6, Number(e.target.value) || 11)))} /></label>
        <label>{L('가장자리 여백 (mm)', 'Margin (mm)')}<input type="number" min={0} max={50} className="input mt-1" value={margin} onChange={(e) => setMargin(Math.min(50, Math.max(0, Number(e.target.value) || 0)))} /></label>
        <label>{L('색상', 'Color')}<input type="color" className="mt-1 block h-10 w-20 cursor-pointer rounded border border-slate-300" value={color} onChange={(e) => setColor(e.target.value)} /></label>
      </div>
      <PageScope value={scope} onChange={setScope} />
      <button className="btn-primary w-full py-3 text-lg" onClick={run} data-testid="run">{L('페이지 번호 넣기', 'Add page numbers')}</button>
    </Frame>
  );
}

export function WatermarkTool() {
  const { t } = useI18n();
  const L = useL();
  const pdf = useSinglePdf();
  const job = useEditJob(pdf.setError, pdf.setWarn);
  const [text, setText] = useState('대외비');
  const [fontSize, setFontSize] = useState(60);
  const [opacity, setOpacity] = useState(25);
  const [angle, setAngle] = useState(45);
  const [color, setColor] = useState('#ff0000');
  const [layout, setLayout] = useState<'center' | 'tile'>('center');
  const [scope, setScope] = useState<Scope>({ mode: 'all', text: '' });

  let pages: number[] = [];
  try { pages = pdf.doc ? resolveScope(scope, pdf.pageCount) : []; } catch { pages = []; }

  const run = () => {
    if (!pdf.file) return;
    if (!text.trim()) return pdf.setError(t('err_emptyText'));
    let list: number[];
    try { list = resolveScope(scope, pdf.pageCount); } catch (e) { return pdf.setError(t('err_range') + (e instanceof RangeError_ ? e.detail : '')); }
    if (!list.length) return pdf.setError(t('err_noSelection'));
    pdf.setError('');
    job.run(pdf.file, { kind: 'watermark', options: { pages: list, text, fontSize, opacity: opacity / 100, angle, color: hexToRgb(color), layout } }, `${baseName(pdf.file.name)}_watermark.pdf`, `${list.length}${t('pages')}`);
  };

  return (
    <Frame title={L('워터마크 추가', 'Add watermark')} desc={L('"대외비", "사본" 같은 글자를 페이지 위에 반투명하게 넣습니다. 한글도 지원합니다.', 'Stamp semi-transparent text such as "CONFIDENTIAL" on pages. Korean supported.')} pdf={pdf} job={job}
      preview={pdf.doc && (pages.length ? (
        <Preview doc={pdf.doc} page={pages[0]}>{({ w, h, scale }) => {
          const style = { fontSize: fontSize * scale, color, opacity: opacity / 100, transform: `translate(-50%,-50%) rotate(${-angle}deg)` };
          if (layout === 'center') return <div className="absolute whitespace-nowrap leading-none" style={{ left: (w * scale) / 2, top: (h * scale) / 2, ...style }}>{text}</div>;
          const cells = [];
          for (let y = 0.1; y < 1.1; y += 0.25) for (let x = 0; x < 1.2; x += 0.5) cells.push(<div key={`${x}-${y}`} className="absolute whitespace-nowrap leading-none" style={{ left: `${(x + (Math.round(y * 4) % 2) * 0.25) * 100}%`, top: `${y * 100}%`, ...style }}>{text}</div>);
          return <>{cells}</>;
        }}</Preview>) : <p className="text-sm text-slate-500">{L('선택된 페이지가 없습니다.', 'No pages selected.')}</p>)}>
      <label className="block text-sm font-medium">{L('워터마크 문구', 'Text')}
        <input className="input mt-1" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} data-testid="wm-text" />
      </label>
      {needsUnicodeFont(text) && <p className="text-xs text-slate-500">{L('한글 등 특수 문자가 있어 무료 글꼴(Noto Sans KR)을 처음 한 번 내려받습니다(약 6MB). PDF에는 사용한 글자만 들어갑니다.', 'Non-Latin text: a free font (Noto Sans KR, ~6MB) is downloaded once. Only used glyphs are embedded.')}</p>}
      <div className="grid grid-cols-2 gap-3 text-sm font-medium">
        <label>{L('글자 크기', 'Font size')}<input type="number" min={8} max={200} className="input mt-1" value={fontSize} onChange={(e) => setFontSize(Math.min(200, Math.max(8, Number(e.target.value) || 60)))} /></label>
        <label>{L('각도', 'Angle')}
          <select className="input mt-1" value={angle} onChange={(e) => setAngle(Number(e.target.value))}>
            <option value={45}>{L('대각선 ↗ 45°', 'Diagonal 45°')}</option><option value={0}>{L('가로 0°', 'Horizontal 0°')}</option><option value={-45}>{L('대각선 ↘ -45°', 'Diagonal -45°')}</option><option value={90}>{L('세로 90°', 'Vertical 90°')}</option>
          </select>
        </label>
        <label>{L('투명도', 'Opacity')} ({opacity}%)<input type="range" min={5} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="mt-3 w-full" /></label>
        <label>{L('색상', 'Color')}<input type="color" className="mt-1 block h-10 w-20 cursor-pointer rounded border border-slate-300" value={color} onChange={(e) => setColor(e.target.value)} /></label>
      </div>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="radio" checked={layout === 'center'} onChange={() => setLayout('center')} /> {L('가운데 하나', 'Single, centered')}</label>
        <label className="flex items-center gap-2"><input type="radio" checked={layout === 'tile'} onChange={() => setLayout('tile')} data-testid="wm-tile" /> {L('바둑판 반복', 'Tiled')}</label>
      </div>
      <PageScope value={scope} onChange={setScope} />
      <button className="btn-primary w-full py-3 text-lg" onClick={run} data-testid="run">{L('워터마크 넣기', 'Add watermark')}</button>
    </Frame>
  );
}
