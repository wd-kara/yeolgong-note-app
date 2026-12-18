/* ── 1. 서버 API (Code.gs V1.1.1 함수 그대로) ──────────────────── */
// getStudyData·recordStudy는 JSON 문자열로 받습니다(…V4 래퍼).
// 날짜·특수 객체가 섞여 google.script.run이 null을 돌려주는 문제를 막기 위해서예요.
const JSON_API = { getStudyData: 'getStudyDataV4', recordStudy: 'recordStudyV4' };
const Api = {
  call(name, ...args) {
    const fn = JSON_API[name] || name;
    return new Promise((ok, fail) => google.script.run.withSuccessHandler(r => {
      if (!JSON_API[name]) { ok(r); return; }
      if (typeof r !== 'string' || !r) { fail(Error(`서버 응답이 비어 있어요 (${fn}). Code.gs가 V4.1.3 이상인지 확인해 주세요.`)); return; }
      try { ok(JSON.parse(r)); } catch (e) { fail(Error(`서버 응답 해석 실패 (${fn}): ` + e.message)); }
    }).withFailureHandler(fail)[fn](...args));
  }
};

/* ── 2. 데이터 스토어 ──────────────────────────────────────────── */
const Store = {
  all: [], byId: new Map(), history: {}, ready: false, error: '',
  flags: load(CFG.keys.flags, {}),
  prefs: Object.assign({ theme: 'system', accent: 'green', examDate: '', typeLevel: 'middle' }, load(CFG.keys.prefs, {})),
  savePrefs() { store(CFG.keys.prefs, this.prefs); }
};
const blankHist = () => ({ read: 0, correct: 0, wrong: 0, unanswered: 0, streak: 0, bookmark: false, legacy: false });
const hist = q => ({ ...blankHist(), ...Store.history[q.id || q] });
const accepted = q => Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length ? q.acceptedAnswers : [q.answer];
const isCorrect = (q, n) => n !== null && n !== undefined && n !== 'read' && accepted(q).includes(n);
const isWrong = q => hist(q).wrong > 0 || hist(q).legacy;
const totalRead = h => h.read + h.correct + h.wrong;
const rateOf = h => h.correct + h.wrong ? Math.round(1000 * h.correct / (h.correct + h.wrong)) / 10 : null;
const studied = q => { const h = hist(q); return h.read || h.correct || h.wrong || h.legacy; };
const getFlag = id => !!Store.flags[id];
function setFlag(id, v) {
  if (v) Store.flags[id] = true; else delete Store.flags[id];
  store(CFG.keys.flags, Store.flags);
}
// 유형 묶음: 핵심이론 탭에 있는 유형이면 탭에 적은 대·중분류로 (한 유형이 여러 중분류에 걸쳐 있어도 하나로, 12/18 결정)
const majorOf = q => q.typeLarge ? q.typeLarge : q.subject + ' / ' + (q.categoryLarge || '미분류');  // 탭 유형은 과목이 달라도 하나
const middleOf = q => majorOf(q) + ' / ' + (q.typeMiddle || q.categoryMiddle || '미분류');
const topicOf = q => middleOf(q) + ' / ' + (q.topic || '미분류');
const subjectMatch = (q, s) => s === ALL || q.subject === s;
const leaf = s => String(s).split(' / ').at(-1);
function ordered(a, b) {
  const rank = s => CFG.subjects.includes(s) ? CFG.subjects.indexOf(s) : CFG.subjects.length;
  return a.year - b.year || a.exam - b.exam || rank(a.subject) - rank(b.subject) || a.subject.localeCompare(b.subject, 'ko') || a.number - b.number || a.id.localeCompare(b.id);
}
// 선지 순서 변경이 안전한지 (V1.1.1 규칙 그대로)
function canShuffle(q) {
  return !isSubj(q) && q.options.length >= 2 && q.shuffleSafe !== false &&
    !/[①②③④⑤]|(?:위|앞|아래|다른|모든)\s*(?:의\s*)?(?:선지|보기|항목|답|내용)|(?:[1-5]|[일이삼사오])\s*번\s*(?:과|와|및|의|모두|부터|중|은|는|이|가)|(?:이상|위의 것)\s*(?:모두|없음)|순서대로|모두 해당/.test([q.question, ...q.options].join(' '));
}
function newOrder(q, change, old = QShape.ident(q)) {
  let a = old.length === q.options.length ? old.slice() : QShape.ident(q);
  if (change && canShuffle(q)) { shuffleArr(a); if (a.every((v, i) => v === old[i])) [a[0], a[1]] = [a[1], a[0]]; }
  if (!canShuffle(q)) a = QShape.ident(q);
  return a;
}

/* 학습 기록 저장: 한 번에 하나씩, 실패하면 같은 eventId로 재시도 (중복 방지) */
const Rec = {
  busy: false, pending: null, error: false,
  submit(event, onSuccess) {
    if (this.busy || this.pending) return false;
    this.pending = { event: { ...event, eventId: uid('evt') }, onSuccess };
    try { DayLog.add(event); } catch (e) {}
    this.send();
    return true;
  },
  send() {
    if (!this.pending || this.busy) return;
    this.busy = true; this.error = false; UI.syncLine();
    const p = this.pending;
    const ok = data => { Store.history = data || {}; this.busy = false; this.pending = null; try { Attempts.add(p.event); } catch (e) {} p.onSuccess && p.onSuccess(); Prog.save(); UI.syncLine(); };
    const fail = () => { this.busy = false; this.error = true; UI.render(); };
    if (LIVE) { Api.call('recordStudy', p.event).then(ok, fail); return; }
    try { ok(previewRecord(p.event)); } catch (e) { fail(); }
  }
};
// 초기화 대상: bookId가 있으면 그 교재 문제만 (교재별 초기화), 없으면 과목('*' = 전체)
const resetMatch = (k, e, subject) => e.bookId ? (Store.byId.get(k)?.bookId === e.bookId || String(k).startsWith(e.bookId + '::'))
  : e.subject === '*' || (Store.byId.get(k)?.subject ?? subject) === e.subject;
// 미리보기(서버 없음): V1.1.1 미리보기와 같은 규칙으로 브라우저에 기록
function previewRecord(e) {
  const copy = clone(Store.history);
  if (e.action === 'reset') {
    for (const k of Object.keys(copy)) if (resetMatch(k, e, copy[k].subject)) {
      if (copy[k].bookmark) copy[k] = { ...blankHist(), subject: copy[k].subject, bookmark: true }; else delete copy[k];
    }
  } else {
    const q = Store.byId.get(e.questionId), h = copy[q.id] = { ...blankHist(), ...copy[q.id], subject: q.subject };
    if (e.action === 'read') h.read++;
    else if (e.action === 'bookmark_on') h.bookmark = true;
    else if (e.action === 'bookmark_off') h.bookmark = false;
    else if (isCorrect(q, e.selected)) { h.correct++; h.streak++; }
    else { h.wrong++; h.streak = 0; if (e.selected === null) h.unanswered = (h.unanswered || 0) + 1; }
  }
  if (!store(CFG.keys.preview, copy)) throw Error('저장소 오류');
  return copy;
}


