/* ── 1-B. 시험 · 교재 (책장) ─────────────────────────────────────
   시험 › 과목 › 교재 구조. 교재 하나가 여러 과목을 담을 수 있어요.
   - 시험: { id, name, examDate, subjects[] }
   - 교재: { id, title, source: 'ygn'|'drive'|'phone', subjects[], count, examIds[], builtin?, updatedAt }
   - 학습할 교재: study[examId] = null(전체) | [bookId]
   - 교재 목록·시험 구성은 이 기기(localStorage)에, 교재 문제는 BookStore(Cache Storage)에 저장합니다.
   - 서버 기본 교재(ygn-bank)의 기록은 지금처럼 구글시트로, 그 밖의 교재 기록은 이 기기(LocalHist)에 저장합니다.
   다음 단계(구글 로그인)에서 BookStore·LocalHist 저장 위치만 사용자 드라이브로 바꾸면 됩니다.
   ──────────────────────────────────────────────────────────────── */
const SHELF_KEY = 'yeolgong-v43-shelf', BOOK_KEY = id => 'yeolgong-v43-book-' + id, FLASH_KEY = 'yeolgong-v43-flash', LHIST_KEY = 'yeolgong-book-history';
const DEFAULT_SUBJECTS = [...CFG.subjects];
const SRC = { ygn: '열공노트', drive: '구글 시트', phone: '휴대폰' };
const BUILTIN_BOOK = 'ygn-bank';
const BUILTIN_TITLE = '손해사정사 1차 기출문제집';
/* 교재 표지: 열공노트 교재는 서버가 보내 준 표지, 사용자가 고른 사진은 '내 표지'(서버 업데이트로 덮어쓰지 않음).
   없으면 제목으로 기본 표지를 그려요. 기기(localStorage)에 작은 이미지로 저장합니다. */
const COVER_KEY = id => 'yeolgong-cover-' + id;
const Covers = {
  mem: new Map(),
  rec(id) { if (!this.mem.has(id)) this.mem.set(id, load(COVER_KEY(id), null)); return this.mem.get(id); },
  get(id) { const c = this.rec(id); return c && c.src || ''; },
  mine(id) { const c = this.rec(id); return !!(c && c.by === 'user'); },
  set(id, src, by = 'ygn') { if (!src) return this.del(id); const v = { src, by }; if (!store(COVER_KEY(id), v)) throw Error('기기 저장 공간이 부족해요'); this.mem.set(id, v); },
  del(id) { this.mem.set(id, null); try { localStorage.removeItem(COVER_KEY(id)); } catch (e) {} },
  fromServer(id, src) { if (!this.mine(id)) try { this.set(id, src, 'ygn'); } catch (e) { console.warn('[열공노트] 표지 저장 실패', e); } },
  // 휴대폰 사진 → 360×480 안으로 줄인 JPEG
  async fromFile(file) {
    if (!/^image\//.test(file.type || '')) throw Error('이미지 파일을 골라 주세요.');
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(Error('이미지를 읽지 못했어요.')); i.src = url; });
      const k = Math.min(1, 360 / img.naturalWidth, 480 / img.naturalHeight), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.82);
    } finally { URL.revokeObjectURL(url); }
  }
};
/* 열공노트 교재 찾기 목록의 표지 (받기 전 미리보기). { id: { cv, src } } — 메모리 + Cache Storage(yg-cat-covers). */
const CatCovers = {
  mem: new Map(), busy: false, off: false, CACHE: 'yg-cat-covers',
  get(c) { const h = c && this.mem.get(c.id); return c && c.cover || (h && h.cv === c.cv ? h.src : ''); },
  async box() { try { return window.caches ? await caches.open(this.CACHE) : null; } catch (e) { return null; } },
  url(id) { return new URL('__catcover/' + encodeURIComponent(id), location.href).href; },
  async load(list) {
    if (this.off || !LIVE) return;
    if (this.busy) { this.again = list; return; } this.busy = true;
    try {
      const need = (list || []).filter(c => c.cv && !c.cover && (this.mem.get(c.id) || {}).cv !== c.cv), box = await this.box(), miss = [];
      for (const c of need) {   // 기기에 저장해 둔 표지부터
        let hit = null; try { const r = box && await box.match(this.url(c.id)); hit = r && await r.json(); } catch (e) {}
        if (hit && hit.cv === c.cv) this.mem.set(c.id, hit); else miss.push(c);
      }
      if (need.length !== miss.length) this.paint();
      for (let i = 0; i < miss.length; i += 8) {   // 바뀐 표지만 8개씩
        let got; try { got = await Api.call('getCovers', miss.slice(i, i + 8).map(c => c.id)); } catch (e) { console.warn('[열공노트] 표지 받기 실패', e); if (/알 수 없는 요청/.test(e && e.message || '')) this.off = true; break; }
        for (const [id, v] of Object.entries(got || {})) { if (!v) continue; this.mem.set(id, v); try { box && await box.put(this.url(id), new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })); } catch (e) {} }
        this.paint();
      }
    } finally { this.busy = false; }
    if (this.again) { const a = this.again; this.again = null; this.load(a); }
  },
  // 표지만 바꿔 끼워요 (목록 전체를 다시 그리면 스크롤·입력이 흔들려서)
  paint() {
    for (const el of document.querySelectorAll('#find-list .store-item[data-id]')) {
      const c = (Catalog.list || []).find(x => x.id === el.dataset.id), src = this.get(c), cv = el.querySelector('.cover');
      if (src && cv && !cv.classList.contains('img')) cv.outerHTML = coverHtml({ id: c.id, title: c.title }, 'sm', src);
    }
  }
};
const isLocalQ = q => !!q && q.bookId && q.bookId !== BUILTIN_BOOK;

/* 교재 문제 저장소: 메모리에 올려 두고(화면은 동기로 읽음) Cache Storage에 보관. 안 되면 localStorage. */
const BookStore = {
  mem: new Map(), loaded: null,
  url: id => new URL('__books/' + encodeURIComponent(id) + '.json', location.href).href,
  async cache() { try { return window.caches ? await caches.open('yg-data-books') : null; } catch (e) { return null; } },
  load() {
    return this.loaded || (this.loaded = (async () => {
      try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch (e) {}
      const c = await this.cache();
      for (const b of Shelf.data.books) {
        if (b.builtin) continue;
        let rows = null;
        if (c) { try { const r = await c.match(this.url(b.id)); if (r) rows = await r.json(); } catch (e) {} }
        if (!rows) rows = load(BOOK_KEY(b.id), null);
        if (!Array.isArray(rows) || !rows.length) rows = this.demo(b.id, b.title) || rows;
        if (Array.isArray(rows)) this.mem.set(b.id, rows);
      }
    })());
  },
  get(id) { const m = this.mem.get(id); if (m && m.length) return m; const d = this.demo(id); if (d) this.mem.set(id, d); return d || m || []; },
  // 테스트웹: 미리 넣어 둔 교재는 저장이 안 되거나 지워져도 다시 만들어요 (교재 받기와 같은 문제 id)
  demo(id, title) {
    const r = !LIVE && window.YG_DEMO_BOOKS && window.YG_DEMO_BOOKS[id]; if (!r) return null;
    const n = Importer.normalize(Importer.table(r.rows)); Importer.applyNotes(n.ok, r.notes);
    return n.ok.map((q, i) => ({ ...q, id: id + '::' + (q.id || i + 1), source: q.source || title || r.title }));
  },
  async put(id, rows) {
    const c = await this.cache();
    if (c) { try { await c.put(this.url(id), new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json' } })); try { localStorage.removeItem(BOOK_KEY(id)); } catch (e) {} this.mem.set(id, rows); return; } catch (e) {} }
    if (!store(BOOK_KEY(id), rows) && !(!LIVE && window.YG_DEMO_BOOKS && window.YG_DEMO_BOOKS[id])) throw Error('기기 저장 공간이 부족해요. 문제 수를 줄여 주세요.');
    this.mem.set(id, rows);
  },
  async del(id) { this.mem.delete(id); try { localStorage.removeItem(BOOK_KEY(id)); } catch (e) {} const c = await this.cache(); if (c) try { await c.delete(this.url(id)); } catch (e) {} }
};

/* 서버 교재가 아닌 문제의 학습 기록 (기기 저장). 서버 기록과 합쳐서 화면에 넘깁니다. */
const LocalHist = {
  data: load(LHIST_KEY, {}), server: {},
  merged() { return { ...this.server, ...this.data }; },
  apply(e) {
    const h = this.data;
    if (e.action === 'reset') {
      for (const k of Object.keys(h)) if (resetMatch(k, e, h[k].subject)) { if (h[k].bookmark) h[k] = { ...blankHist(), subject: h[k].subject, bookmark: true }; else delete h[k]; }
    } else {
      const q = Store.byId.get(e.questionId); if (!q) throw Error('문항 없음');
      const x = h[q.id] = { ...blankHist(), ...h[q.id], subject: q.subject };
      if (e.action === 'read') x.read++;
      else if (e.action === 'bookmark_on') x.bookmark = true;
      else if (e.action === 'bookmark_off') x.bookmark = false;
      else if (isCorrect(q, e.selected)) { x.correct++; x.streak++; }
      else { x.wrong++; x.streak = 0; if (e.selected === null) x.unanswered = (x.unanswered || 0) + 1; }
    }
    if (!store(LHIST_KEY, h)) throw Error('기기 저장 공간이 부족해요');
  },
  drop(bookId) { for (const k of Object.keys(this.data)) if (k.startsWith(bookId + '::')) delete this.data[k]; store(LHIST_KEY, this.data); }
};

/* 서버 호출 연결: 교재 API 추가 + 기록을 서버 교재/기기 교재로 나눠 보냄 */
Object.assign(JSON_API, { getCatalog: 'getCatalogV4', getCovers: 'getCoversV4', getBookInfo: 'getBookInfoV4', getBook: 'getBookV4', importSheet: 'importSheetV4' });
const apiCall0 = Api.call.bind(Api);
Api.call = function (name, ...args) {
  if (name === 'getStudyData') return Promise.all([apiCall0(name, ...args), BookStore.load()]).then(([d]) => { LocalHist.server = d && d.history || {}; if (d) d.history = LocalHist.merged(); return d; });
  if (name === 'recordStudy') {
    const e = args[0];
    const local = e.action === 'reset' ? e.bookId && e.bookId !== BUILTIN_BOOK : isLocalQ(Store.byId.get(e.questionId));
    if (local) return new Promise((ok, fail) => { try { LocalHist.apply(e); ok(LocalHist.merged()); } catch (x) { fail(x); } });
    if (e.action === 'reset' && !e.bookId) try { LocalHist.apply(e); } catch (x) {}  // 교재별 초기화(기본 교재)는 서버 기록만
    return apiCall0(name, ...args).then(h => { LocalHist.server = h || {}; return LocalHist.merged(); });
  }
  return apiCall0(name, ...args);
};
/* 시험·교재 목록 (이 기기). current = 마지막으로 쓴 시험 (학습카드 추가·교재 추가의 기본 선택값일 뿐, 화면을 거르지 않아요) */
const Shelf = {
  data: null,
  init() {
    const d = load(SHELF_KEY, null);
    // 새로 설치한 기기: 시험·교재 없이 시작 (첫 실행 안내에서 시험을 골라요). 예전부터 쓰던 기기는 기존 기본값 그대로
    const fresh = !d && ![CFG.keys.prefs, 'yeolgong-retry-order-test-v9-plan-live', 'yeolgong-goal-live-v1'].some(k => { try { return localStorage.getItem(k) !== null; } catch (e) { return false; } });
    if (fresh) { this.data = { exams: [], books: [], current: null }; this.save(); }
    else this.data = d && Array.isArray(d.exams) ? d : {
      exams: [{ id: 'e1', name: '손해사정사 1차', examDate: load(CFG.keys.prefs, {}).examDate || '', subjects: [...DEFAULT_SUBJECTS] }],
      books: [{ id: BUILTIN_BOOK, title: BUILTIN_TITLE, source: 'ygn', builtin: true, subjects: [...DEFAULT_SUBJECTS], count: 0, examIds: ['e1'], updatedAt: Date.now() }],
      current: 'e1'
    };
    this.data.exams = this.data.exams.filter(e => e.name);  // V4.13 이하 첫 실행에서 생긴 이름 없는 시험 정리
    delete this.data.study; delete this.data.fresh;
    if (!this.exam()) this.data.current = this.data.exams[0]?.id || null;
  },
  save() { store(SHELF_KEY, this.data); },
  exam(id = this.data.current) { return id ? this.data.exams.find(e => e.id === id) : undefined; },
  book(id) { return this.data.books.find(b => b.id === id); },
  booksOf(examId = this.data.current) { return this.data.books.filter(b => b.examIds.includes(examId)); },
  // 서버 문제(기본 교재) + 기기에 저장한 교재 문제를 합칩니다
  merge(serverQs) {
    const out = [], b0 = this.book(BUILTIN_BOOK);
    if (b0) { serverQs.forEach(q => out.push({ ...q, bookId: BUILTIN_BOOK })); b0.count = serverQs.length; b0.subjects = [...new Set(serverQs.map(q => q.subject))]; }
    this.bankServer = serverQs;
    for (const b of this.data.books) if (!b.builtin) BookStore.get(b.id).forEach(q => out.push({ ...q, bookId: b.id }));
    return out;
  },
  // 데이터가 바뀌면 저장 후 다시 열어 모든 화면·학습 위치를 새 기준으로 맞춥니다
  // 저장 후 화면을 다시 구성합니다 (새로고침 없이 → 미리보기 창처럼 저장소가 막힌 곳에서도 동작)
  commit(msg) {
    this.save(); try { if (msg) sessionStorage.setItem(FLASH_KEY, msg); } catch (e) {}
    UI.sheet = null; this.init();  // 첫 실행 '교재 추가' 단계였으면 안내 화면으로 돌아가요 (Onboard.onShelf)
    try { Onboard.onShelf(); boot0({ questions: this.bankServer || [], history: Store.history || {}, plan: null }); }
    catch (e) { console.error('[열공노트] 다시 구성 실패', e); location.reload(); }
  },
  // 책장에 있지만 문제가 비어 있는 열공노트 교재(다시 로그인·기기 변경)를 문제 서버에서 다시 받아요
  async refill() {
    if (!LIVE || this.refilling) return;
    const tried = this.tried || (this.tried = new Set());  // 실패한 교재는 앱을 다시 열 때까지 또 받지 않아요
    const miss = this.data.books.filter(b => !b.builtin && b.source === 'ygn' && !tried.has(b.id) && !BookStore.get(b.id).length);
    if (!miss.length) return;
    miss.forEach(b => tried.add(b.id));
    this.refilling = true; let n = 0;
    for (const b of miss) { try { await Catalog.get({ id: b.id, title: b.title, ver: b.ver }, null); n++; } catch (e) { console.warn('[열공노트] 교재 다시 받기 실패', b.id, e); } }
    this.refilling = false;
    if (n) { this.save(); try { boot0({ questions: this.bankServer || [], history: Store.history || {}, plan: null }); } catch (e) { console.error(e); } }
  },
  flash() { const m = sessionStorage.getItem(FLASH_KEY); if (m) { sessionStorage.removeItem(FLASH_KEY); setTimeout(() => UI.toast(m), 50); } },
  dday(e = this.exam()) { return e && e.examDate ? Math.ceil((stamp(e.examDate) - stamp(localDay())) / DAY) : null; },
  ddayText(e) { const d = this.dday(e); return d === null ? '시험일 미정' : d > 0 ? 'D-' + d : d === 0 ? 'D-DAY' : 'D+' + (-d); },
  // 홈 맨 위 D-day: 오늘 이후 가장 가까운 시험
  nearest() { return this.data.exams.map(e => ({ e, d: this.dday(e) })).filter(x => x.d !== null && x.d >= 0).sort((a, b) => a.d - b.d)[0] || null; },
  addExam(name) {
    const old = this.data.exams.find(e => e.name === name); if (old) return old.id;
    const id = 'e' + Date.now().toString(36); this.data.exams.push({ id, name, examDate: '', subjects: [] }); return id; },
  linkBook(bookId, examId, on) {
    const b = this.book(bookId), e = this.exam(examId); if (!b || !e) return;
    b.examIds = on ? [...new Set([...b.examIds, examId])] : b.examIds.filter(x => x !== examId);
    if (on) e.subjects = [...new Set([...e.subjects, ...b.subjects])];
  },
  removeBook(id) {
    this.data.books = this.data.books.filter(b => b.id !== id);
    if (id !== BUILTIN_BOOK) BookStore.del(id);  // 푼 기록(LocalHist)은 남겨서 다시 추가하면 이어집니다
    Covers.del(id);
  },
  // 교재 저장 (새 교재 또는 같은 id 교재 업데이트). opt: { id, ver, catalogId }
  async addImported(title, source, qs, examId, opt = {}) {
    const id = opt.id || source + '-' + Date.now().toString(36);
    const subjects = [...new Set(qs.map(q => q.subject))];
    const rows = qs.map((q, i) => ({ ...q, id: id + '::' + (q.id || i + 1), source: q.source || title }));
    await BookStore.put(id, rows);
    const old = this.book(id), meta = { id, title, source, subjects, count: rows.length, examIds: old ? old.examIds : [], ver: opt.ver || '', desc: opt.desc || '', author: opt.author || '', updatedAt: Date.now() };
    if (old) Object.assign(old, meta); else this.data.books.push(meta);
    if (examId) this.linkBook(id, examId, true);
    return id;
  }
};
Shelf.init();

/* 휴대폰 파일 → 문제 목록 (CSV · JSON · 엑셀). 열 이름은 한글·영문 둘 다 받아요. */
const IMPORT_COLS = {
  subject: ['subject', '과목'], question: ['question', '문제', '지문'], option1: ['option1', '보기1', '①'], option2: ['option2', '보기2', '②'], option3: ['option3', '보기3', '③'], option4: ['option4', '보기4', '④'], option5: ['option5', '보기5', '⑤'],
  answer: ['answer', '정답'], explanationText: ['explanationText', 'explanation', '해설', '상세해설'], summary: ['summary', '핵심이론', '핵심정리'], year: ['year', '연도'], exam: ['exam', '회차'], number: ['number', '번호'],
  topic: ['topic', '유형', '세부유형'], categoryLarge: ['categoryLarge', '대분류'], categoryMiddle: ['categoryMiddle', '중분류'], categorySmall: ['categorySmall', '소분류'], categoryDetail: ['categoryDetail', '세분류'], id: ['id', '문항ID'],
  explanation1: ['explanation1', '해설1'], explanation2: ['explanation2', '해설2'], explanation3: ['explanation3', '해설3'], explanation4: ['explanation4', '해설4'], explanation5: ['explanation5', '해설5']
};
const jsonish = (v, d) => { if (v && typeof v === 'object') return v; try { const j = JSON.parse(String(v || '')); return j && typeof j === 'object' ? j : d; } catch (e) { return d; } };
const Importer = {
  csv(text) {
    const rows = []; let row = [], cell = '', q = false;
    text = text.replace(/^\uFEFF/, '');
    const first = text.split(/\r?\n/, 1)[0], sep = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';  // 엑셀·시트에서 복사하면 탭으로 구분됨
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return this.table(rows.filter(r => r.some(x => String(x).trim())));
  },
  table(rows) {
    if (rows.length < 2) throw Error('제목 줄과 문제 줄이 있어야 해요.');
    const head = rows[0].map(h => String(h).trim()), ix = {};
    for (const [k, names] of Object.entries(IMPORT_COLS)) { const i = head.findIndex(h => names.some(n => n.toLowerCase() === h.toLowerCase())); if (i >= 0) ix[k] = i; }
    const miss = ['subject', 'question', 'answer'].filter(k => ix[k] === undefined);  // 보기 열이 없으면 주관식
    if (miss.length) throw Error('필요한 열이 없어요: ' + miss.map(k => IMPORT_COLS[k][1]).join(', '));
    return rows.slice(1).map(r => Object.fromEntries(Object.entries(ix).map(([k, i]) => [k, r[i] ?? ''])));
  },
  json(text) { const j = JSON.parse(text.replace(/^﻿/, '')); const list = Array.isArray(j) ? j : j.questions; if (!Array.isArray(list)) throw Error('JSON에 문제 목록(questions)이 없어요.'); return list; },
  /* V4.14 핵심정리 탭 (유형별 정리): 열 = 대분류 | 중분류 | 유형 | 핵심정리 (대·중분류는 선택, 한 유형에 여러 줄 가능)
     문제의 '유형' 이름으로 찾아 그 유형 문제마다 q.typeNote(유형 공통)로 붙여요. 탭에 적은 순서 = 이론학습 순서(q.noteOrder). 서버 applyNotes_와 같은 규칙
     문제 줄의 '핵심정리' 칸(q.summary)은 그 문제에만 나오는 정리예요. 둘 다 있으면 풀이 화면에 둘 다 보여요 (2026-12-18 결정) */
  notes(rows) {
    if (!rows || rows.length < 2) return [];
    const h = rows[0].map(x => String(x).trim().toLowerCase()), f = names => h.findIndex(x => names.includes(x));
    const L = f(['대분류', 'categorylarge']), M = f(['중분류', 'categorymiddle']), T = f(['유형', '세부유형', 'topic']), X = f(['핵심이론', '핵심정리', '내용', 'summary', '정리']), O = f(['순서', '번호', 'order', 'no']);
    if (T < 0 || X < 0) return [];
    // '순서' 열(선택): 숫자가 있으면 그 순서로, 비어 있으면 숫자 있는 줄 뒤에 적힌 순서대로
    const num = r => { const v = parseFloat(String(O < 0 ? '' : r[O] ?? '').replace(/[^\d.]/g, '')); return isNaN(v) ? Infinity : v; };
    return rows.slice(1).map((r, i) => ({ large: L < 0 ? '' : String(r[L] ?? '').trim(), middle: M < 0 ? '' : String(r[M] ?? '').trim(), topic: String(r[T] ?? '').trim(), text: String(r[X] ?? '').trim(), o: num(r), i }))
      .filter(n => n.topic && n.text).sort((a, b) => (a.o - b.o) || (a.i - b.i));
  },
  applyNotes(qs, rows) {
    const notes = this.notes(rows); if (!notes.length) return qs;
    for (const q of qs) {
      const same = notes.map((n, i) => [n, i]).filter(([n]) => n.topic === String(q.topic || '').trim());
      // 대·중분류까지 맞는 줄을 먼저, 없으면 유형 이름만 같은 줄 (한 유형이 여러 중분류에 걸쳐 있어도 핵심정리가 다 붙게)
      const exact = same.filter(([n]) => (!n.middle || n.middle === q.categoryMiddle) && (!n.large || n.large === q.categoryLarge)), hit = exact.length ? exact : same;
      if (hit.length) { const n0 = hit[0][0]; q.typeNote = hit.map(([n]) => n.text).join('\n\n'); q.noteOrder = hit[0][1]; q.typeLarge = n0.large || q.categoryLarge; q.typeMiddle = n0.middle || q.categoryMiddle; }  // 핵심이론 탭 = 유형 목록 (탭 줄의 대·중분류로 묶어요, 12/18 결정)
    }
    return qs;
  },
  // 엑셀: 첫 탭 = 문제, '핵심정리' 탭이 있으면 같이 읽어요
  async xlsxBook(buf) {
    await this.lib();
    const wb = XLSX.read(buf, { type: 'array' }), name = wb.SheetNames.find(n => ['핵심이론', '핵심정리'].includes(String(n).trim()));
    return { list: this.table(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })), notes: name ? XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' }) : [] };
  },
  async lib() {
    if (!window.XLSX) await new Promise((ok, fail) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = () => fail(Error('엑셀 읽기 도구를 불러오지 못했어요. 인터넷 연결을 확인하거나 CSV로 저장해 올려 주세요.')); document.head.appendChild(s); });
  },
  // 앱 문제 형식으로 정리. 오류 줄은 건너뛰고 몇 번째 줄인지 알려 줍니다.
  normalize(list) {
    const ok = [], errors = [], yr = new Date().getFullYear();
    list.forEach((r, i) => {
      try {
        if (!String(r.subject || '').trim() || !String(r.question || '').trim()) throw Error('과목·문제가 비어 있어요');
        const raw = Array.isArray(r.answerTexts) && r.answerTexts.length ? r.answerTexts.join('|') : Array.isArray(r.acceptedAnswers) ? r.acceptedAnswers.join(',') : r.answer;
        const shape = QShape.build(Array.isArray(r.options) ? r.options : [1, 2, 3, 4, 5].map(n => r['option' + n]), raw,
          Array.isArray(r.explanations) ? r.explanations : [1, 2, 3, 4, 5].map(n => r['explanation' + n]));
        ok.push({ id: String(r.id || i + 1), subject: String(r.subject).trim(), year: Number(r.year) || yr, exam: Number(r.exam) || 1, number: Number(r.number) || i + 1,
          topic: String(r.topic || ''), categoryLarge: String(r.categoryLarge || '미분류'), categoryMiddle: String(r.categoryMiddle || '미분류'), categorySmall: String(r.categorySmall || ''), categoryDetail: String(r.categoryDetail || ''),
          question: String(r.question).trim(), ...shape,
          reference: String(r.reference || ''), source: String(r.source || ''), explanationText: String(r.explanationText || ''), summary: String(r.summary || '').trim(), ...(r.typeNote ? { typeNote: String(r.typeNote) } : {}), ...(r.noteOrder != null ? { noteOrder: +r.noteOrder } : {}), ...(r.typeLarge ? { typeLarge: String(r.typeLarge), typeMiddle: String(r.typeMiddle || '') } : {}), keywords: jsonish(r.keywords, []), highlights: jsonish(r.highlights, {}) });
      } catch (e) { errors.push(`${i + 2}번째 줄: ${e.message}`); }
    });
    return { ok, errors };
  },
  // 한국어 엑셀에서 저장한 CSV는 EUC-KR인 경우가 많아 UTF-8로 안 읽히면 EUC-KR로 다시 읽습니다
  decode(bytes) { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { try { return new TextDecoder('euc-kr').decode(bytes); } catch (e2) { return new TextDecoder().decode(bytes); } } },
  async fromBytes(name, bytes) {
    name = name.toLowerCase();
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4B;  // xlsx는 zip 형식
    if (isZip || /\.xlsx?$/.test(name)) { const { list, notes } = await this.xlsxBook(bytes), r = this.normalize(list); this.applyNotes(r.ok, notes); return r; }
    const list = name.endsWith('.json') ? this.json(this.decode(bytes)) : /\.(csv|tsv|txt)$/.test(name) || !/\.[a-z0-9]+$/.test(name) ? this.csv(this.decode(bytes)) : (() => { throw Error('엑셀(.xlsx), CSV, JSON 파일만 올릴 수 있어요.'); })();
    return this.normalize(list);
  },
  async read(file) { return this.fromBytes(file.name, new Uint8Array(await file.arrayBuffer())); },
  text(t) { t = String(t || '').trim(); if (!t) throw Error('붙여 넣은 내용이 없어요.'); return this.normalize(t[0] === '[' || t[0] === '{' ? this.json(t) : this.csv(t)); },
  template() {
    // 핵심정리 = 이 문제에만 나오는 정리(선택). 유형 공통 정리는 엑셀 양식의 '핵심정리' 탭에(이론학습에는 유형마다 하나씩).
    // 상세해설 = 교재 원문 해설, 해설1~5 = 선지(보기)별 해설(함정 포인트도 여기에). 쓰지 않는 칸은 비워 두면 돼요.
    const head = ['과목', '문제', '보기1', '보기2', '보기3', '보기4', '보기5', '정답', '핵심이론', '상세해설', '해설1', '해설2', '해설3', '해설4', '해설5', '연도', '회차', '번호', '대분류', '중분류', '유형', 'id'];
    const ex = [['보험업법', '보험업법상 보험회사에 관한 설명으로 옳은 것은? (4지선다: 보기5·해설5는 비워 두기)', '첫 번째 보기', '두 번째 보기', '세 번째 보기', '네 번째 보기', '', '3', '이 문제에만 나오는 정리 (선택)', '교재에 실린 해설 원문을 그대로', '①이 틀린 이유', '②가 틀린 이유', '③이 맞는 이유', '④가 틀린 이유', '', '2024', '47', '1', '보험업', '보험회사', '자본금', 'A001'],
      ['보험업법', '5지선다 예시: 옳지 않은 것은?', '보기 1', '보기 2', '보기 3', '보기 4', '보기 5', '5', '', '', '보기1 해설', '보기2 해설', '보기3 해설', '보기4 해설', '보기5 해설', '2024', '47', '2', '보험업', '보험회사', '', 'A002'],
      ['보험업법', '주관식 예시: 보험업법상 보험회사의 최저 자본금은? (보기 칸을 모두 비우면 주관식, 정답이 여러 개면 | 로 구분)', '', '', '', '', '', '300억원|300억', '', '주관식은 상세해설 칸만 써도 돼요', '', '', '', '', '', '2024', '47', '3', '보험업', '보험회사', '', 'A003']];
    const csv = [head, ...ex].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    return '\uFEFF' + csv;  // BOM: 엑셀에서 한글이 깨지지 않게
  }
};

/* ── 구글 시트 링크로 가져오기 ──
   앱은 아직 구글 로그인이 없어서, 내 Apps Script 서버(Code.gs importSheetV4)가 시트를 대신 읽어 옵니다.
   서버 실행 계정이 열 수 있는 시트(내 드라이브 시트, 링크 공유 시트)만 가져올 수 있어요.
   다음 단계(구글 로그인)에서는 이 부분만 사용자 드라이브 직접 읽기로 바꿉니다. */
const SheetLink = {
  id(url) { const m = String(url || '').match(/\/d\/([\w-]{20,})/) || String(url || '').trim().match(/^([\w-]{25,})$/); return m ? m[1] : ''; },
  async read(url) {
    if (!LIVE) throw Error('서버에 연결된 앱에서만 쓸 수 있어요.');
    if (!this.id(url)) throw Error('구글 시트 주소(https://docs.google.com/spreadsheets/d/…)를 붙여 넣어 주세요.');
    const r = await Api.call('importSheet', String(url).trim());
    const n = Importer.normalize(Importer.table(r.rows)); Importer.applyNotes(n.ok, r.notes);
    return { title: r.title, ...n };
  }
};
/* 열공노트 제공 교재 목록 (관리자 드라이브의 '열공노트 교재' 폴더 + 예전 '교재목록' 탭 → Code.gs getCatalogV4).
   V4.14.16: 교재가 많아져 느려진 문제 → ① 지난번 목록을 기기에 두고 바로 보여 준 뒤 새 목록으로 바꿈
   ② 목록은 표지 없이(lite) 받고, 표지는 CatCovers가 바뀐 것만 8개씩 따로 받아 기기(Cache Storage)에 저장
   ③ 서버가 아직 정리 중인 새 교재(pending)가 있으면 잠시 뒤 다시 받기 */
const CAT_KEY = 'yg-cat-list';
const Catalog = {
  list: load(CAT_KEY, null), error: '', loading: false, tries: 0,
  async fetch(fresh) {
    if (this.loading) return; this.loading = true; this.error = '';
    try {
      if (!LIVE && window.YG_DEMO_CATALOG) { this.list = window.YG_DEMO_CATALOG; this.loading = false; return true; }
      if (!LIVE) throw Error('서버에 연결해야 교재 목록을 볼 수 있어요.');
      const r = await Api.call('getCatalog', { lite: true, fresh: !!fresh });
      this.list = r.books || [];
      store(CAT_KEY, this.list.map(({ cover, ...x }) => x));   // 표지 이미지는 빼고 저장 (작게)
      if (r.pending && this.tries++ < 4) setTimeout(() => this.fetch().then(() => UI.render()), 3000); else if (!r.pending) this.tries = 0;
    }
    catch (e) { if (this.list && this.list.length) console.warn('[열공노트] 교재 목록 새로 받기 실패, 지난 목록 사용', e); else this.error = e.message || String(e); this.loading = false; return false; }
    this.loading = false; return true;
  },
  fresh: false,   // 이번 실행에서 서버 목록을 받았는지 (지난 목록만 보이는 중이면 false)
  ensure() { if (!this.fresh && !this.loading) { this.fresh = true; setTimeout(() => this.fetch().then(() => UI.render()), 0); } },
  async get(item, examId) {
    if (item.builtin) {
      if (!Shelf.book(BUILTIN_BOOK)) Shelf.data.books.unshift({ id: BUILTIN_BOOK, title: item.title || BUILTIN_TITLE, source: 'ygn', builtin: true, subjects: [...new Set((Shelf.bankServer || []).map(q => q.subject))], count: (Shelf.bankServer || []).length, examIds: [], updatedAt: Date.now() });
      Shelf.linkBook(BUILTIN_BOOK, examId, true); return { count: (Shelf.bankServer || []).length };
    }
    const r = !LIVE && window.YG_DEMO_BOOKS && window.YG_DEMO_BOOKS[item.id] || await Api.call('getBook', item.id), n = Importer.normalize(Importer.table(r.rows)); Importer.applyNotes(n.ok, r.notes);
    if (!n.ok.length) throw Error('교재에 읽을 수 있는 문제가 없어요. ' + (n.errors[0] || ''));
    await Shelf.addImported(r.title || item.title, 'ygn', n.ok, Shelf.book(item.id) ? null : examId, { id: item.id, ver: item.ver || r.ver, desc: r.desc || item.desc, author: r.author || item.author || '' });
    if ('cover' in r) Covers.fromServer(item.id, r.cover);
    return { count: n.ok.length, errors: n.errors.length };
  }
};
