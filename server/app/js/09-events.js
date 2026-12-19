/* ── 9. 이벤트 (위임 방식: data-act = 누름, data-act-change = 값 바뀜) ─────────
   화면 HTML의 data-act 이름 → ACT 함수 (책장 화면 동작은 12-shelf-views.js에서 더해요). 함수가 끝나면 화면을 다시 그려요 (NO_RENDER는 함수가 직접 이동/그림). */
function backToSolveFrom() {
  const f = UI.solveFrom; UI.solveFrom = null;
  if (!f || !f.view || f.view === 'solve') return false;
  UI.go(f.view, f.p); return true;
}
// 풀이 닫기: 멈춘 자리는 세션에 남아요. 풀이를 연 화면으로 (모르면 홈)
function backFromSolve() { Side.end(); if (!backToSolveFrom()) UI.go('home'); }
function goBack(def) {
  const b = UI.backOf?.[UI.view]; if (UI.backOf) delete UI.backOf[UI.view];
  UI.go(b && b !== 'solve' && b !== UI.view && V[b] ? b : def);
}
function quickSet(kind, sub = ALL) {
  const base = kind === 'wrong' ? Store.all.filter(isWrong).sort((a, b) => hist(b).wrong - hist(a).wrong || byBank(a, b)) : kind === 'flag' ? Store.all.filter(q => getFlag(q.id)).sort(byBank) : Store.all.filter(q => hist(q).bookmark).sort(byBank);
  return base.filter(q => subjectMatch(q, sub));
}
const QUICK_LABEL = { wrong: '오답 문제 풀기', flag: '다시 풀기 체크 문제', bookmark: '중요문제 풀기', list: '학습리스트' };
// 다시 풀기 전 선지 순서 고르기 (회독 세션이면 바로)
function askRetry(title, ids, start) {
  if (!ids.length) { UI.toast('풀 문제가 없어요'); return; }
  UI.retryChange = false; UI.sheet = { type: 'retry', title, n: ids.length, fn: () => start(UI.retryChange) }; UI.render();
}
const typeOfWeak = key => Weak.list(Weak.scope(UI.p.card)).find(x => x.key === key) || Type.groups(ALL, 'topic').find(x => x.key === key) || Type.groups(ALL, 'middle').find(x => x.key === key);
function resetSolveUI() { UI.pick = null; UI.override = null; UI.subjText = ''; UI.subjSelf = null; }
function doAnswer(n) { const x = V.ctx(); if (!x || x.reading || x.done) return; if (Side.answer(x.q, n)) UI.pick = null; }
function doNext() { resetSolveUI(); Side.next(); }
function doPrev() { resetSolveUI(); const s = Side.s; if (s && s.pos > 0) { s.pos--; Prog.save(); } UI.render(true); }

const ACT = {
  tab: v => { UI.reorder = false; UI.card = null; UI.go(v); },
  'go-home': () => UI.go('home'),
  'go-study': () => goBack('study'),
  reload: () => location.reload(),
  // ── 학습카드
  'card-new': () => { UI.card = CardForm.blank(); UI.go('cardEdit'); },
  'card-edit': v => { CardForm.edit(v); UI.go('cardEdit'); },
  'card-back': () => { UI.card = null; UI.go('study'); },
  'card-save': () => { const c = CardForm.save(); if (c) { UI.go('study'); UI.toast('학습카드를 저장했어요'); } },
  'card-save-start': () => { const c = CardForm.save(); if (c) { UI.view = 'study'; Cards.open(c.id); } },
  'card-open': v => Cards.open(v),
  'card-star': v => { const c = Cards.get(v); if (c) { c.star = !c.star; Prog.save(); } },
  'card-menu': v => { UI.sheet = { type: 'cardMenu', v }; },
  'card-rename': () => { UI.sheet.rename = true; },
  'card-rename-save': v => { const c = Cards.get(v); if (c) { c.title = ($('card-name')?.value || '').trim(); Prog.save(); } UI.sheet = null; UI.toast('이름을 바꿨어요'); },
  'card-restart': v => { UI.confirm('이번 회독을 처음부터 할까요?', '이 카드의 진행 위치만 처음으로 돌아가요. 푼 기록(정답·오답)은 그대로예요.', '처음부터', () => { Cards.restart(v); UI.render(); }, false); },
  'card-del': v => UI.confirm('학습카드를 삭제할까요?', '카드와 진행 위치만 지워요. 푼 기록과 교재는 그대로 남아요.', '삭제', () => { Cards.remove(v); UI.toast('학습카드를 지웠어요'); }),
  'card-sort': v => { Prog.state.sort = v; UI.reorder = false; Prog.save(); },
  'card-move': (v, el) => Cards.move(v, Number(el.dataset.d)),
  'reorder-done': () => { UI.reorder = false; },
  'card-next-round': v => { Side.end(); Cards.nextRound(v); },
  // 학습카드 추가 화면
  'cf-exam': v => { const d = CardForm.draft(); if (d.exam !== v) { d.exam = v; d.books = []; d.subjects = []; d.range = {}; } UI.sheet = null; },
  'cf-exam-name': v => { if (!v) return; ACT['cf-exam'](ObExam.ensure(v)); },
  'cf-exam-cat': v => { UI.examQ.cat = v; },
  'cf-book': v => { const d = CardForm.draft(); toggleIn(d.books, v); d.subjects = d.subjects.filter(s => Cards.books(CardForm.preview(d)).some(b => b.subjects.includes(s))); CardForm.prune(d); },
  'cf-book-get': async v => {
    const d = CardForm.draft(), item = (Catalog.list || []).find(x => x.id === v); if (!item || UI.storeBusy) return;
    UI.storeBusy = v; UI.render();
    try { await Catalog.get(item, d.exam); const id = item.builtin ? BUILTIN_BOOK : item.id; if (!d.books.includes(id)) d.books.push(id); UI.storeBusy = null; const sh = UI.sheet; Shelf.commit(`'${item.title}' 교재를 받았어요`); UI.sheet = sh; UI.render(); }
    catch (e) { UI.storeBusy = null; UI.toast(e.message || String(e)); UI.render(); }
  },
  'cf-sub': v => { const d = CardForm.draft(); toggleIn(d.subjects, v); CardForm.prune(d); },
  'cf-range': (v, el) => { const d = CardForm.draft(), r = d.range || (d.range = {}), k = el.dataset.k; toggleIn(r[k] || (r[k] = []), v); },
  'cf-range-form': () => { UI.rangeForm = !UI.rangeForm; },
  'cf-cat': v => { const d = CardForm.draft(), r = d.range || (d.range = {}); r.cat = catToggle(r.cat || [], v, catTree(Cards.base({ ...CardForm.preview(d), range: {} }))); },
  'cf-cat-open': v => { const o = UI.catOpen || (UI.catOpen = {}); o[v] = !o[v]; },
  'cf-mode': v => { CardForm.draft().mode = v; },
  'cf-per': v => { CardForm.draft().perType = v; },
  'cf-range-clear': () => { const d = CardForm.draft(); d.range = {}; d.subjects = []; },
  'cf-study': v => { CardForm.draft().study = v; },
  'cf-goal': v => { CardForm.draft().goal = +v; },
  'book-start': v => { UI.sheet = { type: 'bookStart', v }; },
  'book-start-go': v => { const c = Cards.fromBook(v); UI.sheet = null; if (c) Cards.open(c.id); },
  'cf-order': v => { CardForm.draft().order = v; },
  // ── 벼락치기 · 5분 취약유형
  'cram-open': v => { UI.sheet = { type: 'cram', v }; },
  'cram-card': v => { UI.sheet.v = v; },
  'cram-go': v => { const id = UI.sheet.v; UI.sheet = null; Cram.begin(id, v); },
  'cram-resume': v => { UI.sheet = null; Cards.touch(v); Side.resume(Cram.skey(v)); },
  'cram-next': v => Cram.begin(v, 'quiz'),
  'cram-next-read': v => Cram.begin(v, 'reading'),
  'cram-restart': v => Cram.restartWeak(v),
  'cram-solve-same': v => Cram.solveSame(v),
  'weak-open': v => Weak.open(v),
  'home-card': v => { Prog.state.last = v; Prog.save(); UI.sheet = null; },
  'weak-step': v => Weak.step(Number(v)),
  'weak-back': () => goBack('home'),
  'weak-none': () => UI.toast('이 교재에는 핵심이론이 없어요. 교재 파일에 핵심이론 탭이나 칸을 넣으면 열려요'),
  'type-solve': v => { const g = typeOfWeak(v); if (g) Side.begin({ kind: 'quick', ids: g.qs.map(q => q.id), label: '유형 문제풀이 · ' + g.label }); },
  'type-wrong': v => { const g = typeOfWeak(v), ids = g ? g.qs.filter(isWrong).map(q => q.id) : []; if (ids.length) Side.begin({ kind: 'quick', ids, label: '오답 풀기 · ' + g.label }); else UI.toast('이 유형에 틀린 문제가 없어요'); },
  'type-go': v => ACT['type-solve'](v),
  // ── 풀이
  'solve-close': () => { const x = V.ctx(); if (x && !(x.done && x.pos === x.total - 1) && (x.pos > 0 || x.done)) UI.confirm('학습을 멈출까요?', '여기까지 푼 기록과 위치는 저장돼요. 다시 열면 이 문제부터 이어서 풀어요.', '나가기', () => backFromSolve(), false); else backFromSolve(); },
  'side-close': () => backFromSolve(),
  'side-retry': () => Side.retryWrong(UI.retryChange),
  bookmark: () => { const x = V.ctx(); if (x) Rec.submit({ action: hist(x.q).bookmark ? 'bookmark_off' : 'bookmark_on', questionId: x.q.id }, () => UI.render()); },
  grid: () => { UI.sheet = { type: 'grid' }; },
  'grid-go': v => { UI.sheet = null; resetSolveUI(); if (Side.s) { Side.s.pos = Number(v); Prog.save(); } UI.render(true); },
  pick: v => { UI.pick = Number(v); },
  check: () => { if (UI.pick) doAnswer(UI.pick); },
  'skip-show': () => { const x = V.ctx(); if (x && !x.reading && !x.done) { UI.pick = null; Side.skipShow(x.q); } },
  'subj-check': () => {
    const x = V.ctx(); if (!x || !isSubj(x.q)) return;
    UI.subjText = (document.getElementById('subj-in')?.value || '').trim();
    if (UI.subjText && QShape.match(x.q, UI.subjText)) doAnswer(1); else UI.subjSelf = x.q.id;
  },
  'subj-self': v => { UI.subjSelf = null; doAnswer(Number(v) === 1 ? 1 : 0); },
  next: () => doNext(),
  prev: () => doPrev(),
  // 해설 다 열어두기/다 닫아두기: 모든 문제에 같이 적용
  'explain-toggle': () => { const x = V.ctx(); if (!x) return; Store.prefs.expanded = !(x.override ?? x.expanded); UI.override = null; Store.savePrefs(); },
  'rec-retry': () => Rec.send(),
  'retry-order': v => { UI.retryChange = v === 'true'; },
  // ── 오답노트 · 학습리스트
  quick: v => { const qs = quickSet(v); askRetry(QUICK_LABEL[v], qs.map(q => q.id), ch => Side.begin({ kind: 'quick', ids: qs.map(q => q.id), label: QUICK_LABEL[v] }, ch)); },
  'quick-start': v => { const qs = quickSet(v, UI.wsub); askRetry(QUICK_LABEL[v], qs.map(q => q.id), ch => Side.begin({ kind: 'quick', ids: qs.map(q => q.id), label: QUICK_LABEL[v] }, ch)); },
  'quick-one': v => Side.begin({ kind: 'quick', ids: [v], label: '한 문제 풀기' }),
  'list-add-one': () => { const x = V.ctx(); if (x) List.add([x.q.id]); },
  'list-add-q': v => List.add([v]),
  'list-add-many': () => List.add(quickSet(UI.wtab, UI.wsub).map(q => q.id)),
  'list-undo': () => { List.revert(); UI.toastMsg = null; },
  edit: () => { UI.edit = !UI.edit; },
  wtab: v => { UI.wtab = v; UI.wsub = ALL; UI.edit = false; UI.p = {}; },
  wsub: v => { UI.wsub = v; },
  lcat: v => { UI.p = { ...UI.p, lcat: v }; },
  'list-move': (v, el) => List.move(v, Number(el.dataset.d)),
  'list-remove': v => List.remove(v),
  'list-clear': () => UI.confirm('학습리스트를 비울까요?', '담은 문제만 빠지고 학습 기록은 그대로예요.', '비우기', () => { List.clear(); UI.edit = false; UI.toast('학습리스트를 비웠어요', 'list-undo'); }),
  'list-start': () => { const all = List.ids().map(id => Store.byId.get(id)), f = UI.p.lcat, ids = all.filter(q => !f || f === ALL || (q.categoryMiddle || '미분류') === f).map(q => q.id);
    askRetry('학습리스트 풀기', ids, ch => Side.begin({ kind: 'list', ids, label: '학습리스트' + (f && f !== ALL ? ' · ' + f : '') }, ch)); },
  // ── 내 책상
  theme: v => { Store.prefs.theme = v; Store.savePrefs(); },
  accent: v => { Store.prefs.accent = v; Store.savePrefs(); },
  'font-size': v => { Store.prefs.fontSize = v; Store.savePrefs(); },
  'focus-mode': v => { Store.prefs.focusMode = v === 'on'; Store.savePrefs(); },
  account: () => { if (window.YG_APP) window.YG_APP.openSetup(); else UI.toast('구글 로그인은 앱(APK)에서 쓸 수 있어요'); },
  'plan-info': () => UI.toast(Plan.plus ? '플러스 이용 중이에요' : '플러스 요금제(광고 없음·PC·드라이브 동기화)는 준비 중이에요'),
  // 전체 초기화(관리자): 서버(또는 내 드라이브) 기록에 '전체 초기화' 줄을 남기고, 이 기기의 열공노트 데이터를 지운 뒤 처음 화면으로
  'reset-everything': () => UI.confirm('모든 기록을 지울까요?', '푼 기록·오답·회독·학습카드·시험·책장 교재를 모두 지우고 처음 설치한 상태로 돌아가요. 서버 연결 주소와 구글 로그인만 남아요. 되돌릴 수 없어요.', '모두 지우기', () => {
    const wipe = async () => {
      Prog.state = Prog.blank(); Prog.save(); clearTimeout(Prog.timer); Prog.saving = false; Prog.flush();  // 서버(드라이브)의 학습카드도 비워요
      try { if (window.YG_APP) await Promise.race([window.YG_APP.flush(), new Promise(r => setTimeout(r, 6000))]); } catch (e) {}
      const keep = ['yg-app-exec-url', 'yg-app-owner-key', 'yg-app-login-asked', 'yg-app-queue', 'yg-cloud-email', 'yg-cloud-ids', 'yg-profile-owner', 'yeolgong-device-id', 'yg-web-token', RESET_KEY];  // 로그인·기기 정보는 남겨요
      store(RESET_KEY, Date.now());  // 서버에 남은 예전 학습카드가 다시 들어오지 않게
      try { Object.keys(localStorage).filter(k => !keep.includes(k)).forEach(k => localStorage.removeItem(k)); sessionStorage.clear(); } catch (e) {}
      try { for (const k of await caches.keys()) if (!/^yg-data/.test(k)) await caches.delete(k); } catch (e) {}
      location.reload();
    };
    if (!Rec.submit({ action: 'reset', subject: '*' }, wipe)) wipe();
  }),
  // ── 첫 실행
  'ob-who': v => { const o = Onboard.pick(); o.who = v; o.cat = v || '전체'; o.q = ''; },
  'ob-cat': v => { Onboard.pick().cat = v; },
  'ob-exam-name': v => { if (v) Onboard.pick().name = v; },
  'ob-exam-go': () => { const o = Onboard.pick(); if (!o.name) return; const id = ObExam.ensure(o.name); UI.card = { ...CardForm.blank(), exam: id }; Onboard.step = 1; UI.render(true); },
  'ob-card-save': () => { if (CardForm.save()) { Onboard.step = 2; UI.render(true); } },
  'ob-next': () => { Onboard.step = Math.min(2, Onboard.step + 1); UI.card = null; },
  'ob-own': () => { Onboard.own = true; UI.sheet = { type: 'addbook' }; },
  'ob-finish': () => { Onboard.done(); UI.go('home'); },
  'ob-skip': () => { Onboard.done(); },
  'ob-reopen': () => { store(ONBOARD_KEY, false); Onboard.step = 0; UI.ob = null; UI.card = null; UI.sheet = null; UI.go('home'); },
  // ── 공통 창
  'sheet-close': () => { UI.sheet = null; Onboard.own = false; },
  'sheet-ok': () => { const s = UI.sheet; UI.sheet = null; s.fn && s.fn(); }
};
const NO_RENDER = new Set(['tab', 'go', 'go-home', 'go-study', 'reload', 'card-new', 'card-edit', 'card-back', 'card-save', 'card-save-start', 'card-open', 'card-next-round', 'cram-go', 'cram-resume', 'cram-next', 'cram-next-read', 'cram-restart', 'cram-solve-same',
  'weak-open', 'weak-back', 'weak-step', 'type-solve', 'type-wrong', 'type-go', 'solve-close', 'side-close', 'side-retry', 'quick-one', 'next', 'prev', 'grid-go', 'ob-exam-go', 'ob-card-save', 'ob-finish', 'ob-reopen', 'cf-book-get', 'book-start-go']);
const CHANGE = {
  flag: el => { const x = V.ctx(); if (x) setFlag(x.q.id, el.checked); UI.render(); },
  'card-date': el => { const e = Shelf.exam(CardForm.draft().exam); if (e) { e.examDate = el.value; Shelf.save(); UI.render(); } },
  'cf-days': el => { const n = Math.round(Number(el.value)); const d = CardForm.draft(); d.goalDate = n > 0 ? new Date(stamp(localDay()) + n * DAY).toISOString().slice(0, 10) : ''; UI.render(); },
  'cf-gdate': el => { CardForm.draft().goalDate = el.value || ''; UI.render(); },
  'cf-per-n': el => { const n = Math.round(Number(el.value)); CardForm.draft().perType = n > 0 ? n : 'all'; UI.render(); },
  'cf-wrong': el => { CardForm.draft().wrongOnly = el.checked; UI.render(); },
  // 교재별 초기화: 그 교재 문제 기록만 (기본 교재는 서버 기록, 그 밖의 교재는 이 기기 기록)
  'reset-book': el => { const b = Shelf.book(el.value); el.value = ''; if (b) UI.confirm(`'${b.title}' 기록을 초기화할까요?`, '이 교재 문제의 회독·정답·오답·연속 정답 기록을 지워요. 중요문제 표시와 학습카드는 남아요. 되돌릴 수 없어요.', '초기화',
    () => { if (Rec.submit({ action: 'reset', subject: '*', bookId: b.id }, () => { Attempts.dropBook(b.id); Prog.save(); UI.toast(`'${b.title}' 기록을 초기화했어요`); })) UI.render(); else UI.toast('기록 저장 중이에요. 잠시 뒤 다시 해 주세요'); }); }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const a = el.dataset.act, fn = ACT[a]; if (!fn) return;
  e.preventDefault(); fn(el.dataset.v, el);
  if (!NO_RENDER.has(a)) UI.render();
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.actChange && CHANGE[el.dataset.actChange]) CHANGE[el.dataset.actChange](el);
});
document.addEventListener('keydown', e => {
  if (UI.view !== 'solve' || UI.sheet || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  const x = V.ctx(); if (!x) return;
  if (/^[1-5]$/.test(e.key) && Number(e.key) <= x.order.length && !isSubj(x.q) && !x.reading && !x.done) { UI.pick = x.order[Number(e.key) - 1] + 1; UI.render(); }
  else if (e.key === 'Enter') { e.preventDefault(); if (!x.reading && !x.done && UI.pick) doAnswer(UI.pick); else doNext(); }
  else if (e.key === 'ArrowLeft') doPrev();
  else if (e.key === 'ArrowRight' && (x.done || x.reading)) doNext();
});
// 학습 탭 '내 마음대로' 정렬: 카드를 길게 누르면 순서 바꾸기
let pressT = null;
document.addEventListener('pointerdown', e => {
  const c = e.target.closest('[data-card]'); if (!c || UI.view !== 'study' || Prog.state.sort !== 'custom' || UI.reorder) return;
  pressT = setTimeout(() => { UI.reorder = true; UI.render(); try { navigator.vibrate?.(20); } catch (x) {} }, 550);
});
['pointerup', 'pointercancel', 'pointermove'].forEach(t => document.addEventListener(t, e => { if (pressT && (t !== 'pointermove' || Math.abs(e.movementY) > 4)) { clearTimeout(pressT); pressT = null; } }));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Prog.flush(); });
window.addEventListener('beforeunload', e => { if (LIVE && Rec.pending) { e.preventDefault(); e.returnValue = ''; } });
