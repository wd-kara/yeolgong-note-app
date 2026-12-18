/* ── 4. 학습 엔진: 저장(Prog) · 최근 풀이(Attempts) · 유형(Type) · 학습리스트(List) · 풀이 세션(Side) ──
   학습카드 시대의 공통 부품이에요. 화면은 여기 함수만 부르고, 저장 형식은 Prog.state 하나예요.
   Prog.state = {
     cards: [학습카드], sort: 'recent'|'created'|'custom',
     sessions: { 세션키: 세션 }, active: 지금 풀이 화면의 세션키,
     last: 홈 '이어서 학습' 카드 id, list: [학습리스트 문제 id],
     cram: { 카드id: 벼락치기 진행 }, weak: { 범위키: 5분 취약유형 위치 }, att: { 문제id: [[시각, 맞음1/틀림0], …] }
   }
   이 기기(localStorage)에 바로 저장하고, 서버(또는 내 드라이브)의 '학습 위치' 칸에도 올려서 다른 기기와 이어져요. */
const PROG_KEY = 'yeolgong-v5', RESET_KEY = 'yeolgong-reset-at';  // 전체 초기화한 때 (초기화 뒤에도 남겨요)
const Prog = {
  state: null, saving: false, queued: null, error: false, ok: true,
  blank: () => ({ v: 5, cards: [], sort: 'recent', sessions: {}, active: null, last: null, list: [], cram: {}, weak: {}, att: {}, savedAt: 0 }),
  init() { this.state = Object.assign(this.blank(), load(PROG_KEY, {})); },
  // 서버에 저장된 것이 더 최신이면 그걸로 (다른 기기에서 공부한 경우)
  adopt(plan) {
    const v = plan && plan.v5, at = Number(v && v.savedAt) || 0, reset = Number(load(RESET_KEY, 0)) || 0;
    if (!v) return;
    if (reset) store(RESET_KEY, 0);  // 초기화 표시는 서버 학습 위치를 한 번 확인하면 끝 (다른 계정 기록을 건드리지 않게)
    // 전체 초기화 전에 저장된 학습 위치는 받지 않고, 서버(드라이브)도 빈 상태로 덮어써요
    if (reset && at <= reset) { this.save(); return; }
    if (at <= (Number(this.state.savedAt) || 0)) return;
    this.state = Object.assign(this.blank(), v); store(PROG_KEY, this.state);
  },
  save() {
    if (!this.state) return;
    this.state.savedAt = Math.max(Date.now(), (this.state.savedAt || 0) + 1);
    this.ok = store(PROG_KEY, this.state);
    if (LIVE) { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 1500); }
  },
  // 서버 saveStudyPlan은 V1.1.1 형식(version 2)만 받아서, 그 겉모양에 v5를 담아 보내요
  flush() {
    if (!LIVE || this.saving) return;
    const s = this.state, plan = { version: 2, savedAt: s.savedAt, subject: ALL, mode: 'ordered', study: 'quiz', applied: {}, pool: [], known: [], sessions: { quiz: { setIndex: 0, setRecords: {}, completedIds: [], review: false, active: { ids: [], pos: 0, answers: {}, readIds: [] } } }, v5: s };
    this.saving = true; UI.syncLine();
    Api.call('saveStudyPlan', plan).then(() => { this.saving = false; this.error = false; UI.syncLine(); if (s.savedAt !== this.state.savedAt) this.flush(); },
      () => { this.saving = false; this.error = true; UI.syncLine(); });
  },
  status() { return this.error ? '서버 저장 실패 · 이 기기에는 저장됨' : this.saving ? '학습 위치 저장 중…' : this.ok ? (LIVE ? '학습 위치 저장됨' : '학습 위치 저장됨 · 이 기기') : '학습 위치 저장 불가'; }
};
Prog.init();

/* 최근 풀이 기록: 문제마다 마지막 5번 (벼락치기 '최근 3번' 오답률에 써요). 기록이 서버에 저장된 뒤에만 쌓여요 */
const Attempts = {
  N: 5,
  add(e) {
    if (e.action !== 'answer') return;
    const q = Store.byId.get(e.questionId); if (!q) return;
    const a = Prog.state.att[q.id] || (Prog.state.att[q.id] = []);
    a.push([Date.now(), isCorrect(q, e.selected) ? 1 : 0]); if (a.length > this.N) a.splice(0, a.length - this.N);
  },
  of: id => Prog.state.att[id] || [],
  // 유형(문제 여러 개)의 최근 n번: 시각 순으로 합쳐 마지막 n개
  recent(qs, n = 3) { return qs.flatMap(q => this.of(q.id)).sort((a, b) => b[0] - a[0]).slice(0, n); },
  // 최근 n번 오답률 (기록 없으면 null)
  wrongRate(qs, n = 3) { const r = this.recent(qs, n); return r.length ? r.filter(x => !x[1]).length / r.length : null; },
  lastWrongAt(id) { const w = this.of(id).filter(x => !x[1]); return w.length ? w[w.length - 1][0] : 0; },
  dropBook(bookId) { for (const id of Object.keys(Prog.state.att)) if (Store.byId.get(id)?.bookId === bookId || id.startsWith(bookId + '::')) delete Prog.state.att[id]; }
};

/* 교재 순서: 교재 파일(시트)에 나온 순서. 유형 순서도 이걸로 정해요 (그 유형 문제가 처음 나온 자리) */
const bankIdx = q => Store.idx.get(q.id) ?? 1e9;
const byBank = (a, b) => bankIdx(a) - bankIdx(b);

/* 유형: 세부유형(topic) 기준. 세부유형이 비면 중분류로 묶여요 */
const LEVELS = { major: ['대분류', majorOf], middle: ['중분류', middleOf], topic: ['세부유형', topicOf] };
const passes = q => totalRead(hist(q));
const Type = {
  // qs(문제 목록)를 유형별로 묶어 교재 순서대로
  of(qs, lv = 'topic') {
    const fn = LEVELS[lv][1], m = new Map();
    [...qs].sort(byBank).forEach(q => { const k = fn(q); if (!m.has(k)) m.set(k, []); m.get(k).push(q); });
    // 핵심이론 탭에 적은 순서가 있으면 그 순서, 없으면 교재 문제 순서
    const no = k => Math.min(...m.get(k).map(q => q.noteOrder ?? Infinity));
    const keys = [...m.keys()].map((k, i) => [k, no(k), i]).sort((a, b) => (a[1] - b[1]) || (a[2] - b[2])).map(x => x[0]);
    return keys.map((k, i) => this.info(k, m.get(k), i));
  },
  groups(sub = ALL, lv = 'topic') { return this.of(sub === ALL ? Store.all : Store.all.filter(q => q.subject === sub), lv); },
  info(key, qs, index) {
    const ps = qs.map(passes), min = Math.min(...ps), inRound = ps.filter(p => p > min).length;
    const c = qs.reduce((s, q) => s + hist(q).correct, 0), w = qs.reduce((s, q) => s + hist(q).wrong, 0);
    const wrongQs = qs.filter(isWrong).length, rate = c + w ? Math.round(c * 100 / (c + w)) : null;
    const done = qs.filter(studied).length;
    return { key, label: leaf(key), qs, index, min, inRound, rate, wrongQs, done, progress: pct(done, qs.length) };
  }
};

const List = {
  undo: null,
  get a() { return Prog.state.list; },
  ids() { return this.a.filter(id => Store.byId.has(id)); },
  add(ids, label) {
    const before = this.a.slice(), add = ids.filter(id => !before.includes(id));
    Prog.state.list = [...before, ...add]; Prog.save();
    this.undo = before;
    UI.toast(add.length ? `${label ? label + ' ' : ''}문제 ${add.length}개를 담았어요` : '이미 학습리스트에 있어요', add.length ? 'list-undo' : null);
  },
  revert() { if (this.undo) { Prog.state.list = this.undo; this.undo = null; Prog.save(); UI.render(); } },
  remove(id) { Prog.state.list = this.a.filter(x => x !== id); Prog.save(); },
  move(id, dir) { const a = this.a, i = a.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; Prog.save(); },
  clear() { this.undo = this.a.slice(); Prog.state.list = []; Prog.save(); }
};

/* 풀이 세션: 문제 id 목록을 순서대로 풀어요. 학습카드·벼락치기·오답 풀기 모두 이걸로 돌아가요.
   세션 = { key, kind, ids, pos, answers, reads, orders, study: 'quiz'|'reading', label, startedAt, … }
   key별로 따로 저장돼서, 카드마다 멈춘 자리가 남아요 (kind 'misc'는 한 칸을 같이 써요) */
const Side = {
  get s() { const k = Prog.state.active; return k ? Prog.state.sessions[k] || null : null; },
  make(opt, change = false) {
    const study = opt.study || 'quiz', orders = {};
    if (study === 'quiz') for (const id of opt.ids) { const q = Store.byId.get(id); if (q) orders[id] = newOrder(q, change); }
    return { ...opt, key: opt.key || 'misc', study, pos: 0, answers: {}, reads: [], orders, startedAt: Date.now() };
  },
  begin(opt, change = false) { this.open(this.make(opt, change)); },
  // 저장해 둔 세션(또는 새 세션)을 열어 풀이 화면으로
  open(sess) { Prog.state.sessions[sess.key] = sess; Prog.state.active = sess.key; Prog.save(); UI.go('solve', { runner: 'side' }); },
  resume(key) { if (!Prog.state.sessions[key]) return false; Prog.state.active = key; Prog.save(); UI.go('solve', { runner: 'side' }); return true; },
  end() { const k = Prog.state.active; if (k === 'misc') delete Prog.state.sessions[k]; Prog.state.active = null; Prog.save(); },
  q() { const s = this.s; return s && Store.byId.get(s.ids[s.pos]); },
  touch(s) { s.at = Date.now(); if (s.cardId) Cards.touch(s.cardId); },
  answer(q, n) { const s = this.s; return Rec.submit({ action: 'answer', questionId: q.id, selected: n }, () => { s.answers[q.id] = n; this.touch(s); Prog.save(); UI.render(); }); },
  // 모르겠어요: 미응답(오답)으로 기록하고 그 자리에서 정답·해설을 보여 줘요 (넘어가기는 '다음 문제')
  skipShow(q) { const s = this.s; return Rec.submit({ action: 'answer', questionId: q.id, selected: null, skip: true }, () => { s.answers[q.id] = null; this.touch(s); Prog.save(); UI.render(); }); },
  next() {
    const s = this.s, q = this.q(); if (!q) return;
    const move = () => { s.pos++; this.touch(s); Prog.save(); UI.render(true); };
    if (s.study === 'reading' && !s.reads.includes(q.id)) Rec.submit({ action: 'read', questionId: q.id }, () => { s.reads.push(q.id); move(); });
    else if (s.study !== 'reading' && s.answers[q.id] === undefined) Rec.submit({ action: 'answer', questionId: q.id, selected: null, skip: true }, () => { s.answers[q.id] = null; move(); });
    else move();
  },
  stats(s = this.s) {
    const qs = s.ids.map(id => Store.byId.get(id)).filter(Boolean);
    const answered = qs.filter(q => s.answers[q.id] !== undefined), c = answered.filter(q => isCorrect(q, s.answers[q.id])).length;
    return { qs, n: qs.length, answered: answered.length, correct: c, wrong: answered.length - c, unanswered: qs.filter(q => s.answers[q.id] === null).length, reads: s.reads.length,
      rate: answered.length ? Math.round(c * 100 / answered.length) : 0, wrongQs: qs.filter(q => s.answers[q.id] !== undefined && !isCorrect(q, s.answers[q.id])), minutes: Math.max(1, Math.round((Date.now() - s.startedAt) / 60000)) };
  },
  retryWrong(change) {
    const s = this.s, st = this.stats(); if (!st.wrongQs.length) return;
    this.begin({ kind: 'quick', ids: st.wrongQs.map(q => q.id), label: (s.label || '') + ' · 오답 다시', review: true, from: s.key }, change);
  }
};
