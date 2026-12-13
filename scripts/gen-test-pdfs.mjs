// 테스트용 대용량 PDF 생성기 (개발 전용, 배포에 포함되지 않음)
// 사용법: node scripts/gen-test-pdfs.mjs <출력폴더> <MB> [MB...]
//   각 페이지에 약 415KB의 서로 다른 JPEG 이미지를 넣어 "스캔본"처럼 큰 PDF를 만든다.
//   node scripts/gen-test-pdfs.mjs <출력폴더> text <페이지수>  → 텍스트 위주 PDF
import { PDFDocument, StandardFonts, rgb } from '@cantoo/pdf-lib';
import fs from 'node:fs';
import path from 'node:path';

const [outDir, ...args] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

async function scanLike(mb) {
  const jpgs = Array.from({ length: 8 }, (_, i) => fs.readFileSync(path.join(outDir, `n${i}.jpg`)));
  const pages = Math.round((mb * 1024 * 1024) / jpgs[0].length);
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const img = await doc.embedJpg(jpgs[i % 8]); // 매번 새 객체 → 실제 용량 증가
    const page = doc.addPage([595, 842]);
    page.drawImage(img, { x: 40, y: 120, width: 515, height: 662 });
    page.drawText(`Page ${i + 1} / ${pages}`, { x: 40, y: 60, size: 28, font, color: rgb(0.1, 0.2, 0.6) });
  }
  const bytes = await doc.save();
  const file = path.join(outDir, `scan_${mb}MB_${pages}p.pdf`);
  fs.writeFileSync(file, bytes);
  console.log(file, (bytes.length / 1048576).toFixed(1), 'MB');
}

async function textHeavy(n) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  for (let i = 0; i < n; i++) {
    const page = doc.addPage([595, 842]);
    for (let l = 0; l < 40; l++) {
      page.drawText(`Page ${i + 1} line ${l + 1}: The quick brown fox jumps over the lazy dog.`, { x: 40, y: 800 - l * 19, size: 11, font });
    }
  }
  const bytes = await doc.save();
  const file = path.join(outDir, `text_${n}p.pdf`);
  fs.writeFileSync(file, bytes);
  console.log(file, (bytes.length / 1048576).toFixed(1), 'MB');
}

if (args[0] === 'text') await textHeavy(Number(args[1]));
else for (const mb of args) await scanLike(Number(mb));
