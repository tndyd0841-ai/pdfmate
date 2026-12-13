// 페이지 범위 문자열 해석 및 분할 계획 생성 (UI·워커·테스트 공용, 순수 함수)

/** 분할 결과 한 개 = 0부터 시작하는 페이지 인덱스 목록 */
export type PageGroup = number[];

export class RangeError_ extends Error {
  code: 'empty' | 'syntax' | 'outOfRange' | 'reversed';
  detail: string;
  constructor(code: 'empty' | 'syntax' | 'outOfRange' | 'reversed', detail = '') {
    super(`${code}:${detail}`);
    this.code = code;
    this.detail = detail;
  }
}

/**
 * "1-5, 8, 10-12, 20-" 같은 문자열을 그룹 배열로 해석한다.
 * 쉼표/세미콜론/줄바꿈으로 구분된 각 항목이 하나의 그룹이 된다.
 * "20-" 는 20페이지부터 끝까지, "-5" 는 1~5페이지.
 */
export function parseRanges(input: string, pageCount: number): PageGroup[] {
  const parts = input.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) throw new RangeError_('empty');
  return parts.map((part) => {
    const m = part.replace(/\s+/g, '').replace(/[~–—]/g, '-').match(/^(\d*)(-?)(\d*)$/);
    if (!m || (!m[1] && !m[3])) throw new RangeError_('syntax', part);
    const start = m[1] ? Number(m[1]) : 1;
    const end = m[2] ? (m[3] ? Number(m[3]) : pageCount) : start;
    if (start < 1 || end > pageCount || start > pageCount) throw new RangeError_('outOfRange', part);
    if (start > end) throw new RangeError_('reversed', part);
    return range(start - 1, end - 1);
  });
}

/** 여러 범위를 하나의 페이지 목록으로 (중복 제거, 입력 순서 유지) */
export function parsePageList(input: string, pageCount: number): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const g of parseRanges(input, pageCount)) for (const p of g) if (!seen.has(p)) { seen.add(p); out.push(p); }
  return out;
}

export function range(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}

export function everyN(pageCount: number, n: number): PageGroup[] {
  if (!Number.isInteger(n) || n < 1) throw new RangeError_('syntax', String(n));
  const groups: PageGroup[] = [];
  for (let i = 0; i < pageCount; i += n) groups.push(range(i, Math.min(i + n, pageCount) - 1));
  return groups;
}

export function oddEven(pageCount: number): { odd: PageGroup; even: PageGroup } {
  const odd: number[] = [], even: number[] = [];
  for (let i = 0; i < pageCount; i++) ((i + 1) % 2 ? odd : even).push(i);
  return { odd, even };
}

/** 그룹을 사람이 읽는 범위 문자열로: [0,1,2,4] → "1-3,5" */
export function describeGroup(g: PageGroup): string {
  const out: string[] = [];
  let i = 0;
  while (i < g.length) {
    let j = i;
    while (j + 1 < g.length && g[j + 1] === g[j] + 1) j++;
    out.push(i === j ? `${g[i] + 1}` : `${g[i] + 1}-${g[j] + 1}`);
    i = j + 1;
  }
  return out.join(',');
}

/** 파일명 템플릿: {name} {n} {start} {end} {pages} */
export function makeFileName(tpl: string, base: string, n: number, total: number, g: PageGroup): string {
  const pad = String(total).length;
  let name = tpl
    .replaceAll('{name}', base)
    .replaceAll('{n}', String(n).padStart(pad, '0'))
    .replaceAll('{start}', String(g[0] + 1))
    .replaceAll('{end}', String(g[g.length - 1] + 1))
    .replaceAll('{pages}', describeGroup(g));
  name = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || `${base}_${n}`;
  return name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`;
}

/** 같은 이름이 생기면 (2), (3)을 붙여 ZIP 내부 충돌 방지 */
export function dedupeNames(names: string[]): string[] {
  const used = new Map<string, number>();
  return names.map((n) => {
    const key = n.toLowerCase();
    const c = used.get(key) ?? 0;
    used.set(key, c + 1);
    return c === 0 ? n : n.replace(/\.pdf$/i, ` (${c + 1}).pdf`);
  });
}

export function baseName(fileName: string): string {
  return fileName.replace(/\.pdf$/i, '') || 'document';
}
