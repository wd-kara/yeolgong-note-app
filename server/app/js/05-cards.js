/* ── 5. 학습카드 ───────────────────────────────────────────────────
   앱의 중심 단위. 카드 한 장 = "어떤 시험의 어떤 교재를, 어떤 순서·방식으로 푸는지" + 멈춘 자리.
   카드 = { id, title(직접 붙인 이름, 비면 자동), exam, books[](비면 그 시험 교재 전체), subjects[](비면 전체),
            order: 'ordered'(교재 순서)|'random'|'wrong'(오답률 높은 순), wrongOnly(오답 복습), study: 'quiz'|'reading',
            star, rank(내 마음대로 순서), createdAt, at(마지막 학습), round(회독), goal(목표 회독, 기본 3), seed(랜덤 순서) }
   진행 = Prog.state.sessions['card:'+id] (Side 세션) */
const ORDERS = { ordered: '순서대로', random: '랜덤', wrong: '오답률 높은 순' };
const STUDY = { quiz: '문제풀이', reading: '회독' };
const SORTS = { recent: '최근 학습순', created: '생성순', custom: '내 마음대로' };
// 같은 seed면 같은 순서 (랜덤 카드가 이어서 풀 때 순서가 바뀌지 않게)
function seeded(list, seed) {
  let t = seed >>> 0; const rnd = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; };
  const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a;
}
/* 세부 범위 (V4.14.16 복구): 카드.range = { year:[], large:[], middle:[], small:[], detail:[], topic:[] } — 비어 있으면 전체.
   대분류 › 중분류 › 유형(소분류) 순으로 좁혀지고, 연도는 따로 걸려요. 새 기준을 더하려면 RANGE에 한 줄만 추가하면 돼요. */
const RANGE = [
  { k: 'year', label: '연도', of: q => q.year ? String(q.year) : '', unit: '년' },
  { k: 'large', label: '대분류', of: q => q.categoryLarge || '' },
  { k: 'middle', label: '중분류', of: q => q.categoryMiddle || '', parent: 'large' },
  { k: 'small', label: '소분류', of: q => q.categorySmall || '', parent: 'middle' },
  { k: 'detail', label: '세분류', of: q => q.categoryDetail || '', parent: 'small' },
  { k: 'topic', label: '유형', of: q => q.topic || '', parent: 'detail' }
];   // 교재에 없는 단계(값이 없는 열)는 고르기 창에서 건너뛰어요
const RANGE_BY = Object.fromEntries(RANGE.map(r => [r.k, r]));
// 이 단계와 그 아래 단계(중분류 → 유형)는 빼고 거르기: 고르기 창에서 위 단계 칩이 사라지지 않게
const rangeBelow = k => { const out = new Set([k]); for (const r of RANGE) if (r.parent && out.has(r.parent)) out.add(r.k); return out; };
const inRange = (q, range, skip) => RANGE.every(r => (skip && skip.has(r.k)) || !(range?.[r.k] || []).length || range[r.k].includes(r.of(q)));
const rangeCount = range => RANGE.reduce((a, r) => a + ((range && range[r.k]) || []).length, 0);
const rangeText = range => RANGE.filter(r => (range?.[r.k] || []).length).map(r => { const v = range[r.k]; return v.length > 2 ? `${r.label} ${v.length}개` : v.map(x => x + (r.unit || '')).join('·'); }).join(' · ');
const wrongRateOf = q => { const h = hist(q); return h.correct + h.wrong ? h.wrong / (h.correct + h.wrong) : h.legacy ? 1 : -1; };
const Cards = {
  get list() { return Prog.state.cards; },
  get: id => Prog.state.cards.find(c => c.id === id) || null,
  skey: id => 'card:' + id,
  sess(c) { return Prog.state.sessions[this.skey(c.id)] || null; },
  exam: c => Shelf.exam(c.exam),
  bookIds(c) { const own = (c.books || []).filter(id => Shelf.book(id)); return own.length ? own : Shelf.booksOf(c.exam).map(b => b.id); },
  books(c) { return this.bookIds(c).map(id => Shelf.book(id)).filter(Boolean); },
  autoTitle(c) {
    const e = this.exam(c), bs = (c.books || []).map(id => Shelf.book(id)).filter(Boolean);
    return [e ? e.name : '시험 없음', bs.length ? (bs.length > 1 ? `${bs[0].title} 외 ${bs.length - 1}권` : bs[0].title) : '교재 전체', c.subjects?.length ? c.subjects.join('·') : '', rangeText(c.range)].filter(Boolean).join(' · ');
  },
  title(c) { return c.title || this.autoTitle(c); },
  // 카드 범위의 문제 (오답 복습·순서 적용 전)
  base(c) {
    const ids = new Set(this.bookIds(c)), subs = new Set(c.subjects || []);
    return Store.all.filter(q => ids.has(q.bookId) && (!subs.size || subs.has(q.subject)) && inRange(q, c.range));
  },
  pool(c) {
    let qs = this.base(c);
    if (c.wrongOnly) qs = qs.filter(isWrong);
    if (c.order === 'random') return seeded(qs.sort(byBank), c.seed || 1);
    if (c.order === 'wrong') return qs.sort((a, b) => wrongRateOf(b) - wrongRateOf(a) || hist(b).wrong - hist(a).wrong || byBank(a, b));
    return qs.sort(byBank);
  },
  // 카드 정답률·진도 (카드 범위 전체 기준)
  stats(c) {
    const qs = this.base(c), hs = qs.map(hist), co = hs.reduce((a, h) => a + h.correct, 0), w = hs.reduce((a, h) => a + h.wrong, 0), s = this.sess(c);
    const done = s ? (s.study === 'reading' ? s.reads.length : Object.keys(s.answers).length) : 0;
    return { n: qs.length, rate: co + w ? pct(co, co + w) : null, wrongs: qs.filter(isWrong).length, pos: s ? Math.min(s.pos, s.ids.length) : 0, total: s ? s.ids.length : this.pool(c).length, done, finished: !!s && s.pos >= s.ids.length, round: c.round || 1, goal: c.goal || 3 };
  },
  hasSummary(c) { return this.base(c).some(hasNote); },
  touch(id) { const c = this.get(id); if (c) c.at = Date.now(); Prog.state.last = id; },
  last() { const c = this.get(Prog.state.last); return c || [...this.list].sort((a, b) => (b.at || 0) - (a.at || 0))[0] || null; },
  // 저장 (새 카드면 id·생성 시각을 붙여요)
  // 카드의 시험이 이 기기에 없으면(초기화 뒤·다른 기기) 카드에 적어 둔 시험 이름으로 다시 만들어요
  repair() {
    let fixed = 0;
    for (const c of this.list) {
      if (!c.exam || Shelf.exam(c.exam)) continue;
      const name = c.examName || '내 교재', same = Shelf.data.exams.find(e => e.name === name);
      if (same) c.exam = same.id; else Shelf.data.exams.push({ id: c.exam, name, examDate: '', subjects: [] });
      fixed++;
    }
    if (fixed) { if (!Shelf.exam(Shelf.data.current)) Shelf.data.current = Shelf.data.exams[0].id; Shelf.save(); }
  },
  save(d) {
    d = { ...d, examName: Shelf.exam(d.exam)?.name || d.examName || '' };
    const old = d.id && this.get(d.id);
    if (old) {
      const scope = ['exam', 'books', 'subjects', 'range', 'order', 'wrongOnly', 'study'].some(k => JSON.stringify(old[k]) !== JSON.stringify(d[k]));
      Object.assign(old, d);
      if (scope) delete Prog.state.sessions[this.skey(old.id)];  // 범위·순서가 바뀌면 처음부터
      Prog.save(); return old;
    }
    const c = { star: false, title: '', subjects: [], books: [], wrongOnly: false, goal: 3, ...d, id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), createdAt: Date.now(), at: 0, round: 1, seed: Math.floor(Math.random() * 1e9), rank: -Date.now() };
    this.list.push(c); Prog.state.last = c.id; Prog.save(); return c;
  },
  // 교재 하나로 바로 만드는 카드 (책장·홈에서 교재를 눌렀을 때, 2026-12-18 결정)
  // 시험 = 교재에 연결된 시험(없으면 '내 교재'), 제목 = 교재 이름, 문제풀이 · 순서대로 · 전체 과목 · 목표 3회독
  ofBook(bookId) { return this.list.find(c => c.books.length === 1 && c.books[0] === bookId) || null; },
  fromBook(bookId) {
    const b = Shelf.book(bookId); if (!b) return null;
    let exam = b.examIds.find(id => Shelf.exam(id)); if (!exam) { exam = ObExam.ensure('내 교재'); Shelf.linkBook(b.id, exam, true); Shelf.save(); }
    return this.save({ exam, books: [b.id], subjects: [], order: 'ordered', study: 'quiz', wrongOnly: false, title: b.title, goal: 3 });
  },
  remove(id) {
    Prog.state.cards = this.list.filter(c => c.id !== id); delete Prog.state.sessions[this.skey(id)]; delete Prog.state.cram[id];
    if (Prog.state.last === id) Prog.state.last = null; Prog.save();
  },
  // 학습 시작/이어서: 멈춘 자리부터. 다 풀었으면 결과 화면이 열려요
  open(id) {
    const c = this.get(id); if (!c) return;
    this.touch(id);
    const s = this.sess(c);
    if (s) { Side.resume(s.key); return; }
    const ids = this.pool(c).map(q => q.id);
    if (!ids.length) { UI.toast(c.wrongOnly ? '이 카드에 틀린 문제가 아직 없어요' : '이 카드 교재에 문제가 없어요. 교재를 추가해 주세요'); Prog.save(); UI.render(); return; }
    Side.open(Side.make({ key: this.skey(id), kind: 'card', cardId: id, ids, study: c.study, label: this.title(c) }));
  },
  nextRound(id) { const c = this.get(id); if (!c) return; c.round = (c.round || 1) + 1; c.seed = Math.floor(Math.random() * 1e9); delete Prog.state.sessions[this.skey(id)]; this.open(id); },
  restart(id) { const c = this.get(id); if (!c) return; delete Prog.state.sessions[this.skey(id)]; Prog.save(); },
  // 정렬: 별표 카드가 맨 위, 그 안에서 고른 정렬
  sorted(mode = Prog.state.sort) {
    const key = { recent: c => -(c.at || c.createdAt), created: c => -c.createdAt, custom: c => c.rank ?? 0 }[mode] || (c => -(c.at || c.createdAt));
    return [...this.list].sort((a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0) || key(a) - key(b));
  },
  // 내 마음대로: 같은 별표 묶음 안에서 위·아래로
  move(id, dir) {
    const l = this.sorted('custom'), i = l.findIndex(c => c.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= l.length || !!l[i].star !== !!l[j].star) return;
    l.forEach((c, k) => { c.rank = k; }); [l[i].rank, l[j].rank] = [l[j].rank, l[i].rank]; Prog.save();
  }
};
