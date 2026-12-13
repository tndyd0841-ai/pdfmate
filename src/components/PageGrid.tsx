// 가상 스크롤 썸네일 그리드: 화면에 보이는 줄만 DOM 에 만들고, 보이는 페이지만 렌더링한다.
// 800페이지 파일도 동시에 그리는 썸네일은 수십 개 이하로 유지된다.
import { useEffect, useLayoutEffect, useRef, useState, memo } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { Check } from 'lucide-react';
import { renderThumb, type PreviewDoc } from '../lib/preview';

const CELL_W = 132;
const GAP = 12;

const Thumb = memo(function Thumb({ doc, index, width, selected, onToggle, mark }: { doc: PreviewDoc; index: number; width: number; selected: boolean; onToggle?: (i: number) => void; mark?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    // 스크롤 중 빠르게 지나가는 칸은 그리지 않도록 약간 지연
    let cancel = () => {};
    const timer = setTimeout(() => { cancel = renderThumb(doc, index, ref.current!, width); }, 80);
    return () => { clearTimeout(timer); cancel(); };
  }, [doc, index, width]);
  return (
    <button type="button" onClick={() => onToggle?.(index)} disabled={!onToggle}
      className={`group relative flex flex-col items-center gap-1 rounded-lg p-1.5 text-left ${selected ? 'bg-blue-100 ring-2 ring-blue-500 dark:bg-blue-950' : 'hover:bg-slate-100 dark:hover:bg-slate-800'} ${onToggle ? 'cursor-pointer' : 'cursor-default'}`}>
      <div className="flex w-full items-center justify-center overflow-hidden rounded border border-slate-200 bg-white dark:border-slate-700" style={{ height: width * 1.35 }}>
        <canvas ref={ref} className="max-h-full max-w-full" style={{ width }} />
      </div>
      <span className="text-xs tabular-nums text-slate-600 dark:text-slate-300">{index + 1}{mark && <span className="ml-1 rounded bg-slate-200 px-1 text-[10px] dark:bg-slate-700">{mark}</span>}</span>
      {selected && <Check className="absolute right-2 top-2 size-5 rounded-full bg-blue-600 p-0.5 text-white" />}
    </button>
  );
});

export function PageGrid({ doc, pageCount, selected, onToggle, markOf }: { doc: PreviewDoc; pageCount: number; selected?: Set<number>; onToggle?: (i: number) => void; markOf?: (i: number) => string | undefined }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => { setWidth(el.clientWidth); setOffset(el.getBoundingClientRect().top + window.scrollY); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cols = Math.max(2, Math.floor((width + GAP) / (CELL_W + GAP)));
  const cellW = Math.floor((width - GAP * (cols - 1)) / cols);
  const thumbW = cellW - 12;
  const rowH = thumbW * 1.35 + 34 + GAP;
  const rows = Math.ceil(pageCount / cols);
  const v = useWindowVirtualizer({ count: rows, estimateSize: () => rowH, overscan: 2, scrollMargin: offset });
  useEffect(() => { v.measure(); }, [rowH, v]);
  return (
    <div ref={wrap} data-testid="page-grid">
      <div style={{ height: v.getTotalSize(), position: 'relative' }}>
        {v.getVirtualItems().map((row) => (
          <div key={row.key} style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${row.start - v.options.scrollMargin}px)`, display: 'grid', gridTemplateColumns: `repeat(${cols}, ${cellW}px)`, gap: GAP }}>
            {Array.from({ length: cols }, (_, c) => row.index * cols + c).filter((i) => i < pageCount).map((i) => (
              <Thumb key={i} doc={doc} index={i} width={thumbW} selected={!!selected?.has(i)} onToggle={onToggle} mark={markOf?.(i)} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
