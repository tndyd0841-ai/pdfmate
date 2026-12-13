// PDF 1개를 선택해 미리보기 문서로 여는 공통 로직 (형식 검사, 휴대폰 용량 제한, 암호/손상 안내, 메모리 해제)
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { openPreview, type PreviewDoc } from './preview';
import { isPdfFile, overMobileLimit, MAX_BYTES } from '../components/common';
import { formatBytes } from './download';

export function useSinglePdf() {
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<PreviewDoc | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [warn, setWarn] = useState('');
  const docRef = useRef<PreviewDoc | null>(null);
  useEffect(() => () => { docRef.current?.destroy(); }, []);

  const pick = async (files: File[]) => {
    setError(''); setWarn('');
    const f = files[0];
    if (!f) return;
    if (!isPdfFile(f)) return setError(t('err_notPdf'));
    if (overMobileLimit(f.size)) return setError(t('err_mobileLimit', { size: formatBytes(f.size) }));
    setLoading(true);
    docRef.current?.destroy();
    setDoc(null);
    try {
      const d = await openPreview(f);
      docRef.current = d;
      setFile(f); setDoc(d);
      if (f.size > MAX_BYTES) setWarn(t('err_tooBig'));
    } catch (e) {
      setError((e as Error)?.name === 'PasswordException' ? t('err_encrypted') : t('err_invalid'));
    } finally { setLoading(false); }
  };
  const reset = () => { docRef.current?.destroy(); docRef.current = null; setDoc(null); setFile(null); setError(''); setWarn(''); };
  return { file, doc, pageCount: doc?.numPages ?? 0, loading, error, setError, warn, setWarn, pick, reset };
}
