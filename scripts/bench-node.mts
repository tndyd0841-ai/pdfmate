// 대용량 PDF 처리 벤치마크 (Node). 사용법: npx tsx scripts/bench-node.mts <pdf> [splitEvery] [sizeMB]
import fs from 'node:fs';
import { openPdf, splitByGroups, splitBySize } from '../src/core/pdfOps';
import { everyN } from '../src/core/ranges';

const [file, every = '50', sizeMB = '20'] = process.argv.slice(2);
const mb = (n: number) => (n / 1048576).toFixed(0);
let peak = 0;
const tick = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 50);

const t0 = performance.now();
const buf = fs.readFileSync(file);
const src = await openPdf(new Uint8Array(buf.buffer, buf.byteOffset, buf.length));
const t1 = performance.now();
let outBytes = 0, outFiles = 0;
await splitByGroups(src, everyN(src.getPageCount(), Number(every)), (b) => { outBytes += b.length; outFiles++; });
const t2 = performance.now();
let sizeFiles = 0, maxSeen = 0;
await splitBySize(src, Number(sizeMB) * 1048576, (b) => { sizeFiles++; maxSeen = Math.max(maxSeen, b.length); });
const t3 = performance.now();
clearInterval(tick);
console.log(JSON.stringify({
  file: file.split('/').pop(), pages: src.getPageCount(),
  loadSec: ((t1 - t0) / 1000).toFixed(1),
  splitEverySec: ((t2 - t1) / 1000).toFixed(1), files: outFiles, outMB: mb(outBytes),
  sizeSplitSec: ((t3 - t2) / 1000).toFixed(1), sizeFiles, largestMB: (maxSeen / 1048576).toFixed(2),
  peakRssMB: mb(peak),
}));
