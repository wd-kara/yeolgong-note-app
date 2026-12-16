// web/ (설치형 앱 파일, 열공노트-app 폴더 그대로) → www/ (APK에 들어갈 파일)
// - 인터넷 글꼴·엑셀 도구를 앱 안에 넣어 오프라인에서도 동작
// - 서비스워커는 APK에서 쓰지 않음 (앱 파일이 이미 휴대폰 안에 있음)
// - native/ 의 APK 전용 스크립트(다운로드·뒤로가기 처리)를 추가
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = path.join(root, 'web'), out = path.join(root, 'www');
const nm = p => path.join(root, 'node_modules', p);

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true, filter: f => !/[\\/](sw\.js|_headers|vercel\.json|\.well-known)$/.test(f) });

// 글꼴 (화면에서 쓰는 굵기만)
const FONT = nm('pretendard/dist/web/static/woff2-subset');
const WEIGHTS = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800 };
fs.mkdirSync(path.join(out, 'vendor/fonts'), { recursive: true });
let css = '';
for (const [name, w] of Object.entries(WEIGHTS)) {
  const file = `Pretendard-${name}.subset.woff2`;
  fs.copyFileSync(path.join(FONT, file), path.join(out, 'vendor/fonts', file));
  css += `@font-face{font-family:Pretendard;font-weight:${w};font-display:swap;src:local('Pretendard ${name}'),url(fonts/${file}) format('woff2')}\n`;
}
fs.writeFileSync(path.join(out, 'vendor/pretendard.css'), css);
fs.copyFileSync(nm('xlsx/dist/xlsx.full.min.js'), path.join(out, 'vendor/xlsx.full.min.js'));
fs.copyFileSync(path.join(root, 'native/native.js'), path.join(out, 'native.js'));

// index.html 고치기
const idx = path.join(out, 'index.html');
let html = fs.readFileSync(idx, 'utf8');
const swap = (from, to) => {
  if (!html.includes(from)) throw new Error('index.html에서 찾지 못함: ' + from);
  html = html.split(from).join(to);
};
swap('https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/pretendard.min.css', 'vendor/pretendard.css');
swap('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', 'vendor/xlsx.full.min.js');
swap('viewport-fit=cover', 'viewport-fit=auto');           // 상단바가 상태표시줄 아래로 들어가지 않게
swap('<script src="bridge.js"></script>', '<script src="cloud.js"></script>\n<script src="bridge.js"></script>\n<script src="native.js"></script>');
html = html.replace(/<link rel="manifest"[^>]*>\n?/, '');
fs.writeFileSync(idx, html);

const n = JSON.parse(fs.readFileSync(path.join(out, 'data/questions.json'), 'utf8')).questions.length;
console.log(`www 준비 완료 · 앱에 넣은 문제 ${n}개`);
