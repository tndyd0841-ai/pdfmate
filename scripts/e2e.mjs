// 실제 브라우저(헤드리스 크롬) 통합 테스트 + 대용량 성능 측정
// 사용법: (vite preview 실행 후) node scripts/e2e.mjs <테스트PDF폴더> [baseURL]
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const base = process.argv[3] ?? 'http://localhost:4173/';
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); };

// 크롬 전체 프로세스 메모리(RSS) 최고치 측정
let peak = 0;
const sample = () => { try { const kb = execSync("ps -C chrome -o rss= | awk '{s+=$1} END {print s}'").toString().trim(); peak = Math.max(peak, Number(kb) / 1024); } catch { /* */ } };
const sampler = setInterval(sample, 200);

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--js-flags=--max-old-space-size=4096'] });
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
// 헤드리스에서 저장 대화상자를 띄울 수 없으므로 Blob 다운로드 경로로 테스트
await ctx.addInitScript(() => { delete window.showSaveFilePicker; });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const external = [];
page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u); });

// 1. 메인 화면
await page.goto(base);
ok('home: 카드 표시', await page.getByTestId('tool-split').isVisible());
await page.getByTestId('search').fill('합치');
ok('home: 검색', (await page.getByTestId('tool-merge').isVisible()) && !(await page.getByTestId('tool-split').isVisible()));
await page.getByTestId('lang').click();
{ const h = await page.getByRole('heading', { level: 1 }).textContent(); ok('i18n: 영어 전환', h.startsWith('Free PDF tools'), h); }
await page.getByTestId('lang').click();
await page.getByTestId('theme').click();
ok('dark mode', await page.evaluate(() => document.documentElement.classList.contains('dark')));
await page.getByTestId('theme').click();

async function openSplit(file) {
  await page.goto(base + '#/');
  await page.goto(base + '#/split');
  await page.getByTestId('file-input').setInputFiles(path.join(dir, file));
}
async function waitResults(timeout = 300000) {
  await page.getByTestId('results').waitFor({ timeout });
  return page.locator('[data-testid=results] li').count();
}
async function zipAndCheck(expectFiles) {
  const dl = page.waitForEvent('download', { timeout: 300000 });
  await page.getByTestId('zip').click();
  const d = await dl;
  const p = await d.path();
  const list = execSync(`unzip -l "${p}" | tail -1`).toString().trim();
  const size = fs.statSync(p).size;
  return { ok: list.includes(`${expectFiles} files`), size, list };
}

// 2. 크기별 50페이지 분할 + ZIP
for (const f of fs.readdirSync(dir).filter((x) => /^scan_\d+MB/.test(x)).sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5)))) {
  peak = 0;
  const pages = Number(f.match(/_(\d+)p/)[1]);
  const t0 = Date.now();
  await openSplit(f);
  await page.getByTestId('file-meta').waitFor({ timeout: 120000 });
  const tOpen = Date.now() - t0;
  const meta = await page.getByTestId('file-meta').textContent();
  await page.getByTestId('mode-every').click();
  await page.getByTestId('every-input').fill('50');
  const t1 = Date.now();
  await page.getByTestId('run').click();
  const n = await waitResults();
  const tSplit = Date.now() - t1;
  const t2 = Date.now();
  const z = await zipAndCheck(Math.ceil(pages / 50));
  const tZip = Date.now() - t2;
  ok(`split ${f}: 50p마다`, n === Math.ceil(pages / 50) && meta.includes(String(pages)) && z.ok,
    `open=${tOpen}ms split=${tSplit}ms zip=${tZip}ms zipMB=${(z.size / 1048576).toFixed(0)} chromePeakMB=${peak.toFixed(0)}`);
}

// 3. 용량 기준 분할 (100MB 파일, 15MB 목표) – 모든 결과가 실제로 15MB 이하인지 확인
{
  await openSplit('scan_100MB_247p.pdf');
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('mode-size').click();
  await page.getByTestId('size-input').fill('15');
  const t = Date.now();
  await page.getByTestId('run').click();
  await waitResults();
  const dl = page.waitForEvent('download');
  await page.getByTestId('zip').click();
  const p = await (await dl).path();
  const out = execSync(`mkdir -p /tmp/sz && rm -f /tmp/sz/* && cd /tmp/sz && unzip -o -q "${p}" && ls -l | awk 'NR>1{print $5}'`).toString().trim().split('\n').map(Number);
  ok('size split: 실제 용량 ≤ 15MB', out.length > 1 && out.every((s) => s <= 15 * 1048576), `files=${out.length} max=${(Math.max(...out) / 1048576).toFixed(2)}MB ${Date.now() - t}ms`);
  const pagesTotal = execSync('cd /tmp/sz && for f in *.pdf; do qpdf --show-npages "$f"; done').toString().trim().split('\n').map(Number).reduce((a, b) => a + b, 0);
  ok('size split: 페이지 누락 없음', pagesTotal === 247, `pages=${pagesTotal}`);
}

// 4. 단일 페이지 > 목표 용량 경고
{
  await openSplit('scan_50MB_123p.pdf');
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('mode-size').click();
  await page.getByTestId('size-input').fill('0.2');
  await page.getByTestId('run').click();
  await waitResults();
  ok('size split: 단일 페이지 초과 안내', await page.getByText('한 페이지만으로도').isVisible());
}

// 5. 범위 지정 + 파일명 규칙 + 잘못된 범위 오류
{
  await openSplit('text_3000p.pdf');
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('ranges-input').fill('1-10, 3001');
  await page.getByTestId('run').click();
  ok('ranges: 잘못된 범위 안내', await page.getByRole('alert').filter({ hasText: '페이지 범위' }).isVisible());
  await page.getByTestId('ranges-input').fill('1-10, 20, 2990-');
  await page.getByTestId('tpl-input').fill('교재_{n}_{start}-{end}');
  await page.getByTestId('run').click();
  await waitResults();
  const names = await page.locator('[data-testid=results] li .font-medium').allTextContents();
  ok('ranges: 3개 파일 + 사용자 파일명', names.join('|') === '교재_1_1-10.pdf|교재_2_20-20.pdf|교재_3_2990-3000.pdf', names.join('|'));
  const dl = page.waitForEvent('download');
  await page.locator('[data-testid=results] li button').first().click();
  const p = await (await dl).path();
  ok('개별 다운로드: 10페이지 PDF', execSync(`qpdf --show-npages "${p}"`).toString().trim() === '10');
}

// 6. 페이지 추출: 썸네일 클릭 선택 → 하나의 PDF
{
  await page.goto(base + '#/');
  await page.goto(base + '#/extract');
  await page.getByTestId('file-input').setInputFiles(path.join(dir, 'text_3000p.pdf'));
  await page.getByTestId('page-grid').waitFor();
  await page.waitForTimeout(800);
  const canvases = await page.locator('[data-testid=page-grid] canvas').count();
  ok('미리보기: 3000페이지 중 일부만 DOM 생성(가상 스크롤)', canvases > 0 && canvases < 120, `canvas=${canvases}`);
  const drawn = await page.locator('[data-testid=page-grid] canvas').first().evaluate((c) => c.width > 0);
  ok('미리보기: 썸네일 렌더링', drawn);
  await page.locator('[data-testid=page-grid] button').nth(1).click();
  await page.locator('[data-testid=page-grid] button').nth(3).click();
  await page.getByTestId('extract-input').press('End');
  const v = await page.getByTestId('extract-input').inputValue();
  ok('추출: 클릭 선택 반영', v === '2,4', v);
  await page.getByTestId('run').click();
  await waitResults();
  const dl = page.waitForEvent('download');
  await page.getByTestId('download-single').click();
  const p = await (await dl).path();
  const txt = execSync(`python3 -c "import pypdf,sys;r=pypdf.PdfReader(sys.argv[1]);print(len(r.pages), r.pages[0].extract_text().split(chr(10))[0][:20], r.pages[1].extract_text().split(chr(10))[0][:20])" "${p}"`).toString().trim();
  ok('추출: 2·4페이지가 순서대로 들어감', txt.startsWith('2 Page 2 line 1') && txt.includes('Page 4 line 1'), txt);
}

// 7. 홀짝, 페이지별
{
  await openSplit('scan_50MB_123p.pdf');
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('mode-oddeven').click();
  await page.getByTestId('run').click();
  await waitResults();
  const d = await page.locator('[data-testid=results] li .text-xs').allTextContents();
  ok('홀짝 분할: 62/61페이지', d[0].includes('62') && d[1].includes('61'), d.join(' | '));
  await page.getByText('처음부터 다시').click();
  await page.getByTestId('file-input').setInputFiles(path.join(dir, 'scan_50MB_123p.pdf'));
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('mode-each').click();
  await page.getByTestId('run').click();
  ok('페이지별 분할: 123개', (await waitResults()) === 123);
}

// 8. 취소
{
  await openSplit('scan_400MB_988p.pdf');
  await page.getByTestId('file-meta').waitFor({ timeout: 120000 });
  await page.getByTestId('mode-size').click();
  await page.getByTestId('size-input').fill('5');
  await page.getByTestId('run').click();
  await page.getByTestId('progress').waitFor();
  await page.waitForTimeout(1500);
  await page.getByTestId('cancel').click();
  ok('작업 취소', await page.getByText('작업을 취소했습니다').isVisible({ timeout: 5000 }));
}

// 9. 오류 파일
for (const [f, text] of [['enc.pdf', '암호'], ['broken.pdf', '읽을 수 없습니다']]) {
  await openSplit(f);
  await page.getByRole('alert').waitFor({ timeout: 30000 });
  ok(`오류 안내: ${f}`, (await page.getByRole('alert').textContent()).includes(text));
}
{
  // 절반만 남은 손상 파일: 열리면 처리, 실패하면 안내 – 어느 쪽이든 멈추지 않아야 함
  await openSplit('truncated.pdf');
  const r = await Promise.race([
    page.getByRole('alert').waitFor({ timeout: 30000 }).then(() => 'alert'),
    page.getByTestId('file-meta').waitFor({ timeout: 30000 }).then(() => 'opened'),
  ]);
  ok('손상 파일: 멈추지 않고 결과/안내', !!r, r);
}

// 10. 합치기
{
  await page.goto(base + '#/');
  await page.goto(base + '#/merge');
  await page.getByTestId('file-input').setInputFiles([path.join(dir, 'text_3000p.pdf'), path.join(dir, 'scan_50MB_123p.pdf')]);
  await page.getByTestId('merge-list').waitFor();
  await page.getByRole('button', { name: '아래로' }).first().click();
  const first = await page.locator('[data-testid=merge-list] li .font-medium').first().textContent();
  ok('합치기: 순서 변경', first === 'scan_50MB_123p.pdf', first);
  await page.getByTestId('run').click();
  await waitResults();
  const dl = page.waitForEvent('download');
  await page.getByTestId('download-single').click();
  const p = await (await dl).path();
  const info = execSync(`python3 -c "import pypdf,sys;r=pypdf.PdfReader(sys.argv[1]);print(len(r.pages), r.pages[123].extract_text()[:6])" "${p}"`).toString().trim();
  ok('합치기: 3123페이지, 124번째가 텍스트 PDF 1페이지', info === '3123 Page 1', info);
}

// 11. 모바일 화면
{
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile' });
  const mp = await m.newPage();
  await mp.goto(base);
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  ok('모바일: 가로 넘침 없음', !overflow);
  await mp.screenshot({ path: '/tmp/mobile-home.png' });
  await mp.goto(base + '#/split');
  ok('모바일: 150MB 한도 안내 표시', await mp.getByText('파일당 최대 150MB').waitFor({ timeout: 10000 }).then(() => true, () => false));
  await mp.getByTestId('file-input').setInputFiles(path.join(dir, 'scan_200MB_494p.pdf'));
  ok('모바일: 200MB 파일 차단', (await mp.getByRole('alert').textContent({ timeout: 10000 })).includes('150MB 이하'));
  ok('모바일: 차단 시 파일 열지 않음', !(await mp.getByTestId('file-meta').isVisible()));
  await mp.getByTestId('file-input').setInputFiles(path.join(dir, 'scan_100MB_247p.pdf'));
  await mp.getByTestId('file-meta').waitFor({ timeout: 60000 });
  await mp.getByTestId('mode-every').click();
  await mp.getByTestId('every-input').fill('50');
  await mp.getByTestId('run').click();
  await mp.getByTestId('results').waitFor({ timeout: 120000 });
  ok('모바일: 100MB 파일은 정상 분할', (await mp.locator('[data-testid=results] li').count()) === 5);
  await mp.goto(base + '#/');
  await mp.goto(base + '#/merge');
  await mp.getByTestId('file-input').setInputFiles([path.join(dir, 'scan_100MB_247p.pdf'), path.join(dir, 'scan_50MB_123p.pdf')]);
  await mp.getByTestId('merge-list').waitFor();
  const n = await mp.locator('[data-testid=merge-list] li').count();
  ok('모바일 합치기: 합계 150MB 초과 파일은 추가 안 됨', n === 1 && (await mp.getByRole('alert').first().textContent()).includes('합계 150MB'), `items=${n}`);
  await mp.goto(base + '#/');
  await mp.goto(base + '#/split');
  await mp.screenshot({ path: '/tmp/mobile-split.png', fullPage: false });
  await m.close();
}

await page.goto(base);
await page.screenshot({ path: '/tmp/desktop-home.png', fullPage: true });
ok('외부 서버 요청 없음', external.length === 0, external.slice(0, 3).join(' '));
ok('콘솔/페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));

clearInterval(sampler);
await browser.close();
fs.writeFileSync('/tmp/e2e-results.json', JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
