# CLAUDE.md — 작업 재개용 안내

이 프로젝트를 이어서 개발할 때 먼저 `PROJECT_STATUS.md` 를 읽을 것.

## 프로젝트 원칙 (사용자 요구사항)
- 개발비·운영비 0원. 유료 API·라이브러리 금지. 유료 결제나 외부 계정 권한이 필요하면 반드시 사용자에게 먼저 확인.
- 사용자 PDF는 절대 서버로 보내지 않는다. 모든 처리는 브라우저(Web Worker) 안에서. 외부 API 호출 금지.
- 회원가입·횟수 제한·워터마크 없음. 한국어 기본, 영어 전환.
- 작동하지 않는 기능을 완료로 표시하지 않는다. 미완성 기능은 tools.ts 에서 `status: 'planned'` 로 둔다.
- 휴대폰·태블릿은 파일당(합치기는 합계) 150MB 제한 — `MOBILE_MAX_BYTES` (common.tsx).
- 400MB가 모든 환경에서 된다고 검증 없이 주장하지 않는다. 측정값은 PROJECT_STATUS.md 에 기록.
- 기능을 추가·수정하면 단위 테스트와 e2e 를 다시 돌려 기존 기능을 확인하고 PROJECT_STATUS.md 를 갱신.

## 구조
```
src/core/        순수 로직 (UI 없음, Node 테스트 가능)
  ranges.ts      범위 해석, 분할 그룹, 파일명 규칙
  pdfOps.ts      분할(그룹/용량), 병합 — @cantoo/pdf-lib
  organize.ts    페이지 정리(삭제·순서·회전·빈 페이지·자르기), 이미지→PDF(EXIF 보정)
  edit.ts        페이지 번호·워터마크(한글 글꼴)·메타데이터 제거·암호 설정/해제
  units.ts       화면용 가벼운 도우미 (MM, needsUnicodeFont 등) — 화면 코드는 PDF 라이브러리를 직접 import 하지 말 것(번들 커짐)
  fixtures/      단위 테스트용 이미지·암호 PDF
  core.test.ts   vitest 단위 테스트
src/workers/pdf.worker.ts   PDF 처리 워커 (작업마다 새로 만들고 terminate)
src/lib/
  runJob.ts      워커 실행·진행률·취소
  preview.ts     PDF.js 범위 로딩 미리보기 (File.slice)
  download.ts    개별/ZIP 다운로드 (client-zip, showSaveFilePicker 스트리밍)
src/components/  FileDrop, ProgressPanel, ResultList, PageGrid(가상 스크롤)
src/pages/       SplitTool, MergeTool, OrganizeTool(+VirtualGrid, RotThumb), CropTool, ImagesToPdf, PdfToImages, InfoPages
src/lib/useSinglePdf.ts  PDF 1개 선택·미리보기 공통 훅
src/lib/useEditJob.ts    결과 1개짜리 워커 작업 공통 훅
src/pages/StampTools.tsx 페이지 번호·워터마크, SecurityTools.tsx 암호·잠금 해제·정보/메타데이터
src/lib/pwa.ts           서비스 워커 등록·설치 버튼·새 버전 알림 / src/components/InstallApp.tsx 설치 버튼·안내 창·업데이트 배너
src/sw-template.js       서비스 워커 원본. vite.config.ts 의 serviceWorker() 플러그인이 빌드 결과 목록을 채워 dist/sw.js 생성
                         새 화면(lazy chunk)을 추가해도 자동으로 오프라인 목록에 들어감. public 파일을 추가하면 vite.config.ts publicFiles 에 추가할 것
public/manifest.webmanifest, public/icons/  앱 이름·아이콘·바로가기
public/fonts/            Noto Sans KR (OFL) — 워터마크에 한글이 있을 때만 워커가 fetch
알아둘 점: @cantoo/pdf-lib 로 복호화한 문서는 원본 XRef/암호 사전이 남아 다시 '암호화됨'으로 저장됨 → edit.ts unlock() 에서 제거함
src/tools.ts     메인 화면 기능 목록 (status 로 활성/준비 중 관리)
src/i18n.tsx     한/영 문구 사전
public/_headers  Cloudflare Pages 보안 헤더 (CSP)
scripts/         테스트 PDF 생성기, Node 벤치마크, Playwright e2e
```

## 새 기능 추가 방법
1. `src/core/` 에 순수 함수 + 단위 테스트 작성
2. `workerTypes.ts` 에 메시지 타입, `pdf.worker.ts` 에 처리 추가
3. `src/pages/` 에 화면 작성, `App.tsx` 라우터에 연결, `tools.ts` 상태를 `ready` 로
4. `scripts/e2e.mjs` 에 시나리오 추가
5. 문구는 `i18n.tsx` 에 한/영 모두 추가 (화면 전용 짧은 문구는 `useL()('한국어','English')`)

## 명령어
- `npm run dev` 개발 서버 (http://localhost:5173)
- `npm test` 단위 테스트
- `npm run build` 타입검사 + 빌드 → `dist/`
- e2e: `npm run build && npx vite preview` 후 `node scripts/e2e.mjs <테스트PDF폴더>`
  (e2e 는 Linux + /usr/bin/google-chrome 기준으로 작성됨)

## 배포
공개 주소: https://tndyd0841-ai.github.io/pdfmate/ · 저장소: https://github.com/tndyd0841-ai/pdfmate
**GitHub 저장소가 기준(원본)이다.** 첫 업로드는 웹 업로드로 했기 때문에 로컬 .git 기록과 GitHub 기록이 다르다. 이어서 작업할 때는 GitHub에서 새로 clone 해서 시작할 것.
(이 환경들에서는 git push 가 막혀 있어, 파일 반영은 사용자 크롬에서 GitHub 웹 업로드로 했다.)
현재: GitHub Pages. main 에 push 하면 `.github/workflows/deploy.yml` 이 테스트→빌드→배포를 자동 실행.
`vite.config.ts` 의 `base: './'` 덕분에 하위 경로(/pdfmate/)에서도 동작. GitHub Pages는 헤더 설정이 안 되므로 CSP 는 index.html 의 meta 태그로 적용.
대안(사용자 가입 후): Cloudflare Pages: 빌드 명령 `npm run build`, 출력 폴더 `dist`. 해시 라우팅(#/split)이라 별도 리다이렉트 설정 불필요.
