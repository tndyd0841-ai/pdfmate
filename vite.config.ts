import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

/** 빌드 결과 파일 목록으로 서비스 워커(dist/sw.js)를 만든다. 파일 이름에 해시가 있어 내용이 바뀌면 버전도 바뀐다 */
function serviceWorker(): Plugin {
  const publicFiles = ['./', './index.html', './manifest.webmanifest', './favicon.svg', './theme.js', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'];
  return {
    name: 'pdfmate-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const assets = Object.keys(bundle).filter((f) => f.startsWith('assets/')).map((f) => `./${f}`).sort();
      const precache = [...publicFiles, ...assets];
      const version = createHash('sha1').update(precache.join('\n')).update(fs.readFileSync('index.html')).digest('hex').slice(0, 10);
      const code = fs.readFileSync('src/sw-template.js', 'utf8').replace("'__VERSION__'", JSON.stringify(version)).replace('= __PRECACHE__;', `= ${JSON.stringify(precache, null, 1)};`);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: code });
    },
  };
}

export default defineConfig({
  // 상대 경로: GitHub Pages(/pdfmate/)와 Cloudflare Pages(/) 어디에 올려도 동작
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
  test: { include: ['src/**/*.test.ts'] },
} as never);
