/* ── 5. 학습카드 ───────────────────────────────────────────────────
   앱의 중심 단위. 카드 한 장 = "어떤 시험의 어떤 교재를, 어떤 순서·방식으로 푸는지" + 멈춘 자리.
   카드 = { id, title(직접 붙인 이름, 비면 자동), exam, books[](비면 그 시험 교재 전체), subjects[](비면 전체),
            order: 'ordered'(교재 순서)|'random'|'wrong'(오답률 높은 순), wrongOnly(오답 복습), study: 'quiz'|'reading',
            star, rank(내 마음대로 순서), createdAt, at(마지막 학습), round(회독), goal(목표 회독, 기본 3), seed(랜덤 순서) }
   진행 = Prog.state.sessions['card:'+id] (Side 세션) */
const ORDERS = { ordered: '순서대로', type: '유형별', random: '랜덤', weak: '취약도순' };
const ORDER_LABEL = { ...ORDERS, wrong: '오답률 높은 순' };   // 예전 카드 표시용
const MODES = { free: '자율학습', goal: '목표학습' };
const STUDY = { quiz: '문제풀이', reading: '회독' };
const SORTS = { recent: '최근 학습순', created: '생성순', custom: '내 마음대로' };
// 같은 seed면 같은 순서 (랜덤 카드가 이어서 풀 때 순서가 바뀌지 않게)
function seeded(list, seed) {
  let t = seed >>> 0; const rnd = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; };
  const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a;
}
/* 세부 범위 (V4.14.18, 12/19 사용자와 정함): 카드.range = { cat: ['대분류›중분류›…'], year: ['2024'], exam: ['33'] } — 비어 있으면 전체.
   - cat: 분류 나무(대 › 중 › 소 › 세분류, 교재마다 깊이가 달라요)에서 여러 칸을 체크. 위 칸을 체크하면 그 아래 전체.
   - year(출제연도)·exam(출제회차): 여러 개 고르기. 서로 다른 기준끼리는 '그리고'로 걸러요.
   - V4.14.16~17 카드의 large·middle·small·detail·topic 값도 그대로 읽어요. 새 기준은 RANGE에 한 줄 추가. */
const CAT_LV = [q => q.categoryLarge, q => q.categoryMiddle, q => q.categorySmall, q => q.categoryDetail];
const SEP = '›';
const catPath = q => { const out = []; for (const f of CAT_LV) { const v = String(f(q) || '').trim(); if (!v || (v === '미분류' && out.length)) break; out.push(v); } return out.length ? out : [String(q.subject || '기타')]; };
const RANGE = [
  { k: 'cat', label: '분류', test: (q, v) => { const p = catPath(q).join(SEP); return v.some(x => p === x || p.startsWith(x + SEP)); }, text: v => v.length > 2 ? `분류 ${v.length}개` : v.map(x => x.split(SEP).pop()).join('·') },
  { k: 'year', label: '출제연도', of: q => q.year ? String(q.year) : '', text: v => v.length > 2 ? `연도 ${v.length}개` : v.map(x => x + '년').join('·') },
  { k: 'exam', label: '출제회차', of: q => q.exam ? String(q.exam) : '', text: v => v.length > 2 ? `회차 ${v.length}개` : v.map(x => '제' + x + '회').join('·') },
  // 예전 카드 호환 (고르기 창에는 안 나와요)
  ...[['large', q => q.categoryLarge], ['middle', q => q.categoryMiddle], ['small', q => q.categorySmall], ['detail', q => q.categoryDetail], ['topic', q => q.topic]].map(([k, f]) => ({ k, label: k, old: true, of: q => String(f(q) || '') }))
];
const RANGE_BY = Object.fromEntries(RANGE.map(r => [r.k, r]));
const inRange = (q, range, skip) => RANGE.every(r => { const v = range?.[r.k]; return (skip && skip.has(r.k)) || !(v || []).length || (r.test ? r.test(q, v) : v.includes(r.of(q))); });
const rangeCount = range => RANGE.reduce((a, r) => a + ((range && range[r.k]) || []).length, 0);
const rangeText = range => RANGE.filter(r => (range?.[r.k] || []).length).map(r => r.text ? r.text(range[r.k]) : range[r.k].join('·')).join(' · ');
/* 분류 나무: 문제 목록 → [{ path, name, n, kids }] */
function catTree(qs) {
  const root = { kids: new Map() };
  for (const q of qs) { let p = root, path = []; for (const name of catPath(q)) { path.push(name); let n = p.kids.get(name); if (!n) { n = { path: path.join(SEP), name, n: 0, kids: new Map() }; p.kids.set(name, n); } n.n++; p = n; } }
  const out = m => [...m.values()].map(n => ({ ...n, kids: out(n.kids) }));
  return out(root.kids);
}
// 체크 토글: 위 칸이 체크돼 있으면 그 칸을 풀고 형제들을 대신 체크 (고른 칸만 빠지게). 형제가 다 체크되면 위 칸 하나로 합쳐요.
function catToggle(sel, path, tree) {
  const find = (list, p) => { for (const n of list) { if (n.path === p) return n; if (p.startsWith(n.path + SEP)) return find(n.kids, p); } return null; };
  const anc = sel.find(x => path === x || path.startsWith(x + SEP));
  let out = sel.slice();
  if (anc) {
    out = out.filter(x => x !== anc);
    let cur = find(tree, anc);
    while (cur && cur.path !== path) { const next = cur.kids.find(k => path === k.path || path.startsWith(k.path + SEP)); cur.kids.forEach(k => { if (k !== next) out.push(k.path); }); cur = next; }
  } else out = out.filter(x => !x.startsWith(path + SEP)).concat(path);
  const merge = list => { for (const n of list) { merge(n.kids); if (n.kids.length && n.kids.every(k => out.includes(k.path))) { out = out.filter(x => !x.startsWith(n.path + SEP)); if (!out.includes(n.path)) out.push(n.path); } } };
  merge(tree);
  return out;
}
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
    if (c.order === 'type' || c.order === 'weak') {
      const gs = c.order === 'weak' ? Cram.order(Type.of(qs)) : Type.of(qs);   // 취약도순 = 최근 3번 오답률 높은 유형 → 기록 없는 유형 → 다 맞힌 유형
      const per = c.mode === 'goal' && c.order === 'type' && Number(c.perType) > 0 ? Number(c.perType) : 0;
      if (!per) return gs.flatMap(g => g.qs);
      // 목표학습 · 유형별 N문항: 문제가 모자란 유형은 다음 유형에서 채워요
      let short = 0; const out = [];
      for (const g of gs) { const take = Math.min(g.qs.length, per + short); short = per + short - take; out.push(...g.qs.slice(0, take)); }
      return out;
    }
    if (c.order === 'wrong') return qs.sort((a, b) => wrongRateOf(b) - wrongRateOf(a) || hist(b).wrong - hist(a).wrong || byBank(a, b));   // 예전 카드
    return qs.sort(byBank);
  },
  goalOn: c => c.mode === 'goal',
  // 목표일까지 남은 날 (목표학습만)
  daysLeft(c) { if (!c.goalDate) return null; return Math.round((stamp(c.goalDate) - stamp(localDay())) / DAY); },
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
      const scope = ['exam', 'books', 'subjects', 'range', 'order', 'wrongOnly', 'study', 'perType', 'mode'].some(k => JSON.stringify(old[k]) !== JSON.stringify(d[k]));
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
