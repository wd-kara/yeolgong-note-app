/* ── 7·8. 화면 ─────────────────────────────────────────────────── */
const ICON = {
  home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  question: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  wrong: '<path d="M5 4h11l3 3v13H5z"/><path d="m9.5 11 5 5m0-5-5 5"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  desk: '<circle cx="12" cy="8" r="3.5"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>', back: '<path d="m15 5-7 7 7 7"/>', grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>', pause: '<path d="M9 5v14M15 5v14"/>', layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  play: '<path d="M7 4v16l13-8z"/>', cap: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>', badge: '<circle cx="12" cy="9" r="5"/><path d="m9 13-2 8 5-3 5 3-2-8"/>', brief: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 13h18"/>', bldg: '<path d="M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', dots: '<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>', filter: '<path d="M4 5h16l-6 8v5l-4 2v-7z"/>', note: '<rect x="5" y="4" width="14" height="16" rx="2"/>', book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/>', chev: '<path d="m9 5 7 7-7 7"/>', up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="m5 12 5 5 9-10"/>', sync: '<path d="M20 11a8 8 0 0 0-14.9-3M4 13a8 8 0 0 0 14.9 3"/><path d="M4 4v4h4M20 20v-4h-4"/>'
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="${n === 'star' && cls.includes('fill') ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
ICON.study = ICON.question;
const TABS = [['home', '홈'], ['study', '학습카드'], ['shelf', '교재'], ['desk', '내 책상']];
ICON.refresh = '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>';
ICON.search = '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>';
ICON.shelf = '<path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="m16 5 3.8-1 2.2 15.5-3.8 1z"/>';
// 화면 → 하단 탭 (여기 없는 화면은 홈)
const TAB_OF = { home: 'home', weak: 'home', study: 'study', cardEdit: 'study', solve: 'study', wrong: 'study', stats: 'study', desk: 'desk', examManage: 'desk', shelf: 'shelf', storeView: 'shelf', bookInfo: 'shelf', driveView: 'shelf', phoneImport: 'shelf', passView: 'desk', couponView: 'desk', priceView: 'desk', helpView: 'desk' };

const UI = {
  view: 'home', p: {}, sheet: null, pick: null, override: null, toastMsg: null, toastAct: null, toastTimer: null, edit: false, wtab: 'wrong', wsub: ALL, retryChange: false,
  go(view, p = {}) {
    // 풀이를 시작한 화면을 기억해 두고, 풀이를 닫으면 그 화면으로 돌아가요 (홈 5분 학습 → 홈, 오답노트 → 오답노트)
    if (view === 'solve' && this.view !== 'solve') this.solveFrom = { view: this.view, p: this.p };
    if (view !== this.view) { this.edit = false; this.sheet = null; }
    this.view = view; this.p = p; this.pick = null; this.override = null; this.subjText = ''; this.subjSelf = null;
    this.render(true);
    if (Fresh.pending && view !== 'solve') setTimeout(() => Fresh.apply(), 0);  // 풀이 중에 받은 새 문제는 풀이가 끝난 뒤 반영
  },
  toast(msg, act = null) {
    this.toastMsg = msg; this.toastAct = act; clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toastMsg = null; this.toastAct = null; this.paintToast(); }, 4000);
    this.render();
  },
  paintToast() {
    const t = $('toast');
    t.hidden = !this.toastMsg;
    t.innerHTML = this.toastMsg ? `${ic('check', 'ok')}<span>${esc(this.toastMsg)}</span>${this.toastAct === 'list-undo' ? '<button data-act="list-undo">되돌리기</button>' : ''}` : '';
  },
  confirm(title, body, ok, fn, danger = true) { this.sheet = { type: 'confirm', title, body, ok, fn, danger }; this.render(); },
  syncLine() {
    const el = document.querySelector('[data-sync]'); if (!el) return;
    const f = Prog.status(), rec = Rec.busy ? '학습 기록 저장 중…' : Rec.error ? '기록 저장 실패' : '';
    const bad = Prog.error || Rec.error, busy = Rec.busy || Prog.saving;
    el.className = 'sync-chip ' + (bad ? 'bad' : busy ? 'busy' : 'ok');
    el.innerHTML = `${ic('sync')}<span>${esc(bad ? (Rec.error ? rec : '위치 저장 실패') : busy ? '저장 중' : LIVE ? '동기화됨' : '미리보기')}</span>`;
    el.title = [f, rec].filter(Boolean).join(' · ');
  },
  render(top) {
    if (window.YG_CLOUD) setTimeout(() => window.YG_CLOUD.profile.afterUi(), 0);  // 풀이·창이 끝나면 기다리던 다른 기기 자료 반영
    const root = $('app'); if (!root) return;
    const de = document.documentElement, pf = Store.prefs;
    de.dataset.theme = pf.theme === 'system' ? '' : pf.theme;
    de.dataset.accent = pf.accent || 'green';     // 테마 색상 (내 책상 > 화면)
    de.dataset.fs = pf.fontSize || 'm';            // 글자 크기 (내 책상 > 화면)
    de.dataset.calm = pf.focusMode ? '1' : '';     // 집중 모드: 광고·배지 숨김
    let html, cta = '', focus = false;
    try {
      if (!Store.ready) html = Store.error ? V.error() : V.loading();
      else {
        const r = (V[this.view] || V.home).call(V);
        html = r.html; cta = r.cta || ''; focus = !!r.focus;
      }
    } catch (e) {
      // 화면 오류가 나도 멈추지 않고 원인을 보여줍니다
      console.error('[열공노트] 화면 오류', e);
      html = V.crash(e); cta = ''; focus = false; this.sheet = null;
    }
    root.className = 'app' + (focus ? ' focus' : cta ? ' has-cta' : '');
    root.innerHTML = html;
    $('cta').innerHTML = cta ? `<div class="cta-in">${cta}</div>` : '';
    $('cta').hidden = !cta; $('cta').classList.toggle('focus', focus);
    const tab = TAB_OF[this.view] || 'home';
    $('tabbar').hidden = focus;
    $('tabbar').innerHTML = TABS.map(([k, l]) => `<button data-act="tab" data-v="${k}" class="${k === tab ? 'on' : ''}" aria-current="${k === tab ? 'page' : 'false'}">${ic(k)}<span>${l}</span></button>`).join('');
    $('sheet').innerHTML = this.sheet ? V.sheet() : '';
    this.paintToast(); this.syncLine();
    if (top) window.scrollTo(0, 0);
  }
};

