/* ── 16. 이용 기간 · 쿠폰함 · 요금제 · 고객센터 (내 책상에서 들어가요) ─────────
   남은 일수 = 지금까지 받은 날짜(가입 체험·쿠폰·초대·광고·요금제)를 겹치지 않게 이어 붙인 기간.
   지금은 이 기기에 저장해요(테스트웹은 시안과 같은 예시 데이터). 서버 쿠폰 장부가 생기면 Pass.load/save만 바꾸면 돼요. */
Object.assign(ICON, {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  ticket: '<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z"/><path d="M10 7v10" stroke-dasharray="2 2"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1s6 1 6 1 6 2 6-1-4-3-6 1"/>',
  ad: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 15l2-6 2 6M7.7 13h2.6M14 9v6h1.5a2.5 2.5 0 0 0 0-6z"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01"/>',
});

const dk = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dPlus = (key, n) => { const d = new Date(key + 'T00:00:00'); d.setDate(d.getDate() + n); return dk(d); };
const dDiff = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5);
const md = key => key ? +key.slice(5, 7) + '/' + +key.slice(8) : '';

const PASS_KEY = 'yeolgong-pass-v1';
const DEMO_CODES = { WELCOME3: { title: '환영 이용권', kind: '이벤트 쿠폰', days: 3, valid: 60 } };  // 테스트웹에서 등록해 볼 수 있는 코드
const Pass = {
  INVITE_DAYS: 7, INVITE_MAX: 5, INVITE_WINDOW: 7, AD_DAYS: 1,
  get d() { return this._d || (this._d = load(PASS_KEY, null) || this.fresh()); },
  fresh() {
    const t = dk(new Date());
    if (LIVE) return { joined: t, code: this.newCode(), rewards: 0, ledger: [], coupons: [], ad: {} };
    // 테스트웹: 시안(12/17 기준)과 같은 상태 · 13일 남음, 쓸 수 있는 쿠폰 2장
    const j = dPlus(t, -2), d = {
      joined: j, code: 'YG-K7M2Q', rewards: 2, ad: {},
      ledger: [{ at: j, title: '가입 · 무료 체험', sub: '첫 구글 로그인', days: 7 }, { at: j, title: '광고 보상 이용권', sub: '광고 이벤트', days: 1 },
        { at: dPlus(t, -1), title: '친구 초대 이용권', sub: '초대 코드 등록 즉시 적용', days: 7 }],
      coupons: [
        { id: 'c1', title: '시험 시즌 이용권', kind: '이벤트 쿠폰', days: 14, reg: dPlus(t, -7), until: '2027-01-31' },
        { id: 'c2', title: '제휴 학원 체험권', kind: '제휴 쿠폰', days: 3, reg: dPlus(t, -3), until: '2027-02-28' },
        { id: 'c3', title: '친구 초대 이용권', kind: '초대 코드 YG-A3F9K', days: 7, reg: dPlus(t, -1), used: dPlus(t, -1), instant: true, code: 'YG-A3F9K' },
        { id: 'c4', title: '광고 보상 이용권', kind: '광고 이벤트', days: 1, reg: j, used: j }]
    };
    store(PASS_KEY, d); return d;
  },
  save() { store(PASS_KEY, this.d); },
  newCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = 'YG-'; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; },
  // 받은 날짜를 차례로 이어 붙여 끝나는 날 계산 (기간이 비어 있던 날은 건너뜀)
  end(ledger = this.d.ledger) {
    let end = null;
    [...ledger].sort((a, b) => a.at < b.at ? -1 : 1).forEach(e => { const s = end && end > e.at ? end : e.at; end = dPlus(s, e.days); });
    return end;
  },
  left() { const e = this.end(), t = dk(new Date()); return e && e > t ? dDiff(e, t) : 0; },
  total() { const e = this.end(), t = dk(new Date()); if (!e || e <= t) return 0; const first = [...this.d.ledger].sort((a, b) => a.at < b.at ? -1 : 1).find(x => dPlus(x.at, 0) <= t); return Math.max(1, dDiff(e, first ? first.at : t)); },
  usable() { const t = dk(new Date()); return this.d.coupons.filter(c => !c.used && (!c.until || c.until >= t)); },
  inviteUntil() { return dPlus(this.d.joined, this.INVITE_WINDOW); },
  add(title, sub, days) { this.d.ledger.push({ at: dk(new Date()), title, sub, days }); },
  use(id) {
    const c = this.d.coupons.find(x => x.id === id); if (!c || c.used) return;
    const before = this.end() || dk(new Date()); c.used = dk(new Date());
    this.add(c.title, `쿠폰 사용 · ${md(before > c.used ? before : c.used)} → ${md(dPlus(before > c.used ? before : c.used, c.days))}`, c.days); this.save();
  },
  register(raw) {
    const code = String(raw || '').trim().toUpperCase().replace(/\s+/g, ''), t = dk(new Date()), d = this.d;
    if (!code) return '코드를 적어 주세요';
    if (d.coupons.some(c => c.code === code)) return '이미 등록한 코드예요';
    if (/^YG-[A-Z0-9]{5}$/.test(code)) {
      if (code === d.code) return '내 초대 코드는 친구에게 보내 주세요';
      if (d.coupons.some(c => c.instant)) return '친구 초대 코드는 한 번만 등록할 수 있어요';
      if (t > this.inviteUntil()) return '초대 코드는 가입 후 7일 안에만 등록할 수 있어요';
      d.coupons.push({ id: 'c' + Date.now(), title: '친구 초대 이용권', kind: '초대 코드 ' + code, days: this.INVITE_DAYS, reg: t, used: t, instant: true, code });
      this.add('친구 초대 이용권', '초대 코드 등록 즉시 적용', this.INVITE_DAYS); this.save(); return null;
    }
    const k = DEMO_CODES[code]; if (!k || LIVE) return '없는 쿠폰 코드예요. 다시 확인해 주세요';
    d.coupons.push({ id: 'c' + Date.now(), title: k.title, kind: k.kind, days: k.days, reg: t, until: dPlus(t, k.valid), code }); this.save(); return null;
  },
  loggedIn() { const app = window.YG_APP; return !LIVE || !!(app && app.mode && app.mode() === 'cloud'); },
};
Object.defineProperty(Plan, 'plus', { get: () => !!load('yeolgong-plus', false) || (Pass.loggedIn() && Pass.left() > 0) });

/* 내 책상 계정 칸: 남은 일수 + [이용 기간][쿠폰함][요금제] + 친구 초대 한 줄 */
const Account = {
  box() {
    if (!Pass.loggedIn()) return `<div class="pass-box"><b>로그인하면 쿠폰·친구 초대를 쓸 수 있어요</b><p class="caption tert" style="margin:4px 0 10px">첫 구글 로그인 때 플러스 7일 무료 체험을 드려요</p>
      <div class="pass-acts">${this.acts()}</div></div>`;
    const left = Pass.left(), end = Pass.end(), tot = Pass.total(), n = Pass.usable().length;
    return `<div class="pass-box"><div class="pass-head"><b><em>${left}일</em> 남았어요</b><span class="caption tert">${left ? end + '까지' : '무료(광고) 이용 중'}</span></div>
      ${V.bar(tot ? left * 100 / tot : 0)}<p class="caption tert" style="margin:6px 0 10px">쿠폰을 쓰면 남은 기간 뒤에 날짜가 이어 붙어요</p>
      <div class="pass-acts">${this.acts(n)}</div></div>
      ${this.invite()}`;
  },
  /* 친구 초대 칸: 코드 + [공유](카톡 등 공유 시트, 주) + [텍스트 복사](문자로 보낼 사람용) */
  invite: (card = '') => `<div class="${card}invite-box"><div class="inv-head">${ic('gift', 'brand')}<span class="inv-t"><b>친구 초대 코드 ${esc(Pass.d.code)}</b><span class="caption tert">새로 가입한 친구 +${Pass.INVITE_DAYS}일 · 내 보상 ${Pass.d.rewards}/${Pass.INVITE_MAX}명</span></span></div>
    <div class="invite-acts"><button class="btn share" data-act="invite-share">${ic('share')}카톡 공유</button><button class="btn copy" data-act="invite-copy">${ic('copy')}텍스트 복사</button></div></div>`,
  inviteText() {
    const url = (window.YG_CONFIG || {}).appUrl || (LIVE ? '' : '(앱 다운로드 주소 자리 · 출시 후 채워요)');
    return `열공노트에서 같이 공부해요!\n${url ? `앱 받기: ${url}\n` : ''}가입하고 7일 안에 초대 코드 ${Pass.d.code} 를 넣으면 플러스 7일을 받아요.`;
  },
  acts: (n = 0) => `<button data-act="go" data-v="passView">${ic('clock')}<span>이용 기간</span></button><button data-act="go" data-v="couponView">${ic('ticket')}<span>쿠폰함${n ? ` <i class="cnt">${n}</i>` : ''}</span></button><button data-act="go" data-v="priceView">${ic('card')}<span>요금제</span></button>`,
  adRow: () => `<div class="card ad-event calm-hide"><span class="ico-box ad">${ic('ad')}</span><span class="grow"><span class="ev-tag">제휴 이벤트</span><b>광고 보고 1일 받기</b><span class="caption tert">30초 광고 · 하루 1번 · 오늘 0/1</span></span><button class="btn get" data-act="ad-reward">받기</button></div>`,
};

V.passView = function () {
  const left = Pass.left(), end = Pass.end(), tot = Pass.total(), n = Pass.usable();
  const rows = [...Pass.d.ledger].reverse();
  return { html: `${this.top('이용 기간', { back: 'go-desk', sync: false })}
    <section class="pass-hero"><span class="caption">열공노트 플러스</span><b><em>${left}일</em> 남았어요</b>${V.bar(tot ? left * 100 / tot : 0)}
      <span class="caption">${left ? end + '까지' : '지금은 무료(광고) 이용 중'}<span>끝나면 무료(광고)로 바뀌어요</span></span></section>
    <section class="section"><h3>일수 늘리기</h3><div class="group">
      <button class="row" data-act="go" data-v="couponView"><span class="ico-box">${ic('ticket')}</span><span class="grow"><b>쿠폰 등록 · 사용</b><span class="caption tert">쓸 수 있는 쿠폰 ${n.length}장${n.length ? ` (${n.reduce((a, c) => a + c.days, 0)}일)` : ''}</span></span><span class="brand-t">쿠폰함 ${ic('chev')}</span></button>
      <button class="row" data-act="invite-share"><span class="ico-box">${ic('gift')}</span><span class="grow"><b>친구 초대</b><span class="caption tert">친구가 가입하고 내 코드 등록 · ${Pass.d.rewards}/${Pass.INVITE_MAX}명</span></span><span class="brand-t">+${Pass.INVITE_DAYS}일</span></button>
      <button class="row calm-hide" data-act="ad-reward"><span class="ico-box ad">${ic('ad')}</span><span class="grow"><b>광고 보고 받기</b><span class="caption tert">하루 1번 · 오늘 0/1</span></span><span class="warn-t">+1일</span></button>
      <button class="row" data-act="go" data-v="priceView"><span class="ico-box">${ic('card')}</span><span class="grow"><b>요금제로 늘리기</b><span class="caption tert">1개월 2,900원부터</span></span><span class="brand-t">요금제 ${ic('chev')}</span></button></div></section>
    <section class="section"><h3>기간 내역</h3><div class="group">${rows.length ? rows.map(e => `<div class="row"><span class="caption tert" style="width:40px">${md(e.at)}</span><span class="grow"><b>${esc(e.title)}</b><span class="caption tert">${esc(e.sub || '')}</span></span><b class="brand-t">+${e.days}일</b></div>`).join('')
      : '<div class="row"><span class="muted body-s">아직 받은 기간이 없어요</span></div>'}</div></section>` };
};

V.couponView = function () {
  const t = dk(new Date()), all = Pass.d.coupons, ok = Pass.usable(), rest = all.filter(c => !ok.includes(c));
  const inv = t <= Pass.inviteUntil() && !all.some(c => c.instant);
  const tk = c => { const on = ok.includes(c); return `<div class="cp ${on ? '' : 'off'}"><div class="cp-days"><b>${c.days}일</b><span>플러스</span></div><div class="grow"><b>${esc(c.title)}</b>
    <span class="caption tert">${esc(c.kind)} · ${md(c.reg)} 등록</span><span class="caption tert">${c.instant ? md(c.used) + ' 등록 즉시 적용' : c.used ? md(c.used) + ' 사용' : c.until + '까지 사용'}</span></div>
    ${on ? `<button class="btn primary sm" data-act="coupon-use" data-v="${c.id}">사용하기</button>` : `<span class="chip">${c.instant ? '바로 적용됨' : c.used ? '사용 완료' : '기간 지남'}</span>`}</div>`; };
  return { html: `${this.top('쿠폰함', { back: 'go-desk', sync: false, right: `<button class="chip on" data-act="go" data-v="passView">플러스 ${Pass.left()}일 남음 ›</button>` })}
    <section class="card"><h3 class="title-s">쿠폰 등록</h3><div class="cp-reg"><input class="input" id="cp-code" placeholder="쿠폰 · 할인 · 초대 코드" autocomplete="off" autocapitalize="characters"><button class="btn primary" data-act="coupon-reg">등록</button></div>
      <p class="caption tert">등록한 쿠폰은 아래 목록에 담겨요. <b>사용하기</b>를 눌러야 적용돼요.<br>친구 초대 코드는 등록하면 바로 적용돼요.</p>
      ${inv ? `<p class="caption bad-t">초대 코드 등록 기한: 가입 후 7일 · ${md(Pass.inviteUntil())}까지 (D-${dDiff(Pass.inviteUntil(), t)})</p>` : ''}
      ${LIVE ? '' : '<p class="caption tert">테스트웹: <b>WELCOME3</b> 또는 아무 초대 코드(예: YG-AB12C)를 넣어 볼 수 있어요</p>'}</section>
    ${Account.adRow()}
    <div class="sec-head"><h3>내 쿠폰 <em>${ok.length}</em></h3><span class="caption tert">사용 가능한 쿠폰 먼저</span></div>
    ${all.length ? [...ok, ...rest.reverse()].map(tk).join('') : '<div class="card state"><b>쿠폰이 없어요</b></div>'}
    ${Account.invite('card ')}` };
};

// 요금제: 가격은 제안안(미확정). 결제는 아직 연결 전
const PRICES = [[1, 2900], [3, 6900], [6, 9900, '추천 · 시험 한 번 준비'], [12, 14900]];
V.priceView = function () {
  const sel = UI.price ?? 2, f = [['열공노트 교재', 1, 1], ['휴대폰 파일 교재', 1, 1], ['내 드라이브 교재·기록', 0, 1], ['PC·여러 기기 이어하기', 0, 1], ['교재 자동 업데이트', '직접 불러오기', '자동'], ['광고', '배너·세트 사이', 0]];
  const cell = v => v === 1 ? `<span class="good-t">${ic('check')}</span>` : v === 0 ? '<span class="tert">—</span>' : `<span class="caption">${v}</span>`;
  return { html: `${this.top('열공노트 플러스', { back: 'go-desk', sync: false })}
    <h2 class="title-l" style="margin:4px 0">광고 없이,<br>어느 기기에서나 이어서 공부</h2><p class="caption tert">구글 계정으로 로그인하면 내 드라이브에 학습 기록이 저장돼요</p>
    <section class="card price-tbl"><div class="pt-row head"><span></span><span>무료</span><span class="brand-t">플러스</span></div>${f.map(([n, a, b]) => `<div class="pt-row"><span>${n}</span>${cell(a)}${cell(b)}</div>`).join('')}</section>
    <div class="sec-head"><h3>기간 선택</h3><span class="caption tert">언제든 해지 가능</span></div>
    ${PRICES.map(([m, w, tag], i) => `<button class="pick-row price ${sel === i ? 'on' : ''}" data-act="price-pick" data-v="${i}"><span class="radio"></span><span class="grow"><b>${m}개월 ${tag ? `<span class="chip on">${tag}</span>` : ''}</b><span class="caption tert">월 ${Math.round(w / m).toLocaleString()}원</span></span>
      <span class="r"><b>${w.toLocaleString()}원</b>${i ? `<span class="caption bad-t">${Math.round((1 - w / m / PRICES[0][1]) * 100)}% 할인</span>` : ''}</span></button>`).join('')}
    <p class="note">가격은 제안안이에요(미확정). 결제는 아직 연결 전이에요.</p>`,
    cta: `<button class="btn primary l" data-act="price-buy">7일 무료로 시작하기</button>` };
};

/* 고객센터: 이용안내 · 자주하는 질문 · 1:1 문의 · 문제 오류신고 */
const HELP_KEY = 'yeolgong-help-v1';
const Help = {
  GUIDE: [['시험 고르기', '처음 열면 준비하는 시험을 골라요. 내 책상 > 시험 관리에서 언제든 더하거나 지울 수 있어요.'],
    ['학습카드 만들기', '학습카드는 "어떤 교재를, 어떤 순서로" 풀지 정한 묶음이에요. 학습카드 탭에서 + 를 눌러 만들어요.'],
    ['이어서 학습', '홈의 이어서 학습은 마지막으로 공부한 학습카드를 그 자리부터 열어요.'],
    ['벼락치기 10문제', '틀린 유형부터 유형마다 1문제씩 10문제를 풀어요. 맞힌 유형은 뒤로, 틀린 유형은 다른 문제로 다시 나와요.'],
    ['5분 취약유형 이론학습', '핵심이론이 있는 교재에서 약한 유형의 핵심이론을 하나씩 읽어요. 닫았다 열면 다음 유형부터 이어져요.'],
    ['교재 추가', '내 책상 > 교재 관리에서 열공노트 교재, 구글 시트, 휴대폰 파일(엑셀·CSV)로 넣을 수 있어요.']],
  FAQ: [['학습 기록은 어디에 저장되나요?', '무료는 이 기기에, 플러스(구글 로그인)는 내 구글 드라이브에 저장돼서 다른 기기에서도 이어서 공부할 수 있어요.'],
    ['쿠폰은 어떻게 쓰나요?', '내 책상 > 쿠폰함에서 코드를 등록한 뒤 사용하기를 누르면 남은 기간 뒤에 날짜가 이어 붙어요.'],
    ['친구 초대 코드는 언제까지 넣을 수 있나요?', '가입 후 7일 안에 한 번만 넣을 수 있어요. 넣으면 바로 7일이 더해져요.'],
    ['교재 기록만 지우고 싶어요', '내 책상 > 기록 > 교재별 초기화에서 교재를 고르면 그 교재의 회독·정답·오답 기록만 지워요.'],
    ['글자가 너무 작아요', '내 책상 > 화면 > 글자 크기에서 크게·아주 크게를 골라 보세요.'],
    ['플러스 기간이 끝나면 기록이 사라지나요?', '아니요. 무료(광고)로 바뀔 뿐 학습 기록은 그대로 남아요.']],
  NOTE_KINDS: ['내용 오류', '빠진 내용', '오타·표현', '유형 분류 오류', '기타'],
  KINDS: ['이용 방법', '결제·쿠폰', '오류·버그', '제안', '기타'],
  get list() { return load(HELP_KEY, []); },
  add(item) { const l = this.list, e = { id: 'R' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...item, at: new Date().toISOString().slice(0, 16).replace('T', ' ') }; l.unshift(e); store(HELP_KEY, l.slice(0, 50)); return e; },
  // V4.14.9 오류신고는 서버(DB 시트 '오류신고' 탭)로 보내요. 못 보내면 기기에 두었다가 앱을 열 때·다음 신고 때 다시 보내요
  device() { let d = load('yeolgong-device-id', ''); if (!d) { d = 'D' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); store('yeolgong-device-id', d); } return d; },
  async flush() {
    if (!LIVE || this.busy) return; this.busy = true;
    try { for (const e of this.list.filter(x => x.type === 'report' && x.send && !x.sent)) {
      try { await Api.call('reportErrorV4', { ...e.send, id: e.id, kind: e.kind, text: e.text, device: this.device(), account: window.YG_CLOUD?.email?.() || '', app: CFG.version }); }
      catch (err) { break; }
      const l = this.list, x = l.find(y => y.id === e.id); if (x) { x.sent = true; delete x.send; store(HELP_KEY, l); }
    }
    // 관리자가 '유효'로 판정하고 보상일수를 적은 신고 → 쿠폰함에 이용권으로 (사용하기를 눌러야 적용)
    if (this.list.some(x => x.type === 'report' && x.sent)) try {
      const r = JSON.parse(await Api.call('claimReportRewardsV4', this.device(), window.YG_CLOUD?.email?.() || '')), t = dk(new Date());
      (r.rewards || []).forEach(w => { if (!Pass.d.coupons.some(c => c.id === 'rep-' + w.id)) Pass.d.coupons.push({ id: 'rep-' + w.id, title: '오류신고 보상 이용권', kind: '오류신고 · ' + (w.book || '교재'), days: w.days, reg: t }); });
      if ((r.rewards || []).length) { Pass.save(); UI.toast(`오류신고 보상 이용권 ${r.rewards.length}장이 쿠폰함에 들어왔어요`); }
    } catch (e) {}
    } finally { this.busy = false; }
  },
  // 신고 대상 정보 (교재 이름·문제/유형·앞부분) — 서버 시트에서 교재별로 모으는 데 써요
  target(p) {
    const bookOf = id => (id && Shelf.book(id)?.title) || (id === BUILTIN_BOOK ? BUILTIN_TITLE : '');
    if (p.typeKey) { const g = Weak.list(Weak.scope(UI.reportWeak?.card)).find(x => x.key === p.typeKey), q0 = g?.qs[0];
      return { target: 'note', book: bookOf(q0?.bookId), ref: p.typeKey, snippet: String(p.note || '').replace(/\*\*/g, '').slice(0, 120) }; }
    const q = p.qid ? (Store.byId?.get?.(p.qid) || Store.all.find(x => x.id === p.qid)) : null;
    return { target: 'question', book: bookOf(q?.bookId) || (q ? q.subject : ''), ref: q ? q.id : ($('help-q')?.value || ''), snippet: q ? String(q.question).slice(0, 120) : '' };
  },
};
V.helpView = function () {
  const p = UI.p || {}, page = p.page || '';
  const row = (k, t, d, i) => `<button class="row" data-act="help-page" data-v="${k}"><span class="ico-box">${ic(i)}</span><span class="grow"><b>${t}</b><span class="caption tert">${d}</span></span>${ic('chev', 'tert')}</button>`;
  const back = p.fromSolve ? 'help-back-solve' : p.fromWeak ? 'help-back-weak' : page ? 'help-home' : 'go-desk', title = { '': '고객센터', guide: '열공노트 이용안내', faq: '자주하는 질문', ask: '1:1 문의', report: p.typeKey ? '핵심이론 오류신고' : '문제 오류신고' }[page];
  let body = '', cta = '';
  if (!page) {
    const mine = Help.list;
    body = `<section class="section"><div class="group">${row('guide', '열공노트 이용안내', '처음 쓰는 분을 위한 기능 안내', 'book')}${row('faq', '자주하는 질문', '기록·쿠폰·교재·화면', 'help')}
      ${row('ask', '1:1 문의', '궁금한 점이나 불편한 점을 보내 주세요', 'question')}${row('report', '문제 오류신고', '정답·해설·보기 오류를 알려 주세요', 'wrong')}</div></section>
      ${mine.length ? `<section class="section"><h3>내 문의 내역</h3><div class="group">${mine.map(m => `<div class="row"><span class="grow"><b>${esc(m.type === 'report' ? (String(m.q || '').startsWith('핵심이론') ? '핵심이론 오류신고' : '문제 오류신고') : '1:1 문의 · ' + m.kind)}</b><span class="caption tert">${esc(m.at)}${LIVE && m.type === 'report' ? (m.sent ? ' · 접수됨' : ' · 보내는 중') : ''} · ${esc((m.text || '').slice(0, 40))}</span></span><span class="chip">${LIVE ? '접수' : '테스트'}</span></div>`).join('')}</div></section>` : ''}`;
  } else if (page === 'guide') {
    body = Help.GUIDE.map(([t, d], i) => `<section class="card guide-step"><span class="num">${i + 1}</span><span class="grow"><b>${t}</b><p class="body-s muted">${d}</p></span></section>`).join('');
  } else if (page === 'faq') {
    body = `<div class="group faq">${Help.FAQ.map(([q, a]) => `<details class="row"><summary><b>Q.</b> ${q}</summary><p class="body-s muted">${a}</p></details>`).join('')}</div>
      <p class="note">찾는 답이 없으면 <button class="link" data-act="help-page" data-v="ask">1:1 문의</button>를 보내 주세요.</p>`;
  } else if (page === 'ask') {
    body = `<label class="label">문의 종류</label><div class="chips">${Help.KINDS.map(k => `<button class="chip ${(UI.helpKind || Help.KINDS[0]) === k ? 'on dark' : ''}" data-act="help-kind" data-v="${k}">${k}</button>`).join('')}</div>
      <label class="label" style="margin-top:14px">내용</label><textarea class="input" id="help-text" rows="7" placeholder="어떤 화면에서 무엇을 하다가 어떻게 됐는지 적어 주시면 빨리 도와드릴 수 있어요"></textarea>
      <label class="label" style="margin-top:14px">답변 받을 이메일 <span class="caption tert">(선택)</span></label><input class="input" id="help-mail" type="email" placeholder="로그인했다면 비워 두셔도 돼요">`;
    cta = `<button class="btn primary l" data-act="help-send" data-v="ask">문의 보내기</button>`;
  } else if (page === 'report' && p.typeKey) {
    // 이론학습 핵심이론 오류신고: 문제 신고와 같은 화면 구성 (신고 대상 카드 → 오류 종류 → 자세한 내용)
    const note = String(p.note || '').replace(/\*\*/g, '').replace(/\s+/g, ' ');
    body = `<section class="card"><span class="caption tert">신고할 핵심이론</span><b style="display:block;margin-top:4px">${esc(p.typeLabel || '')}</b><p class="body-s muted">${esc(note.slice(0, 80))}${note.length > 80 ? '…' : ''}</p></section>
      <label class="label" style="margin-top:14px">어떤 오류인가요?</label><div class="chips">${Help.NOTE_KINDS.map(k => `<button class="chip ${(UI.helpKind || Help.NOTE_KINDS[0]) === k ? 'on dark' : ''}" data-act="help-kind" data-v="${k}">${k}</button>`).join('')}</div>
      <label class="label" style="margin-top:14px">자세한 내용</label><textarea class="input" id="help-text" rows="5" placeholder="틀린 부분과 맞다고 생각하는 내용, 근거(법 조항·교재 쪽수)를 적어 주시면 확인이 빨라요"></textarea>`;
    cta = `<button class="btn primary l" data-act="help-send" data-v="report">오류 신고하기</button>`;
  } else if (page === 'report') {
    const q = Store.byId?.get?.(p.qid) || (p.qid ? Store.all.find(x => x.id === p.qid) : null);
    body = `${q ? `<section class="card"><span class="caption tert">신고할 문제</span><b style="display:block;margin-top:4px">${esc([q.subject, q.year && q.year + '년', q.number && q.number + '번'].filter(Boolean).join(' · '))}</b><p class="body-s muted">${esc(String(q.question).slice(0, 80))}</p></section>`
      : `<label class="label">문제 (교재·연도·번호 또는 문제 앞부분)</label><input class="input" id="help-q" placeholder="예: 보험업법 2024년 12번">`}
      <label class="label" style="margin-top:14px">어떤 오류인가요?</label><div class="chips">${['정답 오류', '해설 오류', '보기·문제 오타', '이미지·표 깨짐', '기타'].map(k => `<button class="chip ${(UI.helpKind || '정답 오류') === k ? 'on dark' : ''}" data-act="help-kind" data-v="${k}">${k}</button>`).join('')}</div>
      <label class="label" style="margin-top:14px">자세한 내용</label><textarea class="input" id="help-text" rows="5" placeholder="맞다고 생각하는 답과 근거(법 조항·교재 쪽수)를 적어 주시면 확인이 빨라요"></textarea>`;
    cta = `<button class="btn primary l" data-act="help-send" data-v="report">오류 신고하기</button>`;
  }
  return { html: `${this.top(title, { back, sync: false })}${body}${!LIVE && (page === 'ask' || page === 'report') ? '<p class="note">테스트웹에서는 실제로 보내지지 않고 이 브라우저의 내 문의 내역에만 남아요.</p>' : ''}`, cta };
};

Object.assign(ACT, {
  'coupon-use': v => {
    const c = Pass.d.coupons.find(x => x.id === v); if (!c) return;
    const t = dk(new Date()), from = Pass.end() && Pass.end() > t ? Pass.end() : t, to = dPlus(from, c.days);
    UI.sheet = { type: 'couponUse', id: v, from, to, t };
  },
  'coupon-use-ok': () => { const s = UI.sheet; Pass.use(s.id); UI.sheet = null; UI.toast(`플러스 ${Pass.d.coupons.find(c => c.id === s.id)?.days}일이 더해졌어요 · ${s.to}까지`); },
  'coupon-reg': () => { const err = Pass.register($('cp-code')?.value); UI.toast(err || '쿠폰을 등록했어요'); },
  'invite-share': async () => {
    const text = Account.inviteText(), C = window.Capacitor;
    // 앱: 휴대폰 기본 공유 창 (카톡 채팅방 바로가기 + 앱 목록) → 고른 채팅방·앱으로 바로 보내요
    if (C?.isNativePlatform?.()) {
      try { const S = C.Plugins?.AppShare || C.registerPlugin?.('AppShare'); if (S && (await S.share({ text, title: '친구 초대' })).ok) return; } catch (e) {}
      try { const Sh = C.Plugins?.Share; if (Sh) { await Sh.share({ text, dialogTitle: '친구 초대' }); return; } } catch (e) { if (!/cancel/i.test(e?.message || '')) UI.toast('공유 창을 열지 못했어요'); return; }
    }
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { return; }
    ACT['invite-copy']();
  },
  'invite-copy': async () => {
    const text = Account.inviteText();
    try { await navigator.clipboard.writeText(text); UI.toast('초대 문구를 복사했어요. 문자에 붙여 넣어 보내세요'); }
    catch (e) { UI.toast('초대 코드 ' + Pass.d.code); }
  },
  'ad-reward': () => UI.toast('광고는 제휴사가 생기면 열려요. 지금은 자리만 있어요'),
  'price-pick': v => { UI.price = +v; },
  'price-buy': () => UI.toast('결제는 아직 연결 전이에요. 쿠폰함에서 쿠폰으로 기간을 늘릴 수 있어요'),
  'help-open': () => { (UI.backOf || (UI.backOf = {})).helpView = UI.view; UI.helpKind = null; UI.go('helpView', {}); },
  'help-page': v => { UI.helpKind = null; UI.p = { ...(UI.p || {}), page: v }; },
  'help-home': () => { UI.p = {}; },
  'help-kind': v => { UI.helpKind = v; },
  'help-send': v => {
    const text = ($('help-text')?.value || '').trim(); if (!text) { UI.toast('내용을 적어 주세요'); return; }
    const tk = v === 'report' && UI.p?.typeKey;
    Help.add({ type: v, kind: UI.helpKind || (tk ? Help.NOTE_KINDS[0] : v === 'report' ? '정답 오류' : Help.KINDS[0]), text, q: tk ? '핵심이론: ' + UI.p.typeKey : UI.p?.qid || $('help-q')?.value || '', mail: $('help-mail')?.value || '', ...(v === 'report' ? { send: Help.target(UI.p || {}), sent: false } : {}) });
    if (v === 'report') Help.flush();
    UI.helpKind = null; UI.toast(v === 'report' ? '오류 신고를 접수했어요. 확인 후 맞으면 무료 이용 기간으로 보답할게요' : '문의를 보냈어요');
    if (UI.p?.fromSolve) ACT['help-back-solve'](); else if (UI.p?.fromWeak) ACT['help-back-weak'](); else UI.p = {};
  },
  // 풀이 화면의 [오류 신고] → 신고 화면 → 뒤로/보내기 하면 풀던 문제로 돌아가요
  'report-q': v => { UI.reportFrom = UI.solveFrom; UI.helpKind = null; UI.go('helpView', { page: 'report', qid: v, fromSolve: true }); },
  'report-type': v => {
    const sc = Weak.scope(UI.p.card), g = Weak.list(sc).find(x => x.key === v); if (!g) return;
    UI.reportWeak = { ...UI.p }; UI.helpKind = null;
    UI.go('helpView', { page: 'report', typeKey: v, typeLabel: g.label, note: Weak.notes(g)[0] || '', fromWeak: true });
  },
  'help-back-weak': () => UI.go('weak', UI.reportWeak || {}),
  'help-back-solve': () => { const f = UI.reportFrom; UI.go('solve'); if (f) UI.solveFrom = f; },
});
NO_RENDER.add('help-open'); NO_RENDER.add('report-q'); NO_RENDER.add('help-back-solve'); NO_RENDER.add('report-type'); NO_RENDER.add('help-back-weak');
SHEETS.couponUse = () => {
  const s = UI.sheet, c = Pass.d.coupons.find(x => x.id === s.id), now = Math.max(0, dDiff(s.from, s.t)), after = dDiff(s.to, s.t);
  return `<div class="sheet-head"><h2 class="title-m">${esc(c.title)}을 쓸까요?</h2><p class="caption tert">플러스 <b class="brand-t">${c.days}일</b>이 남은 기간 뒤에 이어 붙어요</p></div>
    <div class="sheet-body"><div class="cp-cmp"><div><span class="caption tert">지금</span><b>${now}일</b><span class="caption">${now ? s.from + '까지' : '무료 이용 중'}</span></div><span class="brand-t">+${c.days}일 →</span>
      <div class="on"><span class="caption tert">사용 후</span><b>${after}일</b><span class="caption">${s.to}까지</span></div></div>
      <p class="warn-box">사용한 쿠폰은 되돌릴 수 없어요. 쿠폰 유효기간(${c.until || '-'})과 상관없이 ${c.days}일 모두 받아요.</p></div>
    <div class="sheet-foot"><button class="btn secondary" data-act="sheet-close">취소</button><button class="btn primary l" data-act="coupon-use-ok" style="flex:2">${c.days}일 사용하기</button></div>`;
};
