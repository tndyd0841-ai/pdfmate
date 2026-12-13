// 6단계 브라우저 테스트: 페이지 번호 · 워터마크 · 암호 설정/해제 · 정보/메타데이터
// 사용법: node scripts/e2e-stage6.mjs <테스트PDF폴더> [baseURL]
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const base = process.argv[3] ?? 'http://localhost:4173/';
const fixtures = path.resolve('src/core/fixtures');
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); };
const sh = (c) => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(); } catch (e) { return 'ERR ' + (e.stderr?.toString() ?? '').trim(); } };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => { delete window.showSaveFilePicker; });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const external = [];
const fontRequests = [];
page.on('request', (r) => {
  const u = r.url();
  if (u.includes('NotoSansKR')) fontRequests.push(u);
  if (!u.startsWith(base) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u);
});

async function open(route, files) {
  await page.goto(base + '#/');
  await page.goto(base + '#/' + route);
  await page.getByTestId('file-input').setInputFiles(files);
}
async function result() {
  await page.getByTestId('results').waitFor({ timeout: 300000 });
  const dl = page.waitForEvent('download');
  await page.getByTestId('download-single').click();
  return (await dl).path();
}
const alertText = async () => (await page.getByRole('alert').first().textContent({ timeout: 30000 })) ?? '';
const text30 = path.join(dir, 'text_30p.pdf');

// 1. 페이지 번호
{
  await open('pagenum', text30);
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('pos-br').click();
  await page.getByTestId('num-format').selectOption('n/total');
  await page.getByTestId('scope-skipfirst').check();
  await page.getByTestId('run').click();
  const p = await result();
  const p1 = sh(`pdftotext -f 1 -l 1 "${p}" - | tr -d ' \\n'`);
  const p2 = sh(`pdftotext -f 2 -l 2 "${p}" - | tr -d ' \\n'`);
  const p30 = sh(`pdftotext -f 30 -l 30 "${p}" - | tr -d ' \\n'`);
  ok('페이지 번호: 표지 제외, 2쪽=1/29, 30쪽=29/29', !p1.includes('/29') && p2.endsWith('1/29') && p30.endsWith('29/29'), `${p2.slice(-6)} ${p30.slice(-6)}`);
}

// 2. 워터마크 (한글, 바둑판)
{
  await open('watermark', text30);
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('wm-text').fill('대외비 자료');
  await page.getByTestId('wm-tile').check();
  await page.getByTestId('run').click();
  const p = await result();
  const txt = sh(`pdftotext -f 1 -l 1 "${p}" - | tr -d ' \\n'`);
  const size = fs.statSync(p).size;
  ok('워터마크: 한글 글자 포함, 글꼴은 사용 글자만 (결과 < 300KB)', txt.includes('대외비') && size < 300_000, `size=${(size / 1024).toFixed(0)}KB`);
  ok('워터마크: 한글 글꼴을 같은 사이트에서만 불러옴', fontRequests.length > 0 && fontRequests.every((u) => u.startsWith(base)), fontRequests[0] ?? 'none');
  await page.getByText('처음부터 다시').click();
  await page.getByTestId('file-input').setInputFiles(text30);
  await page.getByTestId('wm-text').fill('   ');
  await page.getByTestId('run').click();
  ok('워터마크: 빈 문구 안내', (await alertText()).includes('문구'));
}

// 3. 대용량 워터마크
{
  const big = path.join(dir, 'scan_400MB_988p.pdf');
  if (fs.existsSync(big)) {
    await open('watermark', big);
    await page.getByTestId('file-meta').waitFor({ timeout: 120000 });
    await page.getByTestId('wm-text').fill('SAMPLE');
    const t = Date.now();
    await page.getByTestId('run').click();
    const p = await result();
    ok('400MB 워터마크 (988쪽)', sh(`qpdf --show-npages "${p}"`) === '988', `${Date.now() - t}ms`);
  }
}

// 4. 암호 설정
let protectedPath = '';
{
  await open('protect', text30);
  await page.getByTestId('pw1').fill('test1234');
  await page.getByTestId('pw2').fill('test9999');
  await page.getByTestId('run').click();
  ok('암호 설정: 확인 불일치 안내', (await alertText()).includes('다릅니다'));
  await page.getByTestId('pw2').fill('test1234');
  await page.getByTestId('run').click();
  protectedPath = await result();
  ok('암호 설정: AES-256(R6), 암호 없이는 못 엶', sh(`qpdf --password=test1234 --show-encryption "${protectedPath}"`).includes('R = 6') && sh(`qpdf --check "${protectedPath}"`).includes('ERR'));
  ok('암호 설정: 암호로 열면 30쪽', sh(`qpdf --password=test1234 --show-npages "${protectedPath}"`) === '30');
  fs.copyFileSync(protectedPath, '/tmp/protected.pdf');
}

// 5. 잠금 해제
{
  await open('unlock', '/tmp/protected.pdf');
  await page.getByTestId('pw1').fill('wrong');
  await page.getByTestId('run').click();
  ok('잠금 해제: 틀린 암호 안내', (await alertText()).includes('암호가 맞지'));
  await page.getByTestId('pw1').fill('test1234');
  await page.getByTestId('run').click();
  const p = await result();
  ok('잠금 해제: 우리 사이트에서 건 암호 해제', sh(`qpdf --show-encryption "${p}"`).includes('not encrypted') && sh(`qpdf --show-npages "${p}"`) === '30');
  await open('unlock', path.join(dir, 'enc.pdf'));
  await page.getByTestId('pw1').fill('user1');
  await page.getByTestId('run').click();
  const q = await result();
  ok('잠금 해제: 다른 프로그램(qpdf)으로 암호화한 50MB 파일', sh(`qpdf --show-encryption "${q}"`).includes('not encrypted') && sh(`qpdf --show-npages "${q}"`) === '123');
  await open('unlock', path.join(fixtures, 'ownerOnly.pdf'));
  await page.getByTestId('run').click();
  const r = await result();
  ok('잠금 해제: 인쇄·편집만 막힌 파일 (암호 입력 없이)', sh(`qpdf --show-encryption "${r}"`).includes('not encrypted'));
  await open('unlock', text30);
  await page.getByTestId('run').click();
  ok('잠금 해제: 암호 없는 파일 안내', (await alertText()).includes('걸려 있지 않습니다'));
}

// 6. 정보 / 메타데이터 제거
{
  await open('info', text30);
  await page.getByTestId('info-table').waitFor();
  await page.waitForTimeout(800);
  const t = await page.getByTestId('info-table').textContent();
  ok('정보: 30쪽, A4 (세로), 글자 포함', t.includes('30') && t.includes('A4 (세로)') && t.includes('글자 선택'), t.slice(0, 120));
  const meta = await page.getByTestId('meta-table').textContent();
  ok('정보: 메타데이터 표시 (pdf-lib)', meta.includes('pdf-lib'), meta.slice(0, 80));
  await page.getByTestId('strip').click();
  const p = await result();
  const m = sh(`python3 -c "import pypdf,sys;r=pypdf.PdfReader(sys.argv[1]);print(r.metadata, r.xmp_metadata, len(r.pages))" "${p}"`);
  ok('메타데이터 제거: 정보·XMP 없음, 30쪽 유지', m === 'None None 30', m);
  fs.copyFileSync(p, '/tmp/clean.pdf');
  await open('metadata', '/tmp/clean.pdf');
  await page.getByTestId('no-meta').waitFor({ timeout: 10000 });
  ok('메타데이터 제거 결과를 다시 열면 "없음"', true);
  await open('info', path.join(dir, 'enc.pdf'));
  ok('정보: 암호 걸린 파일 안내', (await alertText()).includes('암호'));
}

// 7. 영어 화면
{
  await page.goto(base + '#/');
  await page.getByTestId('lang').click();
  await page.goto(base + '#/protect');
  ok('영어: 암호 화면', (await page.getByRole('heading', { level: 1 }).textContent()) === 'Protect PDF');
  await page.getByTestId('lang').click();
}

await page.goto(base + '#/');
ok('외부 서버 요청 없음', external.length === 0, external.slice(0, 3).join(' '));
ok('콘솔/페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
