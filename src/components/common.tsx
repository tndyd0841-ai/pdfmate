import { useRef, useState, useEffect, type ReactNode } from 'react';
import { Upload, Download, FileArchive, X, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { useI18n } from '../i18n';
import { formatBytes, downloadBlob, downloadAllZip, isMobile } from '../lib/download';

export const MAX_BYTES = 400 * 1024 * 1024;
/** 휴대폰·태블릿 한도: 기기 메모리가 적어 이보다 큰 파일은 받지 않는다 */
export const MOBILE_MAX_BYTES = 150 * 1024 * 1024;
/** 현재 기기에서 허용하는 최대 용량을 넘으면 true (PC는 400MB 초과도 경고 후 진행하므로 false) */
export const overMobileLimit = (bytes: number) => isMobile() && bytes > MOBILE_MAX_BYTES;

export function isPdfFile(f: File) {
  return f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
}

/** 대형 파일 선택 버튼 + 드래그 앤 드롭 영역 */
export function FileDrop({ multiple, onFiles, accept = 'application/pdf,.pdf', label }: { multiple?: boolean; onFiles: (files: File[]) => void; accept?: string; label?: string }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }}
      className={`flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-colors ${over ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40' : 'border-slate-300 dark:border-slate-700'}`}
    >
      <button className="btn-primary px-10 py-5 text-lg shadow-lg shadow-blue-600/20" onClick={() => input.current?.click()}>
        <Upload className="size-6" /> {label ?? (multiple ? t('selectPdfs') : t('selectPdf'))}
      </button>
      <p className="text-slate-500 hidden sm:block">{t('orDrop')}</p>
      <p className="text-sm text-slate-400">{isMobile() ? t('maxSizeMobile') : t('maxSize')}</p>
      <input ref={input} type="file" accept={accept} multiple={multiple} className="hidden" data-testid="file-input"
        onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </div>
  );
}

export function Alert({ kind = 'error', children, onClose }: { kind?: 'error' | 'warn' | 'ok'; children: ReactNode; onClose?: () => void }) {
  const styles = {
    error: 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200',
    warn: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200',
    ok: 'border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950/50 dark:text-green-200',
  }[kind];
  const Icon = kind === 'ok' ? CheckCircle2 : AlertTriangle;
  return (
    <div role="alert" className={`flex items-start gap-3 rounded-lg border px-4 py-3 ${styles}`}>
      <Icon className="mt-0.5 size-5 shrink-0" />
      <div className="flex-1 text-sm leading-relaxed">{children}</div>
      {onClose && <button onClick={onClose} aria-label="close"><X className="size-4" /></button>}
    </div>
  );
}

export function ProgressPanel({ done, total, label, onCancel }: { done: number; total: number; label: string; onCancel?: () => void }) {
  const { t } = useI18n();
  const pct = total ? Math.floor((done / total) * 100) : 0;
  const [start] = useState(() => performance.now());
  const [, force] = useState(0);
  useEffect(() => { const id = setInterval(() => force((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  const secs = Math.floor((performance.now() - start) / 1000);
  return (
    <div className="card p-5" data-testid="progress">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 font-medium"><Loader2 className="size-4 animate-spin text-blue-600" />{label}</span>
        <span className="tabular-nums text-slate-500">{pct}% · {secs}s</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div className="h-full rounded-full bg-blue-600 transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
      {onCancel && <div className="mt-4 text-right"><button className="btn-ghost" onClick={onCancel} data-testid="cancel">{t('cancel')}</button></div>}
    </div>
  );
}

export type ResultFile = { name: string; blob: Blob; detail?: string; warn?: string };

export function ResultList({ files, zipName, onReset, note }: { files: ResultFile[]; zipName: string; onReset: () => void; note?: ReactNode }) {
  const { t } = useI18n();
  const [zip, setZip] = useState<{ w: number; t: number } | null>(null);
  const [err, setErr] = useState('');
  const total = files.reduce((s, f) => s + f.blob.size, 0);
  const doZip = async () => {
    setErr('');
    setZip({ w: 0, t: total });
    try {
      await downloadAllZip(files, zipName, (w, tt) => setZip({ w, t: tt }));
    } catch (e) {
      setErr(t('err_generic') + String((e as Error)?.message ?? e));
    } finally { setZip(null); }
  };
  return (
    <div className="space-y-4" data-testid="results">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-lg font-semibold">{t('results')} · {files.length}{t('files')} · {formatBytes(total)}</h2>
        {files.length > 1 && (
          <button className="btn-primary" onClick={doZip} disabled={!!zip} data-testid="zip">
            <FileArchive className="size-5" /> {zip ? `${t('zipping')} ${zip.t ? Math.floor((zip.w / zip.t) * 100) : 0}%` : t('downloadZip')}
          </button>
        )}
        {files.length === 1 && (
          <button className="btn-primary" onClick={() => downloadBlob(files[0].blob, files[0].name)} data-testid="download-single">
            <Download className="size-5" /> {t('download')}
          </button>
        )}
        <button className="btn-ghost" onClick={onReset}>{t('startOver')}</button>
      </div>
      {note}
      {err && <Alert>{err}</Alert>}
      <ul className="card divide-y divide-slate-100 dark:divide-slate-800">
        {files.map((f) => (
          <li key={f.name} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{f.name}</div>
              <div className="text-xs text-slate-500">{f.detail} · {formatBytes(f.blob.size)}{f.warn && <span className="ml-2 text-amber-600">⚠ {f.warn}</span>}</div>
            </div>
            <DownloadButton blob={f.blob} name={f.name} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function DownloadButton({ blob, name }: { blob: Blob; name: string }) {
  const { t } = useI18n();
  return (
    <button className="btn-ghost px-3 py-2 text-sm" onClick={() => downloadBlob(blob, name)}>
      <Download className="size-4" /> <span className="hidden sm:inline">{t('download')}</span>
    </button>
  );
}
