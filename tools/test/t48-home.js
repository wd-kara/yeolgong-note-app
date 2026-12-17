// V4.8.0 홈 오늘 카드 · 5분 학습 · 첫 실행 안내 (jsdom): node tools/test/t48-home.js <www 폴더> <통합 Code.gs>
// 서버 쪽은 진짜 Code.gs를 가짜 DriveApp·SpreadsheetApp 위에서 돌려 getCatalogV4·getBookV4 결과를 앱에 넘깁니다.
// 가짜: Capacitor(GoogleAuth·CapacitorHttp), 공개 문제 서버, 구글 드라이브·시트 API
const fs = require('fs'), path = require('path');
const { JSDOM, ResourceLoader, VirtualConsole } = require(process.env.JSDOM || '/tmp/pwt/node_modules/jsdom');
const APP = process.argv[2], code = fs.readFileSync(process.argv[3], 'utf8');
const seedSrc = code.slice(code.indexOf('function seedQuestions_()'), code.indexOf('function activatePendingQuestion39'));
const base = new Function(seedSrc + '\nreturn seedQuestions_();')().map(q => ({ ...q, acceptedAnswers: [q.answer] }));
const questions = [...base,
  { ...base[0], id: 'T5', number: 91, question: '5지선다 문제', options: ['가', '나', '다', '라', '마'], answer: 5, acceptedAnswers: [5], explanations: ['1', '2', '3', '4', '5'], shuffleSafe: false },
  { ...base[0], id: 'TS', number: 92, question: '주관식: 최저 자본금은?', type: 'subjective', options: [], answer: 1, acceptedAnswers: [1], answerTexts: ['300억원', '300억'], explanations: [] }];
const PUB = 'https://script.google.com/macros/s/AKfyPUBLIC_1/exec';
const calls = [];
const GAS = require('./gas-fake.js');
const gs = GAS.load(code);
const server = {
  getQuestionsPublic(qver) { return JSON.stringify({ qver: 'v1', questions: qver === 'v1' ? null : questions }); },
  getCatalogV4: () => gs.getCatalogV4(), getBookV4: id => gs.getBookV4(id)
};
// 가짜 드라이브
let nextId = 1; const files = {}; // id -> {name,mimeType,parents,content,trashed}
let sheetRows = {}; let authState = { granted: false, fail: false };
const J = (o, status = 200) => ({ ok: status < 400, status, json: async () => o, text: async () => JSON.stringify(o) });
async function fakeFetch(url, opt = {}) {
  url = String(url); const m = opt.method || 'GET';
  if (url === PUB) { const req = JSON.parse(opt.body); calls.push('pub:' + req.fn); if (req.key) throw Error('key leaked to public'); return J({ ok: true, result: server[req.fn](...req.args) }); }
  if (url.startsWith('https://www.googleapis.com') || url.startsWith('https://sheets.googleapis.com')) {
    if (!/Bearer tok-/.test(opt.headers && opt.headers.Authorization || '')) return J({ error: { message: 'no auth' } }, 401);
    calls.push(m + ' ' + url.replace(/\?.*/, '').replace('https://', ''));
    const u = new URL(url);
    if (u.pathname === '/oauth2/v3/userinfo') return J({ email: 'kim@gmail.com' });
    if (u.pathname === '/drive/v3/files' && m === 'GET') {
      const q = u.searchParams.get('q'), name = q.match(/name = '([^']*)'/)[1], parent = (q.match(/'([^']*)' in parents/) || [])[1];
      return J({ files: Object.entries(files).filter(([, f]) => f.name === name && !f.trashed && (!parent || f.parents.includes(parent))).map(([id]) => ({ id })) });
    }
    if (u.pathname === '/drive/v3/files' && m === 'POST') { const b = JSON.parse(opt.body), id = 'f' + nextId++; files[id] = { ...b, parents: b.parents || ['root'] }; return J({ id }); }
    let mm;
    if ((mm = u.pathname.match(/^\/drive\/v3\/files\/(\w+)$/))) {
      const f = files[mm[1]]; if (!f) return J({ error: { message: 'nf' } }, 404);
      if (m === 'PATCH') { f.parents = [u.searchParams.get('addParents')]; return J({ id: mm[1] }); }
      if (u.searchParams.get('alt') === 'media') return J(JSON.parse(f.content));
      return J({ id: mm[1], trashed: !!f.trashed });
    }
    if ((mm = u.pathname.match(/^\/upload\/drive\/v3\/files\/(\w+)$/))) { files[mm[1]].content = opt.body; return J({ id: mm[1] }); }
    if (u.pathname === '/upload/drive/v3/files') {
      const parts = opt.body.split(/--yg\w+/); const meta = JSON.parse(parts[1].split('\r\n\r\n')[1]); const content = parts[2].split('\r\n\r\n')[1].replace(/\r\n$/, '');
      const id = 'f' + nextId++; files[id] = { ...meta, content }; return J({ id });
    }
    if (u.pathname === '/v4/spreadsheets' && m === 'POST') { const id = 's' + nextId++; files[id] = { name: JSON.parse(opt.body).properties.title, mimeType: 'application/vnd.google-apps.spreadsheet', parents: ['root'] }; sheetRows[id] = []; return J({ spreadsheetId: id }); }
    if ((mm = u.pathname.match(/^\/v4\/spreadsheets\/(\w+)\/values\/(.+)$/))) {
      const id = mm[1], rng = decodeURIComponent(mm[2]);
      if (m === 'PUT') { sheetRows[id][0] = JSON.parse(opt.body).values[0]; return J({}); }
      if (rng.endsWith(':append')) { sheetRows[id].push(...JSON.parse(opt.body).values); return J({}); }
      return J({ values: sheetRows[id].slice(1) });
    }
    return J({ error: { message: 'unhandled ' + url } }, 500);
  }
  const p = path.join(APP, decodeURIComponent(new URL(url).pathname));
  if (fs.existsSync(p)) return { ok: true, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
  return { ok: false };
}
const CS = new Map();
const fakeCaches = { async open(n) { if (!CS.has(n)) CS.set(n, new Map()); const mp = CS.get(n); return {
  async match(k) { k = String(k.url || k); return mp.has(k) ? { json: async () => JSON.parse(mp.get(k)) } : undefined; },
  async put(k, res) { mp.set(String(k.url || k), await res.text()); } }; } };
class Loader extends ResourceLoader { fetch(url) { const u = new URL(url); if (u.hostname === 'localhost') { let b = fs.readFileSync(path.join(APP, u.pathname)); if (u.pathname === '/config.js') b = Buffer.from(String(b).replace(/publicUrl: '[^']*'/, `publicUrl: '${PUB}'`)); return Promise.resolve(b); } return null; } }
const vc = new VirtualConsole(); const errs = [];
vc.on('jsdomError', e => { if (!/navigation|scrollTo|Not implemented/.test(e.message)) errs.push(e.message + ' ' + String(e.detail && e.detail.stack || '').split('\n').slice(0,3).join(' / ')); }); vc.on('error', e => errs.push(String(e && e.stack || e)));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let tokN = 0;
async function open(storage) {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'https://localhost/index.html', runScripts: 'dangerously', resources: new Loader(), virtualConsole: vc, pretendToBeVisual: true,
    beforeParse(w) { w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.fetch = fakeFetch; w.caches = fakeCaches; w.Response = class { constructor(b) { this.b = b; } async text() { return this.b; } };
      w.confirm = () => true;
      w.Capacitor = { isNativePlatform: () => true, Plugins: {
        GoogleAuth: { async authorize({ interactive }) { if (!authState.granted) { if (!interactive) throw Object.assign(Error('need'), { code: 'NEED_LOGIN' }); authState.granted = true; } return { accessToken: 'tok-' + (++tokN) }; },
          async signOut() { authState.granted = false; } },
        CapacitorHttp: { async get({ url }) { calls.push('http ' + url); return { status: 200, data: '과목,문제,보기1,보기2,보기3,보기4,정답\n보험업법,"시트, 문제",가,나,다,라,2\n' }; } },
        App: { addListener() {} } } };
      w.YG_CONFIG_OVERRIDE = 1;
      for (const [k, v] of Object.entries(storage || {})) w.localStorage.setItem(k, v);
      w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; } });
  await sleep(800); return dom;
}
const dump = w => Object.fromEntries(Object.keys(w.localStorage).map(k => [k, w.localStorage.getItem(k)]));
const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name, extra);
const by = (list, t) => list.find(b => b.title === t);
const click = (w, sel) => { const el = w.document.querySelector(sel); if (!el) throw Error('없음 ' + sel); el.click(); };
(async () => {
  // 1) 새 사용자: 첫 실행 안내 3단계
  let dom = await open(), w = dom.window, Y = w.YG;
  await sleep(500);
  const txt = () => w.document.getElementById('app').textContent;
  check('onboard shown', /어떤 공부를 하세요/.test(txt()), txt().slice(0, 80));
  check('fresh: no default exam/books', Y.Shelf.data.books.length === 0 && Y.Shelf.exam().name === '');
  Y.Catalog.list = [{ id: 'ygn-bank', builtin: true, title: '기출 샘플', exam: '샘플 시험', count: 10 }, { id: 'x', title: '다른 교재', exam: '다른 시험' }]; Y.UI.render();
  check('who tiles first', /어떤 공부를 하세요/.test(txt()) && !!w.document.querySelector('[data-act="ob-own"]'));
  click(w, '[data-act="ob-who"][data-v="자격증"]'); check('자격증 list', /정보처리기사/.test(txt()));
  click(w, '[data-act="ob-who"][data-v=""]'); click(w, '[data-act="ob-who"][data-v="기타"]');
  check('exam list from catalog + examples', /샘플 시험/.test(txt()) && /보험설계사/.test(txt()) && /교재 있음/.test(txt()));
  click(w, '[data-act="ob-exam-name"][data-v="샘플 시험"]'); check('books shown checked', /함께 추가할 교재/.test(txt()) && /기출 샘플/.test(txt()));
  click(w, '[data-act="ob-exam-go"]'); await sleep(200);
  check('books added → straight to step3', /첫 문제를 풀어 볼까요/.test(txt()) && Y.Shelf.exam().name === '샘플 시험' && Y.Store.all.length > 0, Y.Shelf.exam().name + ' ' + Y.Store.all.length);
  click(w, '[data-act="ob-start"]'); await sleep(50);
  check('quick5 started', Y.UI.view === 'solve' && Y.Free.v4.side?.label === '5분 학습' && Y.Free.v4.side.ids.length === Math.min(10, Y.Store.all.length), Y.UI.view + ' ' + Y.Free.v4.side?.ids.length);
  check('onboard flag saved', w.localStorage.getItem('yeolgong-onboard-v1') === 'true');
  // 2) 다시 열면 홈 + 오늘 카드
  const st = dump(w); dom.window.close();
  dom = await open(st); w = dom.window; Y = w.YG; await sleep(500);
  Y.UI.go('home');
  check('home today card', !!w.document.querySelector('.today5') && /시험일 미정|오늘/.test(w.document.querySelector('.today5').textContent), w.document.querySelector('.today5')?.textContent.replace(/\s+/g, ' ').slice(0, 90));
  // 시험일 정하면 오늘 할 양 계산
  const d = new Date(Date.now() + 10 * 864e5); const ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  Y.Shelf.exam().examDate = ds; Y.UI.render();
  const left = Y.Store.all.filter(q => !(Y.Store.history[q.id]?.read || Y.Store.history[q.id]?.correct || Y.Store.history[q.id]?.wrong)).length;
  check('today amount', w.document.querySelector('.today5').textContent.includes(`오늘 ${Math.ceil(left / 10)}문제`) && /시험까지 10일/.test(w.document.querySelector('.today5').textContent), w.document.querySelector('.today5').textContent.replace(/\s+/g, ' ').slice(0, 90));
  // 5분 학습: 오답·체크 문제가 먼저
  const qs = Y.Store.all; Y.Store.history[qs[5].id] = { wrong: 2 }; w.localStorage.setItem('x', 1);
  const ids = Y.Quick5.pick().map(q => q.id);
  check('wrong first', ids[0] === qs[5].id && ids.length === Math.min(10, qs.length), ids.slice(0, 3).join(','));

  // V4.9: 보기 아래 해설 · 유형 정렬 · 학습 리포트 · 나가기 확인
  Y.Quick5.start(); await sleep(20);
  const opt = w.document.querySelector('[data-act="pick"]'); opt.click(); click(w, '[data-act="check"]'); await sleep(50);
  check('inline option explanations', w.document.querySelectorAll('.optx').length >= 1 && !/선지별 해설/.test(txt()), w.document.querySelectorAll('.optx').length);
  check('daylog counted', Y.DayLog.report().n === 1 && Y.DayLog.report().streak === 1, JSON.stringify(Y.DayLog.report()));
  click(w, '[data-act="next"]'); await sleep(50); click(w, '[data-act="solve-close"]');
  check('exit confirm', Y.UI.sheet?.type === 'confirm'); click(w, '[data-act="sheet-ok"]'); await sleep(20);
  check('left solve', Y.UI.view !== 'solve', Y.UI.view);
  Y.UI.go('home'); check('home report tiles', !!w.document.querySelector('.report3'));
  check('last run = side', Y.LastRun.get() === 'side');
  Y.UI.go('question', { tab: 'type' }); const names = () => Y.Type.groups().map(g => g.label);
  click(w, '[data-act="type-sort"][data-v="name"]'); const nm = names();
  check('type sort name', JSON.stringify(nm) === JSON.stringify([...nm].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }))), nm.slice(0, 3).join('|'));
  click(w, '[data-act="type-sort"][data-v="sheet"]'); check('type sort sheet', Y.Type.sort() === 'sheet');

  // V4.11: 학습카드 (홈 카드 · 관리 · 추가)
  click(w, '#tabbar [data-v="question"]'); check('tab 학습 → 학습카드', /학습카드/.test(txt()) && Y.UI.qtab === 'mine');
  click(w, '[data-act="sl-tab"][data-v="recent"]'); check('recent has 5분', /5분 학습/.test(txt()), Y.SL.cards().map(c => c.title).join('|'));
  click(w, '[data-act="sl-add-open"]'); click(w, '[data-act="add-kind"][data-v="type"]'); click(w, '[data-act="add-next"]'); await sleep(30); check('type setup with back', Y.UI.view === 'question' && !!w.document.querySelector('[data-act="sl-back"]'));
  click(w, '[data-act="th-toggle"]'); click(w, '[data-act="theory-open"]'); click(w, '[data-act="theory-solve"]'); await sleep(20);
  const tcard = Y.SL.cards().find(c => /이론학습/.test(c.title)); check('type card saved & starred', tcard && tcard.star, JSON.stringify(Y.SL.cards().map(c => [c.title, c.star])));
  click(w, '[data-act="solve-close"]'); if (Y.UI.sheet) click(w, '[data-act="sheet-ok"]'); await sleep(20);
  const five = Y.SL.cards().find(c => c.title === '5분 학습'); Y.SL.go(five.v); await sleep(20);
  check('resume saved 5분 at its pos', Y.UI.view === 'solve' && Y.Free.v4.side.label === '5분 학습' && Y.Free.v4.side.pos === 1, Y.Free.v4.side.pos);
  Y.UI.go('home'); check('home cards + chips', w.document.querySelectorAll('.sl-card').length >= 2 && /이어서 학습 · 마지막 학습/.test(txt()));
  check('continue = last (5분)', /5분 학습/.test(w.document.querySelector('.continue').textContent));
  Y.SL.setMeta(five.v, { rename: '출근길 복습' }); Y.UI.render(); check('rename', /출근길 복습/.test(txt()));

  // V4.12: 5분 학습 범위 · 플러스 잠금 · 학습카드 추가 단계
  Y.UI.sheet = { type: 'q5set' }; Y.UI.render();
  const tg = w.document.querySelector('[data-act-change="q5-pick"]'); check('q5 pick locked for free', tg && tg.disabled && /플러스/.test(w.document.querySelector('.sheet').textContent));
  Y.UI.sheet = null; check('q5 pool limited to cards', (() => { const p = Y.Quick5.pool(); return !p || Y.Quick5.pick().every(q => p.has(q.id)); })());
  click(w, '#tabbar [data-v="question"]'); click(w, '[data-act="sl-add-open"]'); check('add page', Y.UI.view === 'slAddPage' && /학습 유형/.test(txt()));
  click(w, '[data-act="add-kind"][data-v="type"]'); click(w, '[data-act="add-next"]'); await sleep(30); check('add → type setup', Y.UI.view === 'question' && Y.UI.qtab === 'type' && Y.UI.slAdd === true);
  // 뒤에서 받은 새 기록 반영
  Y.UI.go('home'); w.dispatchEvent(new w.CustomEvent('yg-data-updated', { detail: { questions: null, history: { ...Y.Store.history, ZZ: { wrong: 1 } } } })); check('background history applied', !!Y.Store.history.ZZ);
  console.log('errors:', errs);
})();
