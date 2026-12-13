import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // 상대 경로: GitHub Pages(/pdfmate/)와 Cloudflare Pages(/) 어디에 올려도 동작
  base: './',
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
  test: { include: ['src/**/*.test.ts'] },
} as never);
