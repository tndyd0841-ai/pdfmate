// 결과 파일 1개를 만드는 편집 작업(페이지 번호·워터마크·암호 등) 공통 실행 훅
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { runJob, JobError } from './runJob';
import type { EditOp } from './workerTypes';
import type { ResultFile } from '../components/common';
import { errorText } from '../pages/SplitTool';

export function useEditJob(onError: (msg: string) => void, onWarn: (msg: string) => void) {
  const { t } = useI18n();
  const [progress, setProgress] = useState<{ done: number; total: number; note?: string } | null>(null);
  const [result, setResult] = useState<ResultFile[] | null>(null);
  const job = useRef<ReturnType<typeof runJob> | null>(null);
  useEffect(() => () => { job.current?.cancel(); }, []);

  const run = async (file: File, op: EditOp, outName: string, detail: string) => {
    setProgress({ done: 0, total: 3 });
    const out: ResultFile[] = [];
    // 글꼴 주소는 현재 페이지 기준 상대 경로 → GitHub Pages(/pdfmate/)와 루트 배포 모두 동작
    const fontUrl = new URL('fonts/NotoSansKR-Regular.ttf', document.baseURI).href;
    const j = runJob({ type: 'edit', file, op, fontUrl }, (done, total, note) => setProgress({ done, total, note }),
      (f) => out.push({ name: outName, blob: f.blob, detail }));
    job.current = j;
    try { await j.promise; setResult(out); return true; }
    catch (e) {
      const code = e instanceof JobError ? e.code : 'generic';
      if (code === 'cancelled') onWarn(t('cancelled'));
      else onError(errorText(code, e instanceof JobError ? e.detail : String(e), t));
      return false;
    } finally { setProgress(null); job.current = null; }
  };
  return { progress, result, setResult, run, cancel: () => job.current?.cancel() };
}
