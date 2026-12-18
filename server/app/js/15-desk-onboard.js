/* ── 15. 내 책상 ─────────────────────────────────────────────────
   계정 / 학습 관리(시험 관리·교재 관리) / 화면(테마·글자 크기·일반/집중 모드) / 기록(교재별 초기화·동기화) / 앱 정보 */
const ACCENTS = [['green', '녹색'], ['purple', '보라'], ['blue', '파랑'], ['pink', '분홍'], ['orange', '주황']];  // 기본 녹색
const Admin = { is: () => !LIVE || !!load('yg-app-owner-key', '') };  // 테스트웹·관리자 서버 연결 기기만
V.desk = function () {
  const pf = Store.prefs, app = window.YG_APP, books = Shelf.data.books;
  const seg = (act, cur, items) => `<div class="seg mini">${items.map(([k, l]) => `<button data-act="${act}" data-v="${k}" class="${cur === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  return { html: `${this.top('내 책상')}
    <section class="section"><h3>계정</h3><div class="group">
      <div class="row"><span class="avatar sm">${ic('desk')}</span><span class="grow"><b>나의 학습 공간</b><span class="caption tert">${app ? (app.mode() === 'cloud' ? '구글 로그인 · 내 드라이브에 저장' : '로그인 전 · 이 기기에 저장') : '테스트웹 · 예시 계정'}</span></span><span class="chip ${Plan.plus ? 'on' : ''}">${Plan.plus ? '플러스' : '무료'}</span></div>
      ${Account.box()}
      ${app ? `<button class="row" data-act="account"><span>${app.mode() === 'cloud' ? '로그아웃' : '구글 로그인'}</span>${ic('chev', 'tert')}</button>` : ''}</div></section>
    <section class="section"><h3>학습 관리</h3><div class="group">
      <button class="row" data-act="go" data-v="examManage"><span>시험 관리</span><span class="muted body-s">시험 ${Shelf.data.exams.length}개 · D-day ${ic('chev', 'tert')}</span></button></div></section>
    <section class="section"><h3>화면</h3><div class="group">
      <div class="row"><span>테마</span>${seg('theme', pf.theme, [['system', '자동'], ['light', '라이트'], ['dark', '다크']])}</div>
      <div class="row"><span>테마 색상</span><span class="accents">${ACCENTS.map(([k, l]) => `<button class="acc ${(pf.accent || 'green') === k ? 'on' : ''}" data-act="accent" data-v="${k}" data-accent-dot="${k}" aria-label="${l}" title="${l}"></button>`).join('')}</span></div>
      <div class="row"><span>글자 크기</span>${seg('font-size', pf.fontSize || 'm', [['s', '작게'], ['m', '보통'], ['l', '크게'], ['xl', '최대']])}</div>
      <div class="row"><span class="grow"><span>화면 모드</span><span class="caption tert">집중 모드는 광고·배지를 숨겨요</span></span>${seg('focus-mode', pf.focusMode ? 'on' : 'off', [['off', '일반'], ['on', '집중']])}</div></div></section>
    <section class="section"><h3>기록</h3><div class="group">
      <div class="row"><span>교재별 초기화</span><select class="input sm" style="width:auto;max-width:55%" data-act-change="reset-book"><option value="">교재 선택</option>${books.map(b => `<option value="${esc(b.id)}">${esc(b.title)}</option>`).join('')}</select></div>
      <div class="row"><span>학습 기록</span><span class="body-s muted">${Rec.busy ? '저장 중…' : Rec.error ? '저장 실패 · 다시 시도해 주세요' : LIVE ? (app && app.pending() ? `보낼 기록 ${app.pending()}개` : '동기화됨') : '미리보기 · 이 브라우저'}</span></div>
      <div class="row"><span>학습 위치·카드</span><span class="body-s muted">${esc(Prog.status())}</span></div>
      ${Admin.is() ? `<button class="row" data-act="reset-everything"><span class="bad-t">전체 초기화 <span class="caption tert">관리자</span></span><span class="caption tert">시험·교재·카드·기록 모두</span></button>` : ''}</div>
      <p class="note">교재별 초기화는 그 교재 문제의 회독·정답·오답 기록만 지워요. 중요문제 표시와 학습카드는 남아요.</p></section>
    <section class="section"><h3>앱 정보</h3><div class="group"><button class="row" data-act="help-open"><span class="grow"><b>고객센터</b><span class="caption tert">이용안내 · 자주하는 질문 · 1:1 문의 · 문제 오류신고</span></span>${ic('chev', 'tert')}</button><div class="row"><span>버전</span><span class="muted">${CFG.version} · 문제 ${Store.all.length}개 ${LIVE ? '' : '<span class="label-test">미리보기</span>'}</span></div></div></section>
    <p class="note" style="text-align:center;margin:24px 0">교재 수록 당시 기출 및 해설 기준 · 최신 법령 별도 확인 필요 · 개인 학습용</p>` };
};

/* ── 첫 실행 안내: ① 시험 고르기 → ② 학습카드 추가 → ③ 교재 추가 ──
   처음 쓰는 사람(카드·기록 없음)에게 한 번만. 건너뛰면 홈에 [시험 고르기]만 보여요 */
const ONBOARD_KEY = 'yeolgong-onboard-v5';
const Onboard = {
  step: 0,
  needed() {
    if (load(ONBOARD_KEY, false)) return false;
    if (this.step === 0 && !UI.ob && (Cards.list.length || Object.keys(Store.history || {}).length)) { store(ONBOARD_KEY, true); return false; }  // 이미 쓰던 사람 (안내 도중 만든 카드는 제외)
    return true;
  },
  active() { return UI.view === 'home' && !load(ONBOARD_KEY, false); },
  done() { store(ONBOARD_KEY, true); this.step = 0; UI.card = null; },
  pick() { return UI.ob || (UI.ob = { name: '', cat: '전체', q: '' }); },
  // 교재를 추가한 뒤(책장·열공노트 교재·파일) 안내 화면으로 돌아오기
  onShelf() {
    if (this.own && !load(ONBOARD_KEY, false) && Shelf.data.books.length) {  // '내 교재로 공부하기': 교재를 실제로 넣었을 때만 '내 교재' 시험을 만들어요
      const id = ObExam.ensure('내 교재'); Shelf.data.books.forEach(b => { if (!b.examIds.length) Shelf.linkBook(b.id, id, true); }); Shelf.save();
      this.own = false; this.step = 1; UI.card = { ...CardForm.blank(), exam: id, books: Shelf.booksOf(id).map(b => b.id) }; UI.sheet = null; UI.view = 'home'; UI.p = {}; return;
    }
    if (this.step === 2 && !load(ONBOARD_KEY, false) && UI.view !== 'home') { UI.sheet = null; UI.view = 'home'; UI.p = {}; } },
  view() {
    if (!Catalog.list && !Catalog.loading && !Catalog.error) setTimeout(() => Catalog.fetch().then(() => UI.render()), 0);  // 시험 목록에 열공노트 교재 시험도 보이게
    const s = this.step, dots = `<div class="ob-dots">${['시험 고르기', '학습카드 추가', '교재 추가'].map((l, i) => `<span class="${i < s ? 'done' : i === s ? 'on' : ''}"><i>${i < s ? '✓' : i + 1}</i>${l}</span>`).join('')}</div>`;
    let body, cta;
    if (s === 0 && !this.pick().who) {
      body = `<h2 class="title-l">어떤 공부를 하세요?</h2><p class="body-s muted">고르면 맞는 시험과 열공노트 교재를 보여 드려요.</p>
        <div class="who-grid section">${ObExam.WHO.map(([k, i, d]) => `<button class="card who" data-act="ob-who" data-v="${k}"><span class="ico-box">${ic(i)}</span><b>${k}</b><span class="caption tert">${d}</span></button>`).join('')}</div>`;
      cta = `<button class="btn secondary l own-book" data-act="ob-own">${ic('book')} 내 교재로 공부하기 <small>엑셀·CSV·구글 시트</small></button>`;
    } else if (s === 0) {
      const o = this.pick();
      body = `<h2 class="title-l">어떤 시험을 준비하나요?</h2><p class="body-s muted">나중에 학습카드를 만들 때 다른 시험을 더 고를 수 있어요.</p>
        <div class="section"><input class="input" id="ob-q" type="search" placeholder="시험 이름으로 찾기 · 없으면 그대로 추가" value="${esc(o.q || '')}" autocomplete="off"></div>
        <div class="chips scroll" style="margin-top:10px">${['전체', ...Object.keys(ObExam.CATS)].map(c => `<button class="chip ${(o.cat || '전체') === c ? 'on dark' : ''}" data-act="ob-cat" data-v="${c}">${c}</button>`).join('')}</div>
        <div class="section" id="ob-list">${ObExam.rows(o)}</div>`;
      cta = `<button class="btn primary l" data-act="ob-exam-go" ${o.name ? '' : 'disabled'}>${o.name ? `${esc(o.name)} · 다음` : '시험을 골라 주세요'}</button>`;
    } else if (s === 1) {
      const d = CardForm.draft(), ok = CardForm.ready(d);
      body = `<h2 class="title-l">학습카드를 만들어요</h2><p class="body-s muted">어떤 교재를 어떤 순서로 풀지 정해 두면 홈에서 바로 이어서 공부해요.</p>${CardForm.html(d)}`;
      cta = `<button class="btn ghost" data-act="ob-next">나중에</button><button class="btn primary l" data-act="ob-card-save" style="flex:2" ${ok ? '' : 'disabled'}>${ok ? '카드 만들고 다음' : CardForm.missing(d).join('·') + ' 고르기'}</button>`;
    } else {
      const bs = Shelf.data.books;
      body = bs.length ? `<h2 class="title-l">교재가 준비됐어요</h2><p class="body-s muted">더 넣을 교재가 있으면 추가해 주세요.</p>
        <div class="section">${bs.map(b => `<div class="pick-row on"><span class="check">${ic('check')}</span><span class="grow"><b>${esc(b.title)}</b><span class="caption tert">문제 ${b.count.toLocaleString()}</span></span>${srcBadge(b.source)}</div>`).join('')}
        <button class="pick-row add" data-act="sheet-open" data-v="addbook">${ic('plus')} 교재 추가</button></div>`
        : `<h2 class="title-l">교재를 추가해요</h2><div class="card state" style="margin-top:16px"><b>책장이 비어 있어요</b><p class="body-s" style="margin:6px 0 14px">교재를 추가해 보세요.</p>
          <button class="opt-card" data-act="go" data-v="storeView"><span class="ico ygn">${ic('down')}</span><span class="grow"><b>열공노트 서점 가기</b></span></button>
          <button class="opt-card" data-act="go" data-v="driveView"><span class="ico drive">${ic('layers')}</span><span class="grow"><b>구글 드라이브에서 불러오기</b></span></button>
          <button class="opt-card" data-act="go" data-v="phoneImport"><span class="ico phone">${ic('up')}</span><span class="grow"><b>휴대폰에서 올리기</b></span></button></div>`;
      cta = `<button class="btn primary l" data-act="ob-finish">${bs.length ? '시작하기' : '나중에 추가할게요'}</button>`;
    }
    return { html: `<header class="topbar"><h1>시작하기</h1><button class="link" data-act="ob-skip">건너뛰기</button></header>${dots}<div class="ob-body">${body}</div>`, cta };
  }
};
document.addEventListener('input', e => {
  if (e.target.id === 'ob-q') { const o = Onboard.pick(); o.q = e.target.value; const l = $('ob-list'); if (l) l.innerHTML = ObExam.rows(o); }
  if (e.target.id === 'find-q') { UI.findQ = e.target.value; const pos = e.target.selectionStart; UI.render(); const i = $('find-q'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) {} } }
  if (e.target.id === 'imp-exam-q') { const o = UI.examQ; o.q = e.target.value; const l = $('imp-exam-list'); if (l) l.innerHTML = ObExam.rows({ ...o, name: Shelf.exam(UI.imp?.examId)?.name }, 'imp-exam-name'); }
  if (e.target.dataset && e.target.dataset.imp === 'title' && UI.imp) UI.imp.title = e.target.value;   // 시험 고르기 시트를 열었다 닫아도 적은 이름 유지
  if (e.target.id === 'cf-exam-q') { const o = UI.examQ; o.q = e.target.value; const l = $('cf-exam-list'); if (l) l.innerHTML = ObExam.rows({ ...o, name: Shelf.exam(CardForm.draft().exam)?.name }, 'cf-exam-name'); }
});
