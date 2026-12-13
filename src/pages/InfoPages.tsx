import { useI18n } from '../i18n';

const LIBS = [
  { name: 'React', license: 'MIT', url: 'https://github.com/facebook/react' },
  { name: '@cantoo/pdf-lib (pdf-lib fork)', license: 'MIT', url: 'https://github.com/cantoo-scribe/pdf-lib' },
  { name: 'PDF.js (pdfjs-dist)', license: 'Apache-2.0', url: 'https://github.com/mozilla/pdf.js' },
  { name: 'client-zip', license: 'MIT', url: 'https://github.com/Touffy/client-zip' },
  { name: '@cantoo/fontkit', license: 'MIT', url: 'https://github.com/cantoo-scribe/fontkit' },
  { name: 'Noto Sans KR (글꼴 / font)', license: 'SIL OFL 1.1', url: 'https://github.com/notofonts/noto-cjk' },
  { name: 'Lucide Icons (lucide-react)', license: 'ISC', url: 'https://github.com/lucide-icons/lucide' },
  { name: 'TanStack Virtual', license: 'MIT', url: 'https://github.com/TanStack/virtual' },
  { name: 'Tailwind CSS', license: 'MIT', url: 'https://github.com/tailwindlabs/tailwindcss' },
  { name: 'Vite', license: 'MIT', url: 'https://github.com/vitejs/vite' },
];

export default function InfoPages({ page }: { page: 'privacy' | 'licenses' }) {
  const { lang } = useI18n();
  const ko = lang === 'ko';
  if (page === 'licenses') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-2xl font-bold">{ko ? '오픈소스 라이선스' : 'Open-source licenses'}</h1>
        <p className="mt-3 text-slate-500">{ko ? 'PDFmate는 아래 오픈소스 소프트웨어를 사용합니다. 각 라이선스 전문은 해당 프로젝트 저장소에서 확인할 수 있으며, 배포 파일의 licenses.txt 에도 포함되어 있습니다.' : 'PDFmate uses the open-source software below. Full license texts are in each repository and in licenses.txt.'}</p>
        <ul className="card mt-6 divide-y divide-slate-100 dark:divide-slate-800">
          {LIBS.map((l) => (
            <li key={l.name} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="font-medium">{l.name}</span>
              <span className="text-sm text-slate-500">{l.license} · <span className="font-mono text-xs">{l.url.replace('https://', '')}</span></span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-10 leading-relaxed">
      <h1 className="text-2xl font-bold">{ko ? '개인정보처리방침' : 'Privacy policy'}</h1>
      {ko ? (
        <>
          <p>PDFmate(이하 "서비스")는 이용자의 개인정보와 파일을 수집하지 않도록 설계되었습니다.</p>
          <h2 className="pt-2 text-lg font-semibold">1. 파일 처리 방식</h2>
          <p>이용자가 선택한 PDF와 이미지 파일은 이용자 기기의 웹 브라우저 안에서만 처리됩니다. 파일, 파일 내용, 파일명은 서비스 운영자의 서버나 제3자에게 전송·저장되지 않습니다. 사이트에는 외부로 데이터를 보내는 연결을 브라우저가 차단하도록 하는 보안 정책(Content-Security-Policy)이 적용되어 있습니다.</p>
          <h2 className="pt-2 text-lg font-semibold">2. 수집하는 정보</h2>
          <p>서비스는 회원가입·로그인 기능이 없으며, 이름·이메일 등 개인정보를 수집하지 않습니다. 광고나 방문자 분석 도구도 사용하지 않습니다.</p>
          <h2 className="pt-2 text-lg font-semibold">3. 기기에 저장되는 정보</h2>
          <p>화면 테마(라이트/다크)와 언어 설정만 이용자 브라우저의 로컬 저장소에 저장됩니다. 처리 결과 파일은 브라우저 메모리에 임시로 존재하며, 페이지를 닫거나 "처음부터 다시"를 누르면 삭제됩니다.</p>
          <p>인터넷 없이도 쓸 수 있도록(앱 설치·오프라인 사용) 사이트 자체의 프로그램 파일과 한글 글꼴을 브라우저 저장소에 보관합니다. 여기에 이용자의 PDF나 이미지 파일은 저장되지 않습니다. 브라우저의 사이트 데이터 삭제 또는 앱 삭제로 지울 수 있습니다.</p>
          <h2 className="pt-2 text-lg font-semibold">4. 호스팅 사업자의 접속 기록</h2>
          <p>사이트는 Cloudflare Pages에서 제공됩니다. 웹사이트를 불러올 때 Cloudflare가 보안과 서비스 운영을 위해 IP 주소 등 일반적인 접속 기록을 처리할 수 있으며, 이는 Cloudflare의 개인정보처리방침을 따릅니다. 이 기록에 이용자의 파일은 포함되지 않습니다.</p>
          <h2 className="pt-2 text-lg font-semibold">5. 문의</h2>
          <p>개인정보 관련 문의는 사이트의 GitHub 저장소 이슈를 통해 접수할 수 있습니다.</p>
          <p className="text-sm text-slate-500">시행일: 2026년 12월 13일 (오프라인 저장 안내 추가)</p>
        </>
      ) : (
        <>
          <p>PDFmate is designed not to collect your personal data or files.</p>
          <p><b>File processing.</b> Files you select are processed only inside your browser. Files, their contents and names are never sent to or stored on our servers or third parties. A Content-Security-Policy blocks outbound data connections.</p>
          <p><b>Data collected.</b> No accounts, no personal data, no ads or analytics.</p>
          <p><b>Stored on your device.</b> Only theme and language preferences (localStorage). Results live temporarily in browser memory and are discarded when you leave or start over.</p>
          <p><b>Offline use.</b> The site's own program files and font are cached so it works offline and as an installed app. Your PDFs and images are never cached. Clear site data or uninstall the app to remove them.</p>
          <p><b>Hosting.</b> The site is served by Cloudflare Pages, which may process standard access logs (e.g. IP address) under its own privacy policy. Your files are never part of these logs.</p>
          <p className="text-sm text-slate-500">Effective: December 13, 2026</p>
        </>
      )}
    </div>
  );
}
