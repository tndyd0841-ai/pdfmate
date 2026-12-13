// 설치형 앱(PWA): 서비스 워커 등록, 설치 버튼, 새 버전 알림
import { useEffect, useState } from 'react';

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferred: BeforeInstallPromptEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as BeforeInstallPromptEvent; notify(); });
  window.addEventListener('appinstalled', () => { deferred = null; notify(); });
  // 개발 서버(localhost:5173)에서는 등록하지 않음 → 코드 수정이 바로 보이게
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      const track = (w: ServiceWorker | null) => {
        if (!w) return;
        w.addEventListener('statechange', () => {
          // 이미 이전 버전이 동작 중일 때만 "새 버전" 안내 (첫 설치 때는 안내 없음)
          if (w.state === 'installed' && navigator.serviceWorker.controller) { waitingWorker = w; notify(); }
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) { waitingWorker = reg.waiting; notify(); }
      reg.addEventListener('updatefound', () => track(reg.installing));
      // 오래 켜 둔 앱도 새 버전을 알 수 있도록 1시간마다 확인
      setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    } catch { /* 지원하지 않는 환경: 일반 웹사이트로 동작 */ }
  });
  let reloading = false;
  navigator.serviceWorker?.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
}

export function usePwa() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  return {
    canPrompt: !!deferred,
    installed: isStandalone(),
    updateReady: !!waitingWorker,
    async install() {
      if (!deferred) return false;
      await deferred.prompt();
      const r = await deferred.userChoice;
      deferred = null;
      notify();
      return r.outcome === 'accepted';
    },
    applyUpdate() { waitingWorker?.postMessage('SKIP_WAITING'); },
  };
}
