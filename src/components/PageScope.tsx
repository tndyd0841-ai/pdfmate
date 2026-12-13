// "적용할 페이지" 선택: 전체 / 첫 페이지 제외 / 지정한 페이지
import { useL } from '../i18n';
import { parsePageList, range } from '../core/ranges';

export type Scope = { mode: 'all' | 'skipFirst' | 'range'; text: string };

/** 선택을 0부터 시작하는 페이지 목록으로. 잘못된 범위면 RangeError_ 를 던진다 */
export function resolveScope(s: Scope, pageCount: number): number[] {
  if (s.mode === 'all') return range(0, pageCount - 1);
  if (s.mode === 'skipFirst') return pageCount > 1 ? range(1, pageCount - 1) : [];
  return parsePageList(s.text, pageCount);
}

export function PageScope({ value, onChange, allowSkipFirst = true }: { value: Scope; onChange: (s: Scope) => void; allowSkipFirst?: boolean }) {
  const L = useL();
  return (
    <fieldset className="space-y-2 text-sm">
      <legend className="mb-1 font-medium">{L('적용할 페이지', 'Pages')}</legend>
      <label className="flex items-center gap-2"><input type="radio" checked={value.mode === 'all'} onChange={() => onChange({ ...value, mode: 'all' })} /> {L('모든 페이지', 'All pages')}</label>
      {allowSkipFirst && <label className="flex items-center gap-2"><input type="radio" checked={value.mode === 'skipFirst'} onChange={() => onChange({ ...value, mode: 'skipFirst' })} data-testid="scope-skipfirst" /> {L('첫 페이지(표지) 제외', 'Skip first page (cover)')}</label>}
      <label className="flex items-center gap-2"><input type="radio" checked={value.mode === 'range'} onChange={() => onChange({ ...value, mode: 'range' })} data-testid="scope-range" /> {L('지정한 페이지만', 'Only these pages')}</label>
      {value.mode === 'range' && <input className="input" placeholder="1-3, 7" value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })} data-testid="scope-text" />}
    </fieldset>
  );
}
