import { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { Search, Moon, Sun, ShieldCheck, Languages, ArrowLeft, FileStack } from 'lucide-react';
import { I18nProvider, useI18n } from './i18n';
import { tools, categories, type Tool } from './tools';
import { InstallButton, UpdateBanner } from './components/InstallApp';

const SplitTool = lazy(() => import('./pages/SplitTool'));
const MergeTool = lazy(() => import('./pages/MergeTool'));
const InfoPages = lazy(() => import('./pages/InfoPages'));
const OrganizeTool = lazy(() => import('./pages/OrganizeTool'));
const CropTool = lazy(() => import('./pages/CropTool'));
const ImagesToPdf = lazy(() => import('./pages/ImagesToPdf'));
const PdfToImages = lazy(() => import('./pages/PdfToImages'));
const PageNumberTool = lazy(() => import('./pages/StampTools').then((m) => ({ default: m.PageNumberTool })));
const WatermarkTool = lazy(() => import('./pages/StampTools').then((m) => ({ default: m.WatermarkTool })));
const ProtectTool = lazy(() => import('./pages/SecurityTools').then((m) => ({ default: m.ProtectTool })));
const UnlockTool = lazy(() => import('./pages/SecurityTools').then((m) => ({ default: m.UnlockTool })));
const InfoTool = lazy(() => import('./pages/SecurityTools').then((m) => ({ default: m.InfoTool })));

/** 해시 라우팅 (#/split). 서버 설정 없이 정적 호스팅에서 바로 동작 */
function useRoute() {
  const get = () => location.hash.replace(/^#\/?/, '').split('?')[0];
  const [r, setR] = useState(get);
  useEffect(() => {
    const on = () => { setR(get()); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}

function Header() {
  const { lang, setLang } = useI18n();
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggleDark = () => {
    const d = !dark;
    setDark(d);
    document.documentElement.classList.toggle('dark', d);
    try { localStorage.setItem('theme', d ? 'dark' : 'light'); } catch { /* 무시 */ }
  };
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
        <a href="#/" className="mr-auto flex items-center gap-2 text-lg font-bold">
          <FileStack className="size-7 text-blue-600" /> PDFmate
        </a>
        <a href="#/split" className="hidden rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100 sm:block dark:hover:bg-slate-800">{lang === 'ko' ? '분할' : 'Split'}</a>
        <a href="#/merge" className="hidden rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100 sm:block dark:hover:bg-slate-800">{lang === 'ko' ? '합치기' : 'Merge'}</a>
        <InstallButton />
        <button onClick={() => setLang(lang === 'ko' ? 'en' : 'ko')} className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800" data-testid="lang">
          <Languages className="size-4" /> {lang === 'ko' ? 'EN' : '한국어'}
        </button>
        <button onClick={toggleDark} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="dark mode" data-testid="theme">
          {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
      </div>
    </header>
  );
}

function ToolCard({ tool }: { tool: Tool }) {
  const { lang, t } = useI18n();
  const Icon = tool.icon;
  const ready = tool.status === 'ready';
  return (
    <a href={`#/${tool.id}`} data-testid={`tool-${tool.id}`}
      className={`card group flex flex-col gap-3 p-5 transition ${ready ? 'hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md' : 'opacity-60'}`}>
      <div className="flex items-start justify-between">
        <span className={`rounded-xl p-2.5 ${tool.color}`}><Icon className="size-6" /></span>
        {!ready && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500 dark:bg-slate-800">{t('comingSoon')}</span>}
      </div>
      <div>
        <div className="font-semibold">{lang === 'ko' ? tool.ko : tool.en}</div>
        <div className="mt-1 text-sm text-slate-500">{lang === 'ko' ? tool.descKo : tool.descEn}</div>
      </div>
    </a>
  );
}

function Home() {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return tools;
    return tools.filter((x) => `${x.ko} ${x.en} ${x.descKo} ${x.descEn} ${x.keywords}`.toLowerCase().includes(s));
  }, [q]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <section className="text-center">
        <h1 className="text-3xl font-bold sm:text-4xl">{t('appTagline')}</h1>
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1 text-sm text-green-700 dark:bg-green-950 dark:text-green-300">
          <ShieldCheck className="size-4" /> {t('privacyBadge')}
        </p>
        <div className="mt-4"><InstallButton big /></div>
        <div className="relative mx-auto mt-6 max-w-xl">
          <Search className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
          <input className="input py-3 pl-10 text-base" placeholder={t('searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} data-testid="search" />
        </div>
      </section>
      {filtered.length === 0 && <p className="mt-10 text-center text-slate-500">{t('noResults')}</p>}
      {categories.map((c) => {
        const list = filtered.filter((x) => x.cat === c);
        if (!list.length) return null;
        return (
          <section key={c} className="mt-10">
            <h2 className="mb-4 text-lg font-semibold">{t(c)}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {list.map((x) => <ToolCard key={x.id} tool={x} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function ComingSoon({ tool }: { tool: Tool }) {
  const { t, lang } = useI18n();
  const Icon = tool.icon;
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <span className={`inline-block rounded-2xl p-4 ${tool.color}`}><Icon className="size-10" /></span>
      <h1 className="mt-4 text-2xl font-bold">{lang === 'ko' ? tool.ko : tool.en}</h1>
      <p className="mt-3 text-slate-500">{t('comingSoonBody')}</p>
      <a href="#/" className="btn-ghost mt-6"><ArrowLeft className="size-4" />{t('back')}</a>
    </div>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="mt-16 border-t border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-slate-800">
      <div className="flex flex-wrap justify-center gap-4">
        <a href="#/" className="hover:underline">{t('home')}</a>
        <a href="#/privacy" className="hover:underline">{t('privacy')}</a>
        <a href="#/licenses" className="hover:underline">{t('licenses')}</a>
      </div>
      <p className="mt-3">© PDFmate · {t('privacyBadge')}</p>
    </footer>
  );
}

function Router() {
  const r = useRoute();
  let page;
  if (r === '' ) page = <Home />;
  else if (r === 'split') page = <SplitTool key="split" />;
  else if (r === 'extract') page = <SplitTool key="extract" initialMode="extract" />;
  else if (r === 'merge') page = <MergeTool />;
  else if (r === 'delete' || r === 'reorder' || r === 'rotate' || r === 'blank') page = <OrganizeTool key={r} focus={r} />;
  else if (r === 'crop') page = <CropTool />;
  else if (r === 'jpg2pdf' || r === 'png2pdf') page = <ImagesToPdf key={r} kind={r === 'jpg2pdf' ? 'jpg' : 'png'} />;
  else if (r === 'pdf2jpg' || r === 'pdf2png') page = <PdfToImages key={r} kind={r === 'pdf2jpg' ? 'jpg' : 'png'} />;
  else if (r === 'pagenum') page = <PageNumberTool />;
  else if (r === 'watermark') page = <WatermarkTool />;
  else if (r === 'protect') page = <ProtectTool />;
  else if (r === 'unlock') page = <UnlockTool />;
  else if (r === 'info' || r === 'metadata') page = <InfoTool key={r} focus={r} />;
  else if (r === 'privacy' || r === 'licenses') page = <InfoPages page={r} />;
  else {
    const tool = tools.find((x) => x.id === r);
    page = tool ? <ComingSoon tool={tool} /> : <Home />;
  }
  return <Suspense fallback={<div className="p-10 text-center text-slate-400">…</div>}>{page}</Suspense>;
}

export default function App() {
  return (
    <I18nProvider>
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1"><Router /></main>
        <Footer />
        <UpdateBanner />
      </div>
    </I18nProvider>
  );
}
