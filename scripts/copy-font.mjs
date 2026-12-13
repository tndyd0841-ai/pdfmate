// 빌드 전에 한글 글꼴(Noto Sans KR, SIL OFL 1.1)을 npm 패키지에서 public/fonts 로 복사한다.
// 큰 글꼴 파일을 Git 저장소에 직접 넣지 않기 위함. (npm run dev / build 시 자동 실행)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pkgDir = path.dirname(require.resolve('@expo-google-fonts/noto-sans-kr/package.json'));
const src = path.join(pkgDir, '400Regular', 'NotoSansKR_400Regular.ttf');
const dest = path.resolve('public/fonts/NotoSansKR-Regular.ttf');
fs.mkdirSync(path.dirname(dest), { recursive: true });
if (!fs.existsSync(dest) || fs.statSync(dest).size !== fs.statSync(src).size) {
  fs.copyFileSync(src, dest);
  console.log('font copied →', dest);
}
