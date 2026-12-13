// 화면과 워커가 함께 쓰는 가벼운 도우미 (PDF 라이브러리를 불러오지 않음 → 화면 번들 크기 절약)
export const MM = 72 / 25.4;

/** 표준 글꼴(WinAnsi)로 표현할 수 없는 문자(한글 등)가 있으면 true */
export const needsUnicodeFont = (s: string) => /[^\x20-\x7e]/.test(s);

export function formatPageNumber(fmt: 'n' | 'n/total' | 'dash' | 'page', n: number, total: number) {
  if (fmt === 'n/total') return `${n} / ${total}`;
  if (fmt === 'dash') return `- ${n} -`;
  if (fmt === 'page') return `Page ${n}`;
  return String(n);
}
