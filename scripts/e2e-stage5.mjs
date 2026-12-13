// 5단계 기능 브라우저 테스트: 페이지 정리·자르기·이미지↔PDF
// 사용법: node scripts/e2e-stage5.mjs <테스트PDF폴더> [baseURL]
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const base = process.argv[3] ?? 'http://localhost:4173/';
const fixtures = path.resolve('src/core/fixtures');
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); };
const py = (code, file) => execSync(`python3 -c "${code.replace(/"/g, '\\"')}" "${file}"`).toString().trim();

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => { delete window.showSaveFilePicker; });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const external = [];
page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u); });

async function open(route, files) {
  await page.goto(base + '#/');
  await page.goto(base + '#/' + route);
  await page.getByTestId('file-input').setInputFiles(files);
}
async function downloadSingle() {
  await page.getByTestId('results').waitFor({ timeout: 300000 });
  const dl = page.waitForEvent('download');
  await page.getByTestId('download-single').click();
  return (await dl).path();
}
const text30 = path.join(dir, 'text_30p.pdf');

// 1. 페이지 정리
{
  await open('delete', text30);
  await page.getByTestId('result-count').waitFor();
  await page.getByTestId('delete-input').fill('2,5-7');
  await page.getByTestId('delete-apply').click();
  ok('정리: 범위 삭제 → 26쪽', (await page.getByTestId('result-count').textContent()) === '26');
  await page.getByTestId('rotate-all-right').click();
  await page.getByTestId('move-right').first().click(); // 1쪽과 3쪽 자리 바꿈
  await page.getByTestId('blank-end').click();
  await page.locator('[data-testid=org-item]').nth(2).getByTestId('del').click(); // 세 번째(원본 4쪽) 삭제
  ok('정리: 개별 삭제·빈 페이지 반영 → 26쪽', (await page.getByTestId('result-count').textContent()) === '26');
  const labels = await page.getByTestId('org-label').allTextContents();
  ok('정리: 순서 표시', labels[0].includes('p.3') && labels[1].includes('p.1') && labels[2].includes('p.8'), labels.slice(0, 3).join(' | '));
  await page.getByTestId('run').click();
  const p = await downloadSingle();
  const info = py("import pypdf,sys;r=pypdf.PdfReader(sys.argv[1]);t=lambda i:(r.pages[i].extract_text() or '').split(chr(10))[0][:7].strip();print(len(r.pages),r.pages[0].rotation,t(0),t(1),t(2),repr(t(len(r.pages)-1)))", p);
  ok('정리: 결과 PDF 검증 (26쪽, 90°, 3→1→8 순서, 마지막 빈 페이지)', info === "26 90 Page 3 Page 1 Page 8 ''", info);
}

// 2. 자르기
{
  await open('crop', text30);
  await page.getByTestId('crop-overlay').waitFor();
  for (const [k, v] of [['top', '20'], ['right', '0'], ['bottom', '0'], ['left', '0']]) await page.getByTestId(`crop-${k}`).fill(v);
  await page.getByTestId('scope-range').check();
  await page.getByTestId('crop-range').fill('1-2');
  await page.getByTestId('run').click();
  const p = await downloadSingle();
  const info = py("import pypdf,sys;r=pypdf.PdfReader(sys.argv[1]);print(round(float(r.pages[0].cropbox.height)),round(float(r.pages[2].cropbox.height)),len(r.pages))", p);
  ok('자르기: 1-2쪽만 위 20mm 잘림', info === '785 842 30', info);
  await page.getByText('처음부터 다시').click();
  await page.getByTestId('file-input').setInputFiles(text30);
  await page.getByTestId('crop-top').fill('200');
  await page.getByTestId('crop-bottom').fill('200');
  await page.getByTestId('run').click();
  ok('자르기: 여백이 너무 크면 안내', (await page.getByRole('alert').textContent({ timeout: 10000 })).includes('여백이 페이지보다'));
}

// 3. 이미지 → PDF
{
  const bad = '/tmp/fake.jpg';
  fs.writeFileSync(bad, 'not an image');
  await open('jpg2pdf', [path.join(fixtures, 'exif6.jpg'), path.join(fixtures, 'exif1.jpg')]);
  await page.getByTestId('image-list').waitFor();
  await page.getByTestId('run').click();
  const p = await downloadSingle();
  const info = py("import pypdf,sys;r=pypdf.PdfReader(sys.argv[1]);print(len(r.pages),[ (round(float(x.mediabox.width)),round(float(x.mediabox.height))) for x in r.pages])", p);
  ok('JPG→PDF: 파일명 순 2쪽, 가로 사진은 가로 A4, EXIF 사진은 세로 A4', info === '2 [(842, 595), (595, 842)]', info);
  // 렌더링해서 EXIF 사진이 똑바로 섰는지 확인 (빨간 영역이 오른쪽 위)
  execSync(`pdftoppm -r 20 -f 2 -l 2 -png "${p}" /tmp/e5`);
  const px = execSync(`python3 -c "from PIL import Image;im=Image.open('/tmp/e5-2.png').convert('RGB');w,h=im.size;print(im.getpixel((int(w*.75),int(h*.4))),im.getpixel((int(w*.25),int(h*.4))))"`).toString().trim();
  ok('JPG→PDF: 휴대폰 사진 방향 보정', px.startsWith('(25') && px.includes('(255, 255, 255)'), px);
  await open('png2pdf', [path.join(fixtures, 'plain.png'), bad]);
  ok('PNG→PDF: 이미지가 아닌 파일 안내', (await page.getByRole('alert').textContent({ timeout: 10000 })).includes('fake.jpg'));
  ok('PNG→PDF: 정상 파일은 목록에 남음', (await page.locator('[data-testid=image-list] li').count()) === 1);
}

// 4. PDF → 이미지
{
  await open('pdf2jpg', text30);
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('dpi').selectOption('72');
  await page.getByTestId('scope-range').check();
  await page.getByTestId('img-range').fill('1-3');
  await page.getByTestId('run').click();
  await page.getByTestId('results').waitFor();
  const dl = page.waitForEvent('download');
  await page.getByTestId('zip').click();
  const z = await (await dl).path();
  const info = execSync(`rm -rf /tmp/z5 && mkdir /tmp/z5 && cd /tmp/z5 && unzip -q "${z}" && python3 -c "from PIL import Image;import glob;print(sorted((f,Image.open(f).size,Image.open(f).format) for f in glob.glob('*')))"`).toString().trim();
  ok('PDF→JPG: 3장, 72DPI 595×842', info.includes("text_30p_p01.jpg', (595, 842), 'JPEG'") && info.includes('p03.jpg'), info.slice(0, 160));
}

// 5. 대용량: 400MB 회전 저장, PNG 300DPI 변환
{
  const big = path.join(dir, 'scan_400MB_988p.pdf');
  if (fs.existsSync(big)) {
    await open('rotate', big);
    await page.getByTestId('result-count').waitFor({ timeout: 120000 });
    await page.getByTestId('rotate-all-right').click();
    const t = Date.now();
    await page.getByTestId('run').click();
    const p = await downloadSingle();
    const info = execSync(`qpdf --show-npages "${p}"`).toString().trim();
    ok('400MB 전체 회전 저장', info === '988', `${Date.now() - t}ms size=${(fs.statSync(p).size / 1048576).toFixed(0)}MB`);
    await open('pdf2png', big);
    await page.getByTestId('file-meta').waitFor({ timeout: 120000 });
    await page.getByTestId('dpi').selectOption('300');
    await page.getByTestId('scope-range').check();
    await page.getByTestId('img-range').fill('1-5');
    const t2 = Date.now();
    await page.getByTestId('run').click();
    await page.getByTestId('results').waitFor({ timeout: 300000 });
    ok('400MB PDF→PNG 300DPI 5쪽', (await page.locator('[data-testid=results] li').count()) === 5, `${Date.now() - t2}ms`);
  }
}

// 6. 모바일 화면
{
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile' });
  const mp = await m.newPage();
  await mp.goto(base + '#/rotate');
  await mp.getByTestId('file-input').setInputFiles(text30);
  await mp.getByTestId('result-count').waitFor();
  ok('모바일 정리 화면: 가로 넘침 없음', !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)));
  await mp.screenshot({ path: '/tmp/m-organize.png' });
  await m.close();
}

await page.goto(base + '#/');
ok('외부 서버 요청 없음', external.length === 0, external.slice(0, 3).join(' '));
ok('콘솔/페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
