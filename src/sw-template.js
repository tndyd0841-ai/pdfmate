/* PDFmate 서비스 워커 (빌드 때 vite.config.ts 가 버전과 파일 목록을 채워 dist/sw.js 로 만든다)
 * - 앱 화면과 기능 코드를 기기에 저장해 인터넷이 끊겨도 실행되게 한다.
 * - 사용자 PDF 파일은 절대 저장하거나 전송하지 않는다 (파일은 fetch 를 거치지 않음).
 * - 새 버전은 바로 바꾸지 않고, 화면에서 "새로고침"을 눌렀을 때 적용한다 (작업 중 끊김 방지).
 */
const VERSION = '__VERSION__';
const CACHE = `pdfmate-${VERSION}`;
const RUNTIME = 'pdfmate-runtime'; // 한글 글꼴처럼 필요할 때만 받는 파일
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((p) => new Request(p, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('pdfmate-') && k !== CACHE && k !== RUNTIME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 다른 사이트 요청은 건드리지 않음

  // 페이지 열기: 인터넷이 되면 최신 화면, 안 되면 저장된 화면
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () => (await caches.match('./index.html', { ignoreSearch: true })) || Response.error()));
    return;
  }
  // 글꼴: 처음 쓸 때 내려받아 저장, 이후엔 저장본 사용
  if (url.pathname.includes('/fonts/')) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(RUNTIME)).put(req, res.clone());
      return res;
    })());
    return;
  }
  // 그 외 앱 파일: 저장본 우선, 없으면 네트워크
  event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
