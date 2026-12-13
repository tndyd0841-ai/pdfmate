// PDF 암호 설정 · 잠금 해제 · 정보 확인/메타데이터 제거
import { useEffect, useState } from 'react';
import { FileText, Lock, Unlock, Eye, EyeOff } from 'lucide-react';
import { useI18n, useL } from '../i18n';
import { FileDrop, Alert, ProgressPanel, ResultList, isPdfFile, overMobileLimit } from '../components/common';
import { formatBytes } from '../lib/download';
import { useSinglePdf } from '../lib/useSinglePdf';
import { useEditJob } from '../lib/useEditJob';
import { baseName } from '../core/ranges';

function PasswordInput({ value, onChange, placeholder, testid }: { value: string; onChange: (v: string) => void; placeholder?: string; testid?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input type={show ? 'text' : 'password'} className="input pr-10" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} autoComplete="new-password" data-testid={testid} />
      <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500" onClick={() => setShow((s) => !s)} aria-label="show password">
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/** 미리보기 없이 PDF 파일 하나만 고르는 상태 (암호 걸린 파일은 미리보기가 안 되므로) */
function usePlainFile() {
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [warn, setWarn] = useState('');
  const pick = (files: File[]) => {
    setError(''); setWarn('');
    const f = files[0];
    if (!f) return;
    if (!isPdfFile(f)) return setError(t('err_notPdf'));
    if (overMobileLimit(f.size)) return setError(t('err_mobileLimit', { size: formatBytes(f.size) }));
    setFile(f);
  };
  return { file, setFile, error, setError, warn, setWarn, pick };
}

function FileCard({ file, icon, onChange, busy }: { file: File; icon: React.ReactNode; onChange: () => void; busy: boolean }) {
  const { t } = useI18n();
  return (
    <div className="card flex flex-wrap items-center gap-3 p-4">
      {icon}
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{file.name}</div>
        <div className="text-sm text-slate-500" data-testid="file-meta">{formatBytes(file.size)}</div>
      </div>
      <button className="btn-ghost text-sm" onClick={onChange} disabled={busy}>{t('changeFile')}</button>
    </div>
  );
}

export function ProtectTool() {
  const { t } = useI18n();
  const L = useL();
  const f = usePlainFile();
  const job = useEditJob(f.setError, f.setWarn);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [owner, setOwner] = useState('');
  const [perm, setPerm] = useState({ printing: true, copying: true, modifying: false });
  const [advanced, setAdvanced] = useState(false);

  const run = () => {
    if (!f.file) return;
    if (pw.length < 4) return f.setError(L('암호는 4자 이상으로 정해 주세요.', 'Use at least 4 characters.'));
    if (pw !== pw2) return f.setError(L('두 암호가 서로 다릅니다.', 'Passwords do not match.'));
    if (owner && owner === pw) return f.setError(L('권한 암호는 열기 암호와 달라야 합니다.', 'Owner password must differ from the open password.'));
    f.setError('');
    job.run(f.file, { kind: 'protect', userPassword: pw, ownerPassword: owner, permissions: perm }, `${baseName(f.file.name)}_protected.pdf`, L('AES-256 암호화', 'AES-256 encrypted'));
  };
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-bold">{L('PDF 암호 설정', 'Protect PDF')}</h1>
      <p className="mt-2 text-slate-500">{L('PDF를 열 때 암호를 묻도록 AES-256으로 암호화합니다. 암호는 이 기기 밖으로 전송되지 않습니다.', 'Encrypt with AES-256 so the PDF asks for a password. The password never leaves this device.')}</p>
      <div className="mt-6 space-y-4">
        {f.error && <Alert onClose={() => f.setError('')}>{f.error}</Alert>}
        {f.warn && <Alert kind="warn" onClose={() => f.setWarn('')}>{f.warn}</Alert>}
        {job.result ? <ResultList files={job.result} zipName="protected.zip" onReset={() => { job.setResult(null); f.setFile(null); setPw(''); setPw2(''); setOwner(''); }}
          note={<Alert kind="warn">{L('암호를 잊으면 이 PDF를 열 방법이 없습니다. 암호를 안전한 곳에 기록해 두세요.', 'If you forget the password, the PDF cannot be opened. Keep it somewhere safe.')}</Alert>} />
          : !f.file ? <FileDrop onFiles={f.pick} /> : (
            <>
              <FileCard file={f.file} icon={<Lock className="size-8 text-red-600" />} onChange={() => f.setFile(null)} busy={!!job.progress} />
              {job.progress ? <ProgressPanel done={job.progress.done} total={job.progress.total} label={t('processing')} onCancel={job.cancel} /> : (
                <div className="card space-y-4 p-5">
                  <label className="block text-sm font-medium">{L('열기 암호', 'Password')}<div className="mt-1"><PasswordInput value={pw} onChange={setPw} testid="pw1" /></div></label>
                  <label className="block text-sm font-medium">{L('암호 확인', 'Confirm password')}<div className="mt-1"><PasswordInput value={pw2} onChange={setPw2} testid="pw2" /></div></label>
                  <button className="text-sm text-blue-600 hover:underline" onClick={() => setAdvanced((a) => !a)}>{advanced ? '▾' : '▸'} {L('고급: 권한 설정', 'Advanced: permissions')}</button>
                  {advanced && (
                    <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
                      {([['printing', L('인쇄 허용', 'Allow printing')], ['copying', L('글자 복사 허용', 'Allow copying text')], ['modifying', L('편집 허용', 'Allow editing')]] as const).map(([k, label]) => (
                        <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={perm[k]} onChange={(e) => setPerm({ ...perm, [k]: e.target.checked })} /> {label}</label>
                      ))}
                      <label className="block pt-2 font-medium">{L('권한 암호 (선택)', 'Owner password (optional)')}<div className="mt-1"><PasswordInput value={owner} onChange={setOwner} placeholder={L('비워 두면 무작위로 생성', 'Random if empty')} /></div></label>
                      <p className="text-xs text-slate-500">{L('권한 제한은 PDF 프로그램이 지켜야 효과가 있으며, 일부 프로그램은 무시할 수 있습니다.', 'Permission limits depend on the PDF reader respecting them.')}</p>
                    </div>
                  )}
                  <button className="btn-primary w-full py-3 text-lg" onClick={run} data-testid="run"><Lock className="size-5" />{L('암호 걸기', 'Protect PDF')}</button>
                </div>
              )}
            </>
          )}
      </div>
    </div>
  );
}

export function UnlockTool() {
  const { t } = useI18n();
  const L = useL();
  const f = usePlainFile();
  const job = useEditJob(f.setError, f.setWarn);
  const [pw, setPw] = useState('');
  const run = () => {
    if (!f.file) return;
    f.setError('');
    job.run(f.file, { kind: 'unlock', password: pw }, `${baseName(f.file.name)}_unlocked.pdf`, L('암호 해제됨', 'Password removed'));
  };
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-bold">{L('PDF 잠금 해제', 'Unlock PDF')}</h1>
      <p className="mt-2 text-slate-500">{L('알고 있는 암호로 PDF를 열어, 암호 없이 열리는 PDF로 저장합니다. 암호를 모르는 파일은 풀 수 없습니다.', 'Open the PDF with a password you know and save it without one. Unknown passwords cannot be removed.')}</p>
      <div className="mt-6 space-y-4">
        {f.error && <Alert onClose={() => f.setError('')}>{f.error}</Alert>}
        {f.warn && <Alert kind="warn" onClose={() => f.setWarn('')}>{f.warn}</Alert>}
        {job.result ? <ResultList files={job.result} zipName="unlocked.zip" onReset={() => { job.setResult(null); f.setFile(null); setPw(''); }} />
          : !f.file ? <FileDrop onFiles={f.pick} /> : (
            <>
              <FileCard file={f.file} icon={<Unlock className="size-8 text-green-600" />} onChange={() => f.setFile(null)} busy={!!job.progress} />
              {job.progress ? <ProgressPanel done={job.progress.done} total={job.progress.total} label={t('processing')} onCancel={job.cancel} /> : (
                <div className="card space-y-4 p-5">
                  <label className="block text-sm font-medium">{L('PDF 암호', 'PDF password')}<div className="mt-1"><PasswordInput value={pw} onChange={setPw} testid="pw1" /></div></label>
                  <p className="text-xs text-slate-500">{L('열 때 암호를 묻지 않고 인쇄·복사만 막힌 파일은 비워 두고 진행하세요.', 'For files that open without a password but block printing/copying, leave this empty.')}</p>
                  <button className="btn-primary w-full py-3 text-lg" onClick={run} data-testid="run"><Unlock className="size-5" />{L('잠금 해제', 'Unlock')}</button>
                </div>
              )}
            </>
          )}
      </div>
    </div>
  );
}

const PAPER: [string, number, number][] = [['A4', 210, 297], ['A3', 297, 420], ['A5', 148, 210], ['B5', 182, 257], ['B4', 257, 364], ['Letter', 216, 279], ['Legal', 216, 356]];
function paperName(wmm: number, hmm: number, L: (ko: string, en: string) => string) {
  const [a, b] = [Math.min(wmm, hmm), Math.max(wmm, hmm)];
  const hit = PAPER.find(([, w, h]) => Math.abs(a - w) < 3 && Math.abs(b - h) < 3);
  return hit ? `${hit[0]} ${wmm > hmm ? L('(가로)', '(landscape)') : L('(세로)', '(portrait)')}` : '';
}
function pdfDate(s?: string) {
  const m = s?.match(/D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?/);
  return m ? `${m[1]}-${m[2] ?? '01'}-${m[3] ?? '01'}${m[4] ? ` ${m[4]}:${m[5] ?? '00'}` : ''}` : s ?? '';
}

/** PDF 정보 확인 + 메타데이터 제거 */
export function InfoTool({ focus }: { focus: 'info' | 'metadata' }) {
  const { t } = useI18n();
  const L = useL();
  const pdf = useSinglePdf();
  const job = useEditJob(pdf.setError, pdf.setWarn);
  const [info, setInfo] = useState<{ rows: [string, string][]; meta: [string, string][]; scanned: boolean | null } | null>(null);

  useEffect(() => {
    const d = pdf.doc;
    if (!d || !pdf.file) { setInfo(null); return; }
    let alive = true;
    (async () => {
      const md = await d.getMetadata().catch(() => null);
      const i = (md?.info ?? {}) as Record<string, string>;
      const p1 = await d.getPage(1);
      const [x0, y0, x1, y1] = p1.view;
      const wmm = Math.round(((x1 - x0) / 72) * 25.4), hmm = Math.round(((y1 - y0) / 72) * 25.4);
      // 처음 3쪽에서 글자가 하나도 없으면 스캔(이미지) PDF로 추정
      let chars = 0;
      for (let k = 1; k <= Math.min(3, d.numPages); k++) {
        const tc = await (await d.getPage(k)).getTextContent();
        chars += tc.items.reduce((s, it) => s + ('str' in it ? it.str.trim().length : 0), 0);
      }
      if (!alive) return;
      const meta: [string, string][] = ([
        [L('제목', 'Title'), i.Title], [L('작성자', 'Author'), i.Author], [L('주제', 'Subject'), i.Subject], [L('키워드', 'Keywords'), i.Keywords],
        [L('작성 프로그램', 'Creator'), i.Creator], [L('PDF 생성기', 'Producer'), i.Producer],
        [L('만든 날짜', 'Created'), pdfDate(i.CreationDate)], [L('수정한 날짜', 'Modified'), pdfDate(i.ModDate)],
      ] as [string, string | undefined][]).filter(([, v]) => v && String(v).trim()).map(([k, v]) => [k, String(v)]);
      setInfo({
        rows: [
          [L('파일 이름', 'File name'), pdf.file!.name],
          [L('파일 용량', 'File size'), `${formatBytes(pdf.file!.size)} (${pdf.file!.size.toLocaleString()} bytes)`],
          [L('페이지 수', 'Pages'), `${d.numPages.toLocaleString()}`],
          [L('페이지당 평균 용량', 'Average per page'), formatBytes(Math.round(pdf.file!.size / d.numPages))],
          [L('첫 페이지 크기', 'First page size'), `${wmm} × ${hmm} mm ${paperName(wmm, hmm, L)}`],
          ['PDF ' + L('버전', 'version'), String(i.PDFFormatVersion ?? '-')],
          [L('글자 포함 여부', 'Contains text'), chars > 0 ? L('예 (글자 선택·검색 가능)', 'Yes (selectable text)') : L('아니요 — 스캔(이미지) PDF로 보입니다. 글자 검색에는 OCR이 필요합니다.', 'No — looks scanned (image only). Needs OCR for search.')],
        ],
        meta, scanned: chars === 0,
      });
    })().catch(() => setInfo(null));
    return () => { alive = false; };
  }, [pdf.doc, pdf.file, L]);

  const strip = () => pdf.file && job.run(pdf.file, { kind: 'strip' }, `${baseName(pdf.file.name)}_clean.pdf`, L('메타데이터 제거됨', 'Metadata removed'));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-bold">{focus === 'info' ? L('PDF 용량·정보 확인', 'PDF info') : L('PDF 메타데이터 제거', 'Remove metadata')}</h1>
      <p className="mt-2 text-slate-500">{focus === 'info'
        ? L('페이지 수, 용량, 용지 크기, 작성자 등 PDF 정보를 확인합니다.', 'See page count, size, paper size, author and more.')
        : L('작성자, 작성 프로그램, 날짜 등 PDF에 숨어 있는 정보를 지웁니다. 페이지 내용은 그대로입니다.', 'Remove hidden info like author, software and dates. Page content is unchanged.')}</p>
      <div className="mt-6 space-y-4">
        {pdf.error && <Alert onClose={() => pdf.setError('')}>{pdf.error}</Alert>}
        {!pdf.file && !pdf.loading && <FileDrop onFiles={pdf.pick} />}
        {pdf.loading && <ProgressPanel done={0} total={1} label={t('loading')} />}
        {job.result && <ResultList files={job.result} zipName="clean.zip" onReset={() => { job.setResult(null); pdf.reset(); }} />}
        {pdf.file && pdf.doc && !job.result && (
          <>
            <div className="card overflow-hidden" data-testid="info-table">
              <div className="flex items-center gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
                <FileText className="size-7 text-emerald-600" /><span className="flex-1 font-semibold">{L('기본 정보', 'Basics')}</span>
                <button className="btn-ghost text-sm" onClick={pdf.reset}>{t('changeFile')}</button>
              </div>
              <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {(info?.rows ?? []).map(([k, v]) => <div key={k} className="grid grid-cols-[9rem_1fr] gap-3 px-4 py-2.5"><dt className="text-slate-500">{k}</dt><dd className="break-all">{v}</dd></div>)}
              </dl>
            </div>
            <div className="card overflow-hidden">
              <div className="border-b border-slate-100 p-4 font-semibold dark:border-slate-800">{L('숨은 정보 (메타데이터)', 'Hidden info (metadata)')}</div>
              {info && info.meta.length === 0 ? <p className="p-4 text-sm text-slate-500" data-testid="no-meta">{L('저장된 메타데이터가 없습니다.', 'No metadata found.')}</p> : (
                <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800" data-testid="meta-table">
                  {(info?.meta ?? []).map(([k, v]) => <div key={k} className="grid grid-cols-[9rem_1fr] gap-3 px-4 py-2.5"><dt className="text-slate-500">{k}</dt><dd className="break-all">{v}</dd></div>)}
                </dl>
              )}
              <div className="border-t border-slate-100 p-4 dark:border-slate-800">
                {job.progress ? <ProgressPanel done={job.progress.done} total={job.progress.total} label={t('processing')} onCancel={job.cancel} />
                  : <button className={focus === 'metadata' ? 'btn-primary' : 'btn-ghost'} onClick={strip} data-testid="strip">{L('메타데이터 지운 PDF 만들기', 'Create PDF without metadata')}</button>}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
