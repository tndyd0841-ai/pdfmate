import { createContext, useContext, useState, type ReactNode } from 'react';

export type Lang = 'ko' | 'en';

const dict = {
  appTagline: { ko: '회원가입 없이, 무료로, 내 브라우저 안에서만 처리하는 PDF 도구', en: 'Free PDF tools that run entirely in your browser — no sign-up, no uploads' },
  searchPlaceholder: { ko: '기능 검색 (예: 분할, 합치기, 회전)', en: 'Search tools (e.g. split, merge, rotate)' },
  privacyBadge: { ko: '파일이 서버로 전송되지 않습니다', en: 'Your files never leave your device' },
  catOrganize: { ko: 'PDF 구성', en: 'Organize' },
  catOptimize: { ko: 'PDF 최적화', en: 'Optimize' },
  catConvert: { ko: '파일 변환', en: 'Convert' },
  catEdit: { ko: 'PDF 편집', en: 'Edit' },
  catSecurity: { ko: 'PDF 보안', en: 'Security' },
  catExtra: { ko: '추가 검토 기능', en: 'Under review' },
  comingSoon: { ko: '준비 중', en: 'Coming soon' },
  comingSoonBody: { ko: '이 기능은 아직 개발 중입니다. 작동하지 않는 기능은 사용할 수 없도록 막아두었습니다.', en: 'This tool is still in development. Unfinished tools are disabled.' },
  noResults: { ko: '검색 결과가 없습니다.', en: 'No tools found.' },
  home: { ko: '홈', en: 'Home' },
  privacy: { ko: '개인정보처리방침', en: 'Privacy' },
  licenses: { ko: '오픈소스 라이선스', en: 'Open-source licenses' },
  back: { ko: '모든 도구', en: 'All tools' },
  selectPdf: { ko: 'PDF 파일 선택', en: 'Select PDF file' },
  selectPdfs: { ko: 'PDF 파일 선택 (여러 개 가능)', en: 'Select PDF files' },
  orDrop: { ko: '또는 파일을 여기에 끌어다 놓으세요', en: 'or drop files here' },
  maxSizeMobile: { ko: '휴대폰·태블릿은 파일당 최대 150MB · 브라우저 안에서만 처리', en: 'Up to 150MB per file on phones/tablets · processed locally' },
  maxSize: { ko: '파일당 최대 400MB · 브라우저 안에서만 처리', en: 'Up to 400MB per file · processed locally' },
  pages: { ko: '페이지', en: 'pages' },
  loading: { ko: '파일을 읽는 중…', en: 'Reading file…' },
  changeFile: { ko: '다른 파일', en: 'Change file' },
  cancel: { ko: '취소', en: 'Cancel' },
  cancelled: { ko: '작업을 취소했습니다.', en: 'Cancelled.' },
  processing: { ko: '처리 중…', en: 'Processing…' },
  done: { ko: '완료', en: 'Done' },
  download: { ko: '다운로드', en: 'Download' },
  downloadZip: { ko: '전체 ZIP 다운로드', en: 'Download all (ZIP)' },
  zipping: { ko: 'ZIP 만드는 중…', en: 'Creating ZIP…' },
  startOver: { ko: '처음부터 다시', en: 'Start over' },
  results: { ko: '결과 파일', en: 'Results' },
  files: { ko: '개 파일', en: 'files' },
  // 분할
  split_title: { ko: 'PDF 분할', en: 'Split PDF' },
  split_desc: { ko: '페이지 범위, 페이지 수, 용량 기준으로 PDF를 여러 파일로 나눕니다.', en: 'Split a PDF by ranges, page count or file size.' },
  mode_ranges: { ko: '범위 지정', en: 'Custom ranges' },
  mode_every: { ko: 'N페이지마다', en: 'Every N pages' },
  mode_oddeven: { ko: '홀수/짝수', en: 'Odd / even' },
  mode_each: { ko: '페이지별', en: 'Every page' },
  mode_extract: { ko: '페이지 추출', en: 'Extract pages' },
  mode_size: { ko: '용량 기준', en: 'By file size' },
  rangesLabel: { ko: '페이지 범위 (쉼표로 구분하면 각각 별도 파일)', en: 'Page ranges (each comma-separated item becomes a file)' },
  rangesHint: { ko: '예: 1-50, 51-120, 121-  (121- 는 끝까지)', en: 'e.g. 1-50, 51-120, 121-  (121- means to the end)' },
  mergeRanges: { ko: '모든 범위를 하나의 PDF로 합치기', en: 'Merge all ranges into one PDF' },
  everyLabel: { ko: '몇 페이지마다 나눌까요?', en: 'Pages per file' },
  everyPreview: { ko: '{n}개 파일이 만들어집니다', en: '{n} files will be created' },
  oddEvenBody: { ko: '홀수 페이지 PDF와 짝수 페이지 PDF, 2개 파일을 만듭니다.', en: 'Creates two files: odd pages and even pages.' },
  eachBody: { ko: '모든 페이지를 각각 1페이지짜리 PDF로 만듭니다.', en: 'Creates a one-page PDF for every page.' },
  extractLabel: { ko: '추출할 페이지 (미리보기에서 클릭해도 선택됩니다)', en: 'Pages to extract (or click thumbnails)' },
  extractOne: { ko: '선택한 페이지를 하나의 PDF로 합치기', en: 'Combine selected pages into one PDF' },
  selected: { ko: '선택됨', en: 'selected' },
  clearSel: { ko: '선택 해제', en: 'Clear' },
  sizeLabel: { ko: '파일당 최대 용량 (MB)', en: 'Max size per file (MB)' },
  sizeBody: { ko: '실제로 PDF를 만들어 용량을 확인하면서 나눕니다. 글꼴 등 공통 데이터가 파일마다 들어가므로 결과 합계는 원본보다 클 수 있습니다.', en: 'Each part is actually generated and measured. Shared data such as fonts is repeated in every part, so the total may exceed the original.' },
  oversize: { ko: '한 페이지가 목표 용량보다 큽니다', en: 'This single page exceeds the target size' },
  oversizeNote: { ko: '{n}개 파일은 한 페이지만으로도 목표 용량을 넘습니다. 페이지를 더 나눌 수 없어 그대로 저장했습니다.', en: '{n} file(s) exceed the target even with a single page; they could not be split further.' },
  fileNameLabel: { ko: '결과 파일명 규칙', en: 'Output file name' },
  fileNameHint: { ko: '{name}=원본 이름, {n}=순번, {start}/{end}=시작/끝 페이지', en: '{name}=original, {n}=number, {start}/{end}=page range' },
  runSplit: { ko: 'PDF 분할하기', en: 'Split PDF' },
  previewTitle: { ko: '페이지 미리보기', en: 'Page preview' },
  previewOff: { ko: '미리보기 숨기기', en: 'Hide preview' },
  previewOn: { ko: '미리보기 보기', en: 'Show preview' },
  // 합치기
  merge_title: { ko: 'PDF 합치기', en: 'Merge PDF' },
  merge_desc: { ko: '여러 PDF를 원하는 순서대로 하나로 합칩니다.', en: 'Combine multiple PDFs in the order you want.' },
  addMore: { ko: '파일 추가', en: 'Add files' },
  runMerge: { ko: 'PDF 합치기', en: 'Merge PDF' },
  needTwo: { ko: '2개 이상의 파일을 선택하세요.', en: 'Select at least two files.' },
  moveUp: { ko: '위로', en: 'Up' },
  moveDown: { ko: '아래로', en: 'Down' },
  remove: { ko: '삭제', en: 'Remove' },
  total: { ko: '합계', en: 'Total' },
  // 오류
  err_encrypted: { ko: '암호가 걸린 PDF입니다. 먼저 "PDF 잠금 해제"로 암호를 해제한 뒤 다시 시도해 주세요.', en: 'This PDF is password-protected. Unlock it first, then try again.' },
  err_invalid: { ko: 'PDF 파일을 읽을 수 없습니다. 파일이 손상되었거나 PDF가 아닐 수 있습니다.', en: 'Could not read this PDF. It may be damaged or not a PDF.' },
  err_notPdf: { ko: 'PDF 파일만 선택할 수 있습니다.', en: 'Only PDF files are supported.' },
  err_tooBig: { ko: '파일이 400MB를 넘습니다. 기기 메모리에 따라 처리에 실패할 수 있습니다.', en: 'This file is larger than 400MB and may fail depending on device memory.' },
  err_memory: { ko: '기기 메모리가 부족해 처리하지 못했습니다. 다른 탭과 앱을 닫거나, PC에서 시도해 보세요.', en: 'Ran out of memory. Close other tabs/apps or try on a computer.' },
  err_range: { ko: '페이지 범위를 확인해 주세요: ', en: 'Check the page range: ' },
  err_generic: { ko: '처리 중 오류가 발생했습니다: ', en: 'An error occurred: ' },
  err_empty: { ko: '결과에 남는 페이지가 없습니다. 최소 1페이지는 있어야 합니다.', en: 'No pages left. Keep at least one page.' },
  err_cropTooBig: { ko: '자르기 여백이 페이지보다 큽니다. 여백을 줄여 주세요. (페이지 ', en: 'Crop margins are larger than the page. Reduce them. (page ' },
  err_badImage: { ko: 'JPG 또는 PNG 이미지만 변환할 수 있습니다. 손상되었거나 지원하지 않는 형식입니다: ', en: 'Only JPG or PNG images are supported. Damaged or unsupported: ' },
  err_badPassword: { ko: '암호가 맞지 않습니다. 대소문자와 한/영 입력 상태를 확인해 주세요.', en: 'Wrong password. Check letter case and input language.' },
  err_notEncrypted: { ko: '이 PDF에는 암호가 걸려 있지 않습니다. 잠금 해제가 필요 없습니다.', en: 'This PDF is not password-protected.' },
  err_emptyText: { ko: '워터마크 문구를 입력하세요.', en: 'Enter watermark text.' },
  err_fontLoad: { ko: '한글 글꼴을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.', en: 'Could not load the Korean font. Check your connection and retry.' },
  err_noSelection: { ko: '추출할 페이지를 선택하세요.', en: 'Select pages to extract.' },
  err_mobileLimit: { ko: '휴대폰·태블릿에서는 150MB 이하 파일만 처리할 수 있습니다 (선택한 파일: {size}). 더 큰 파일은 PC에서 이용해 주세요.', en: 'Phones and tablets support files up to 150MB (selected: {size}). Please use a computer for larger files.' },
  err_mobileLimitTotal: { ko: '휴대폰·태블릿에서는 합계 150MB까지 합칠 수 있습니다 (현재 합계: {size}). 파일을 줄이거나 PC에서 이용해 주세요.', en: 'Phones and tablets can merge up to 150MB in total (current: {size}). Remove files or use a computer.' },
} as const;

export type Key = keyof typeof dict;
type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: Key, vars?: Record<string, string | number>) => string };
const I18n = createContext<Ctx>(null as never);

function initialLang(): Lang {
  try {
    const s = localStorage.getItem('lang');
    if (s === 'ko' || s === 'en') return s;
  } catch { /* 저장소 사용 불가 */ }
  return 'ko'; // 한국어 기본, 영어는 상단 버튼으로 전환
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const setLang = (l: Lang) => {
    setLangState(l);
    document.documentElement.lang = l;
    try { localStorage.setItem('lang', l); } catch { /* 무시 */ }
  };
  const t = (k: Key, vars?: Record<string, string | number>) => {
    let s: string = dict[k][lang];
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.replaceAll(`{${a}}`, String(b));
    return s;
  };
  return <I18n.Provider value={{ lang, setLang, t }}>{children}</I18n.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useI18n = () => useContext(I18n);

/** 화면 전용 짧은 문구용: L('한국어', 'English') */
// eslint-disable-next-line react-refresh/only-export-components
export function useL() {
  const { lang } = useContext(I18n);
  return (ko: string, en: string) => (lang === 'ko' ? ko : en);
}
