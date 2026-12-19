// 뒤에서 받은 최신 문제·기록 반영 (풀이 중이면 풀이가 끝난 뒤에)
const Fresh = {
  pending: null,
  apply() {
    const d = this.pending; if (!d || !Store.ready || UI.view === 'solve') return;
    this.pending = null;
    if (d.questions) { try { boot0({ questions: d.questions, history: d.history || Store.history, plan: null }); UI.toast(`새 문제를 반영했어요 (${d.questions.length}문제)`); return; } catch (e) { console.error('[열공노트] 새 문제 반영 실패', e); } }
    if (d.plan) Prog.adopt(d.plan);   // 드라이브(서버)의 학습 위치가 더 최신이면 반영 (다른 기기·다시 로그인)
    if (d.history) Store.history = d.history;
    if (d.plan || d.history) UI.render();
  }
};
window.addEventListener('yg-data-updated', e => { Fresh.pending = e.detail; Fresh.apply(); });
window.YG = { ObExam, Onboard, Cards, CardForm, Cram, Weak, Attempts, Prog, Type, Side, DayLog, Shelf, Importer, UI, Store, Api, Rec, Catalog, BookStore, Covers, LocalHist, SheetLink, V, QShape, ACT }; // 테스트·점검용

/* ── 10. 시작 ──────────────────────────────────────────────────── */
function boot(data) {
  try { boot0(data); } catch (e) { console.error('[열공노트] 시작 오류', e); Store.ready = false; Store.error = '시작 중 오류: ' + String(e?.message || e); UI.render(); }
}
function boot0(data) {
  if (!data || !Array.isArray(data.questions)) throw Error('서버에서 문제 데이터를 받지 못했어요. (getStudyData 응답 확인 필요)');
  Store.bank = Shelf.merge(data.questions || []); Store.all = Store.bank;  // 책장의 모든 교재 문제 (카드가 교재별로 골라 써요)
  Store.byId = new Map(Store.all.map(q => [q.id, q])); Store.idx = new Map(Store.all.map((q, i) => [q.id, i])); Store.history = data.history || {};
  CFG.subjects = [...new Set(Store.all.map(q => q.subject))];
  if (data.plan) Prog.adopt(data.plan);
  Cards.repair();
  Store.ready = true;
  if (Rec.pending) Rec.send();
  UI.render();
  Shelf.flash();
  setTimeout(() => Help.flush(), 3000);
  setTimeout(() => Shelf.refill(), 500);  // 다시 로그인한 뒤 비어 있는 열공노트 교재 다시 받기   // 못 보낸 오류신고 다시 보내기 + 신고 보상 받기
}
function fail(e) { Store.error = String(e?.message || e || '알 수 없는 오류'); UI.render(); }
window.addEventListener('error', e => { if (!Store.ready && !Store.error) { Store.error = '스크립트 오류: ' + (e.message || e.error); UI.render(); } });
window.addEventListener('unhandledrejection', e => { console.error('[열공노트]', e.reason); if (!Store.ready && !Store.error) { Store.error = '처리 오류: ' + String(e.reason?.message || e.reason); UI.render(); } });
UI.render();
if (LIVE) { setTimeout(() => { if (!Store.ready && !Store.error) { UI.slow = true; UI.render(); } }, 15000); Api.call('getStudyData', load(CFG.keys.legacy, [])).then(boot, fail); }
else if (window.YG_PREVIEW) { Store.history = load(CFG.keys.preview, {}); BookStore.load().then(() => boot({ questions: window.YG_PREVIEW, history: load(CFG.keys.preview, {}), plan: null })); }
else fail('Apps Script 웹앱에서 실행하세요.');

