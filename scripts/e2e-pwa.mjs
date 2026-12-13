// 설치형 앱(PWA) 테스트: 설치 가능 조건, 오프라인 실행, 새 버전 알림, 설치 안내
// 사용법: npm run build 후  node scripts/e2e-pwa.mjs <테스트PDF폴더>
// dist 를 /tmp/pwa-site/pdfmate/ 로 복사해 GitHub Pages 와 같은 하위 경로에서 띄운다.
import { chromium } from 'playwright';
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const root = '/tmp/pwa-site';
execSync(`rm -rf ${root} && mkdir -p ${root} && cp -r dist ${root}/pdfmate`);
const server = spawn('python3', ['-m', 'http.server', '8188', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8188/pdfmate/';
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => { delete window.showSaveFilePicker; });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const text30 = path.join(dir, 'text_30p.pdf');

try {
  // 1. 설치 가능 조건 (크롬이 직접 판정)
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await ctx.newCDPSession(page);
  const inst = await cdp.send('Page.getInstallabilityErrors');
  ok('크롬 설치 가능 판정 (오류 없음)', inst.installabilityErrors.length === 0, JSON.stringify(inst.installabilityErrors));
  const man = await cdp.send('Page.getAppManifest');
  ok('매니페스트 오류 없음', man.errors.length === 0 && man.url.endsWith('manifest.webmanifest'), JSON.stringify(man.errors));
  for (const icon of ['icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png']) {
    const r = await page.request.get(base + icon);
    ok(`아이콘 ${icon}`, r.ok() && r.headers()['content-type'].includes('png'));
  }
  await page.reload();
  ok('서비스 워커가 페이지를 관리', await page.evaluate(() => !!navigator.serviceWorker.controller));

  // 2. 설치 안내 창
  await page.getByTestId('install').click();
  ok('설치 버튼 → 안내 창', await page.getByTestId('install-help').isVisible());
  await page.keyboard.press('Escape');
  await page.getByTestId('install-help').click({ position: { x: 5, y: 5 } });

  // 3. 온라인에서 한글 워터마크 한 번 (글꼴 저장)
  await page.goto(base + '#/watermark');
  await page.getByTestId('file-input').setInputFiles(text30);
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('run').click();
  await page.getByTestId('results').waitFor({ timeout: 60000 });

  // 4. 오프라인
  await ctx.setOffline(true);
  await page.goto(base);
  ok('오프라인: 첫 화면 열림', await page.getByTestId('tool-split').isVisible({ timeout: 10000 }));
  await page.goto(base + '#/split');
  await page.getByTestId('file-input').setInputFiles(text30);
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('mode-every').click();
  await page.getByTestId('every-input').fill('10');
  await page.getByTestId('run').click();
  await page.getByTestId('results').waitFor({ timeout: 60000 });
  ok('오프라인: PDF 분할 동작', (await page.locator('[data-testid=results] li').count()) === 3);
  await page.goto(base + '#/');
  await page.goto(base + '#/watermark');
  await page.getByTestId('file-input').setInputFiles(text30);
  await page.getByTestId('file-meta').waitFor();
  await page.getByTestId('run').click();
  await page.getByTestId('results').waitFor({ timeout: 60000 });
  ok('오프라인: 한글 워터마크 (저장된 글꼴 사용)', true);
  await page.goto(base + '#/');
  await page.goto(base + '#/jpg2pdf');
  ok('오프라인: 다른 기능 화면도 열림', await page.getByRole('heading', { name: /JPG/ }).waitFor({ timeout: 10000 }).then(() => true, () => false));
  await ctx.setOffline(false);

  // 5. 새 버전 알림 → 새로고침
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const swFile = `${root}/pdfmate/sw.js`;
  fs.writeFileSync(swFile, fs.readFileSync(swFile, 'utf8').replace(/const VERSION = "[^"]+"/, 'const VERSION = "test-new"'));
  await page.reload();
  await page.getByTestId('update-banner').waitFor({ timeout: 20000 });
  ok('새 버전 알림 표시', true);
  await Promise.all([page.waitForEvent('load', { timeout: 20000 }), page.getByRole('button', { name: '새로고침' }).click()]);
  await page.waitForTimeout(500);
  const keys = await page.evaluate(() => caches.keys());
  ok('새로고침 후 새 버전 적용, 이전 저장본 삭제', keys.includes('pdfmate-test-new') && keys.filter((k) => k.startsWith('pdfmate-') && k !== 'pdfmate-runtime').length === 1, keys.join(','));
  ok('업데이트 후 알림 사라짐', !(await page.getByTestId('update-banner').isVisible()));

  // 6. 아이폰: Safari 안내
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  const mp = await m.newPage();
  await mp.goto(base);
  await mp.getByTestId('install-big').click();
  ok('아이폰: "홈 화면에 추가" 안내', (await mp.getByTestId('install-help').textContent()).includes('홈 화면에 추가'));
  ok('모바일: 가로 넘침 없음', !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)));
  await mp.screenshot({ path: '/tmp/m-install.png' });
  await m.close();

  ok('페이지 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
} catch (e) {
  ok('예외 없이 완료', false, String(e).slice(0, 300));
} finally {
  await browser.close();
  server.kill();
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
