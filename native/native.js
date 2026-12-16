/* 열공노트 APK 전용 (휴대폰 앱 안에서만 동작, 웹에서는 아무 일도 안 함)
   1) 서비스워커 끄기: 앱 파일이 이미 휴대폰 안에 있어 필요 없음
   2) 파일 저장(교재 양식·백업): 안드로이드 앱은 브라우저식 다운로드가 안 되므로
      파일을 만든 뒤 '공유' 창을 띄워 드라이브·내 파일 등에 저장
   3) 뒤로가기 버튼: 열린 창 닫기 → 화면의 '뒤로' → 두 번 누르면 종료 */
(function () {
  const C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const P = C.Plugins || {};

  if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations)
    navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});

  const say = msg => {
    if (window.YG_TOAST) return window.YG_TOAST(msg);
    let el = document.getElementById('yg-native-toast');
    if (!el) {
      el = document.createElement('div'); el.id = 'yg-native-toast';
      el.style.cssText = 'position:fixed;left:50%;bottom:calc(88px + env(safe-area-inset-bottom));transform:translateX(-50%);background:rgba(25,31,40,.92);color:#fff;padding:10px 16px;border-radius:999px;font-size:14px;z-index:99999;pointer-events:none;transition:opacity .2s';
      document.body.appendChild(el);
    }
    el.textContent = msg; el.style.opacity = '1';
    clearTimeout(say.t); say.t = setTimeout(() => { el.style.opacity = '0'; }, 2000);
  };

  /* ── 파일 저장 → 공유 창 ── */
  const toBase64 = blob => new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => fail(r.error); r.readAsDataURL(blob);
  });
  async function saveViaShare(href, name) {
    const { Filesystem, Share } = P;
    if (!Filesystem || !Share) throw new Error('저장 기능을 쓸 수 없어요');
    const blob = await (await fetch(href)).blob();
    const safe = String(name || '열공노트_파일').replace(/[\\/:*?"<>|]/g, '_');
    const res = await Filesystem.writeFile({ path: safe, data: await toBase64(blob), directory: 'CACHE' });
    try { await Share.share({ title: safe, dialogTitle: '저장할 곳을 고르세요', files: [res.uri] }); }
    catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; }
  }
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download') && this.href) {
      saveViaShare(this.href, this.getAttribute('download')).catch(e => say('파일을 저장하지 못했어요: ' + (e && e.message || e)));
      return;
    }
    return origClick.call(this);
  };
  document.addEventListener('click', e => {           // 사용자가 직접 누르는 다운로드 링크
    const a = e.target.closest && e.target.closest('a[download]');
    if (!a || !a.href) return;
    e.preventDefault();
    saveViaShare(a.href, a.getAttribute('download')).catch(err => say('파일을 저장하지 못했어요: ' + (err && err.message || err)));
  }, true);

  /* ── 뒤로가기 ── */
  const visible = el => el && el.offsetParent !== null;
  let lastBack = 0;
  if (P.App) P.App.addListener('backButton', () => {
    const scrims = [...document.querySelectorAll('.scrim[data-act="sheet-close"]')].filter(visible);
    if (scrims.length) return scrims[scrims.length - 1].click();
    const back = [...document.querySelectorAll('.topbar [aria-label="뒤로"]')].find(visible);
    if (back) return back.click();
    const now = Date.now();
    if (now - lastBack < 2000) return P.App.exitApp();
    lastBack = now; say('한 번 더 누르면 앱이 닫혀요');
  });
})();
