// 기능 목록. status 가 'ready' 인 기능만 사용 가능하도록 노출한다 (작동하지 않는 기능을 완료로 표시하지 않음).
import {
  Scissors, Combine, FileOutput, Trash2, ArrowUpDown, RotateCw, Crop, FilePlus2,
  Minimize2, ImageDown, Gauge, Eraser, FileImage, Image, FileType2, Images, Type, ScanText,
  TextCursorInput, ImagePlus, Shapes, Highlighter, Hash, Droplets, Signature,
  Lock, Unlock, FileText, Sheet, Presentation, Wrench, GitCompare, type LucideIcon,
} from 'lucide-react';
import type { Key } from './i18n';

export type ToolStatus = 'ready' | 'planned';
export type Tool = { id: string; cat: Key; icon: LucideIcon; color: string; ko: string; en: string; descKo: string; descEn: string; status: ToolStatus; keywords: string };

const T = (id: string, cat: Key, icon: LucideIcon, color: string, ko: string, en: string, descKo: string, descEn: string, status: ToolStatus = 'planned', keywords = ''): Tool =>
  ({ id, cat, icon, color, ko, en, descKo, descEn, status, keywords });

export const tools: Tool[] = [
  T('split', 'catOrganize', Scissors, 'text-rose-600 bg-rose-50 dark:bg-rose-950', 'PDF 분할', 'Split PDF', '범위·페이지 수·용량 기준으로 나누기', 'Split by range, count or size', 'ready', '나누기 자르기 split divide 추출'),
  T('merge', 'catOrganize', Combine, 'text-blue-600 bg-blue-50 dark:bg-blue-950', 'PDF 합치기', 'Merge PDF', '여러 PDF를 하나로', 'Combine PDFs into one', 'ready', '병합 결합 merge join combine'),
  T('extract', 'catOrganize', FileOutput, 'text-orange-600 bg-orange-50 dark:bg-orange-950', '페이지 추출', 'Extract pages', '원하는 페이지만 새 PDF로', 'Pick pages into a new PDF', 'ready', 'extract 추출 선택'),
  T('delete', 'catOrganize', Trash2, 'text-red-600 bg-red-50 dark:bg-red-950', '페이지 삭제', 'Delete pages', '필요 없는 페이지 제거', 'Remove pages', 'planned', 'delete remove 삭제 제거'),
  T('reorder', 'catOrganize', ArrowUpDown, 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950', '페이지 순서 변경', 'Reorder pages', '끌어서 순서 바꾸기', 'Drag to reorder', 'planned', 'order sort 정렬 순서'),
  T('rotate', 'catOrganize', RotateCw, 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950', '페이지 회전', 'Rotate pages', '90° 단위 회전', 'Rotate by 90°', 'planned', 'rotate 회전'),
  T('crop', 'catOrganize', Crop, 'text-teal-600 bg-teal-50 dark:bg-teal-950', 'PDF 자르기', 'Crop PDF', '여백·영역 잘라내기', 'Trim margins', 'planned', 'crop 여백 trim'),
  T('blank', 'catOrganize', FilePlus2, 'text-slate-600 bg-slate-100 dark:bg-slate-800', '빈 페이지 삽입', 'Insert blank page', '원하는 위치에 빈 페이지', 'Add blank pages', 'planned', 'blank insert 빈 삽입'),
  T('compress', 'catOptimize', Minimize2, 'text-green-600 bg-green-50 dark:bg-green-950', 'PDF 압축', 'Compress PDF', '용량 줄이기', 'Reduce file size', 'planned', 'compress 압축 용량 줄이기'),
  T('resample', 'catOptimize', ImageDown, 'text-lime-600 bg-lime-50 dark:bg-lime-950', '이미지 해상도 조절', 'Downsample images', 'PDF 속 이미지 DPI 낮추기', 'Lower image DPI', 'planned', 'dpi resolution 해상도'),
  T('info', 'catOptimize', Gauge, 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950', 'PDF 용량 확인', 'PDF size info', '페이지 수·용량·정보 보기', 'Pages, size, info', 'planned', 'info size 정보 용량'),
  T('metadata', 'catOptimize', Eraser, 'text-stone-600 bg-stone-100 dark:bg-stone-800', '메타데이터 제거', 'Remove metadata', '작성자 등 숨은 정보 삭제', 'Strip hidden info', 'planned', 'metadata 메타 개인정보'),
  T('jpg2pdf', 'catConvert', FileImage, 'text-amber-600 bg-amber-50 dark:bg-amber-950', 'JPG → PDF', 'JPG to PDF', '사진을 PDF로', 'Images to PDF', 'planned', 'jpg jpeg image 사진 이미지'),
  T('png2pdf', 'catConvert', Image, 'text-yellow-600 bg-yellow-50 dark:bg-yellow-950', 'PNG → PDF', 'PNG to PDF', 'PNG 이미지를 PDF로', 'PNG to PDF', 'planned', 'png image 이미지'),
  T('pdf2jpg', 'catConvert', Images, 'text-pink-600 bg-pink-50 dark:bg-pink-950', 'PDF → JPG', 'PDF to JPG', '페이지를 JPG 이미지로', 'Pages to JPG', 'planned', 'jpg image 이미지 변환'),
  T('pdf2png', 'catConvert', FileType2, 'text-fuchsia-600 bg-fuchsia-50 dark:bg-fuchsia-950', 'PDF → PNG', 'PDF to PNG', '페이지를 PNG 이미지로', 'Pages to PNG', 'planned', 'png image 이미지 변환'),
  T('text', 'catConvert', Type, 'text-violet-600 bg-violet-50 dark:bg-violet-950', '텍스트 추출', 'Extract text', 'PDF 글자를 TXT로', 'PDF text to TXT', 'planned', 'text txt 텍스트 글자'),
  T('ocr', 'catConvert', ScanText, 'text-purple-600 bg-purple-50 dark:bg-purple-950', 'OCR 문자 인식', 'OCR', '스캔본에서 글자 인식', 'Recognize scanned text', 'planned', 'ocr 스캔 인식'),
  T('addtext', 'catEdit', TextCursorInput, 'text-blue-600 bg-blue-50 dark:bg-blue-950', '텍스트 추가', 'Add text', '페이지에 글자 쓰기', 'Write on pages', 'planned', 'text 글자 편집 edit'),
  T('addimage', 'catEdit', ImagePlus, 'text-sky-600 bg-sky-50 dark:bg-sky-950', '이미지 추가', 'Add image', '페이지에 이미지 넣기', 'Place images', 'planned', 'image 이미지 편집'),
  T('shapes', 'catEdit', Shapes, 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950', '도형 추가', 'Add shapes', '사각형·원·선', 'Rectangles, circles, lines', 'planned', 'shape 도형'),
  T('annotate', 'catEdit', Highlighter, 'text-yellow-600 bg-yellow-50 dark:bg-yellow-950', '형광펜·주석', 'Highlight & notes', '강조 표시와 메모', 'Highlight and comment', 'planned', 'highlight 형광펜 주석 메모'),
  T('pagenum', 'catEdit', Hash, 'text-slate-600 bg-slate-100 dark:bg-slate-800', '페이지 번호', 'Page numbers', '쪽 번호 넣기', 'Number pages', 'planned', 'page number 번호 쪽'),
  T('watermark', 'catEdit', Droplets, 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950', '워터마크 추가', 'Add watermark', '글자·이미지 워터마크', 'Text or image watermark', 'planned', 'watermark 워터마크'),
  T('sign', 'catEdit', Signature, 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950', '서명 이미지 추가', 'Add signature', '서명 이미지 삽입', 'Place a signature image', 'planned', 'sign 서명 사인'),
  T('protect', 'catSecurity', Lock, 'text-red-600 bg-red-50 dark:bg-red-950', 'PDF 암호 설정', 'Protect PDF', '열기 암호 걸기', 'Add a password', 'planned', 'password 암호 잠금 lock'),
  T('unlock', 'catSecurity', Unlock, 'text-green-600 bg-green-50 dark:bg-green-950', 'PDF 잠금 해제', 'Unlock PDF', '알고 있는 암호로 해제', 'Remove a known password', 'planned', 'unlock 해제 암호'),
  T('word', 'catExtra', FileText, 'text-blue-700 bg-blue-50 dark:bg-blue-950', 'PDF ↔ Word', 'PDF ↔ Word', '기술 검토 중', 'Under review', 'planned', 'word docx 워드'),
  T('excel', 'catExtra', Sheet, 'text-green-700 bg-green-50 dark:bg-green-950', 'PDF ↔ Excel', 'PDF ↔ Excel', '기술 검토 중', 'Under review', 'planned', 'excel xlsx 엑셀'),
  T('ppt', 'catExtra', Presentation, 'text-orange-700 bg-orange-50 dark:bg-orange-950', 'PDF ↔ PowerPoint', 'PDF ↔ PowerPoint', '기술 검토 중', 'Under review', 'planned', 'ppt pptx 파워포인트'),
  T('repair', 'catExtra', Wrench, 'text-stone-600 bg-stone-100 dark:bg-stone-800', '손상된 PDF 복구', 'Repair PDF', '기술 검토 중', 'Under review', 'planned', 'repair 복구 손상'),
  T('compare', 'catExtra', GitCompare, 'text-violet-600 bg-violet-50 dark:bg-violet-950', 'PDF 비교', 'Compare PDF', '기술 검토 중', 'Under review', 'planned', 'compare diff 비교'),
];

export const categories: Key[] = ['catOrganize', 'catOptimize', 'catConvert', 'catEdit', 'catSecurity', 'catExtra'];
