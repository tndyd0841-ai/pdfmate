// "앱 설치" 버튼 + 기기별 설치 안내 + 새 버전 알림
import { useState } from 'react';
import { Download, X, Share, SquarePlus, MoreVertical, RefreshCw, Check } from 'lucide-react';
import { useL } from '../i18n';
import { usePwa, isIOS } from '../lib/pwa';

export function InstallButton({ big = false }: { big?: boolean }) {
  const L = useL();
  const pwa = usePwa();
  const [help, setHelp] = useState(false);
  if (pwa.installed) return big ? <p className="inline-flex items-center gap-2 text-sm text-green-700 dark:text-green-400"><Check className="size-4" />{L('앱으로 실행 중입니다', 'Running as an app')}</p> : null;
  const onClick = async () => {
    if (pwa.canPrompt) { await pwa.install(); return; }
    setHelp(true); // iOS·삼성 인터넷 등 자동 설치 창이 없는 브라우저
  };
  return (
    <>
      <button onClick={onClick} data-testid={big ? 'install-big' : 'install'}
        className={big ? 'btn-primary px-6' : 'flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-slate-800'}>
        <Download className="size-4" /> {L('앱 설치', 'Install app')}
      </button>
      {help && <InstallHelp onClose={() => setHelp(false)} />}
    </>
  );
}

function InstallHelp({ onClose }: { onClose: () => void }) {
  const L = useL();
  const ios = isIOS();
  const Step = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <li className="flex items-start gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{n}</span><span className="pt-0.5">{children}</span></li>
  );
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center" onClick={onClose} role="dialog" aria-modal="true" data-testid="install-help">
      <div className="card w-full max-w-md space-y-4 p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{L('앱으로 설치하기', 'Install as an app')}</h2>
          <button onClick={onClose} aria-label="close"><X className="size-5" /></button>
        </div>
        {ios ? (
          <ol className="space-y-3 text-sm">
            <Step n={1}>{L('Safari에서 이 사이트를 엽니다.', 'Open this site in Safari.')}</Step>
            <Step n={2}>{L('아래쪽(또는 위쪽)의 공유 버튼', 'Tap the Share button')} <Share className="inline size-4" /> {L('을 누릅니다.', '.')}</Step>
            <Step n={3}><b>{L('"홈 화면에 추가"', '"Add to Home Screen"')}</b> <SquarePlus className="inline size-4" /> {L('를 누릅니다.', '.')}</Step>
          </ol>
        ) : (
          <ol className="space-y-3 text-sm">
            <Step n={1}>{L('브라우저 메뉴', 'Open the browser menu')} <MoreVertical className="inline size-4" /> {L('를 엽니다.', '.')}</Step>
            <Step n={2}><b>{L('"앱 설치" 또는 "홈 화면에 추가"', '"Install app" or "Add to Home screen"')}</b>{L('를 누릅니다.', '.')}</Step>
            <Step n={3}>{L('PC 크롬·엣지는 주소창 오른쪽의 설치 아이콘을 눌러도 됩니다.', 'On desktop Chrome/Edge you can also click the install icon in the address bar.')}</Step>
          </ol>
        )}
        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {L('설치해도 무료이고 계정이 필요 없습니다. 설치 후에는 인터넷이 끊겨도 실행되며, 파일은 여전히 기기 안에서만 처리됩니다. 삭제는 일반 앱처럼 하면 됩니다.', 'Free, no account. Works offline after installing; files still never leave your device. Uninstall like any app.')}
        </p>
        <button className="btn-ghost w-full" onClick={onClose}>{L('닫기', 'Close')}</button>
      </div>
    </div>
  );
}

export function UpdateBanner() {
  const L = useL();
  const pwa = usePwa();
  if (!pwa.updateReady) return null;
  return (
    <div className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-[min(92vw,28rem)] items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg" role="status" data-testid="update-banner">
      <RefreshCw className="size-4 shrink-0" />
      <span className="flex-1">{L('새 버전이 준비되었습니다. 진행 중인 작업을 마친 뒤 새로고침하세요.', 'A new version is ready. Refresh when your current task is done.')}</span>
      <button className="rounded-lg bg-blue-600 px-3 py-1.5 font-medium hover:bg-blue-500" onClick={pwa.applyUpdate}>{L('새로고침', 'Refresh')}</button>
    </div>
  );
}
