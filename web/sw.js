/* 열공노트 서비스워커
   - 앱 파일(화면·아이콘·문제 파일)을 설치 때 함께 내려받아 오프라인에서도 열리게 합니다.
   - 서버(script.google.com) 요청은 건드리지 않습니다.
   앱 파일을 바꿔 다시 올릴 때는 VERSION 숫자만 올리세요. */
const VERSION = 'yg-app-v4.14.2-1';
const SHELL = ['./', './index.html', './bridge.js', './config.js', './manifest.webmanifest', './data/questions.json', './templates/열공노트_교재양식.xlsx', './templates/열공노트_교재양식.csv',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const FONT_HOSTS = ['cdn.jsdelivr.net'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // 'yg-data-'로 시작하는 캐시(기기에 저장한 최신 문제)는 지우지 않습니다.
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && !k.startsWith('yg-data-') && k !== 'yg-fonts').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (FONT_HOSTS.includes(url.hostname)) {           // 글꼴: 저장본 우선
    e.respondWith(caches.open('yg-fonts').then(c => c.match(req).then(hit => hit || fetch(req).then(res => { c.put(req, res.clone()); return res; }))));
    return;
  }
  if (url.origin !== location.origin) return;
  // 앱 파일: 인터넷 되면 새 파일, 안 되면 저장본
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
