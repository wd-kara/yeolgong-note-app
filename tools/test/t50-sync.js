// 휴대폰 ↔ PC 동기화 시험 (jsdom): node tools/test/t50-sync.js <www 폴더(cloud.js 포함)>
// 가짜: Capacitor(GoogleAuth), 공개 문제 서버, 계정마다 따로인 구글 드라이브·시트
const fs = require('fs'), path = require('path');
const { JSDOM, ResourceLoader, VirtualConsole } = require(process.env.JSDOM || '/tmp/pwt/node_modules/jsdom');
const APP = process.argv[2];
const PUB = 'https://script.google.com/macros/s/AKfyPUBLIC_1/exec';
const questions = [1, 2, 3].map(i => ({ id: 'q' + i, subject: '보험업법', question: '문제 ' + i, options: ['가', '나', '다', '라'], answer: 1, acceptedAnswers: [1], type: 'choice', explanations: [] }));
const catalogBook = { title: '열공 교재', rows: [['과목', '문제', '보기1', '보기2', '정답'], ['보험업법', '카탈로그 문제', '가', '나', '1']] };
const calls = [];
const server = {
  getQuestionsPublic(qver) { return JSON.stringify({ qver: 'v1', questions: qver === 'v1' ? null : questions }); },
  getCatalogV4() { return JSON.stringify({ books: [] }); },
  getBookV4(id) { calls.push('getBook ' + id); return JSON.stringify(catalogBook); }
};
const drives = {};      // email -> { files, sheetRows, nextId }
const D = em => drives[em] || (drives[em] = { files: {}, sheetRows: {}, nextId: 1 });
let pickAccount = 'a@gmail.com', granted = null, tokN = 0;
const J = (o, status = 200) => ({ ok: status < 400, status, json: async () => o, text: async () => JSON.stringify(o) });
async function fakeFetch(url, opt = {}) {
  url = String(url); const m = opt.method || 'GET';
  if (url === PUB) { const req = JSON.parse(opt.body); calls.push('pub:' + req.fn); return J({ ok: true, result: server[req.fn](...req.args) }); }
  if (/googleapis\.com/.test(url)) {
    const tm = String(opt.headers && opt.headers.Authorization || '').match(/Bearer tok-(.+)-\d+$/);
    if (!tm) return J({ error: { message: 'no auth' } }, 401);
    const em = tm[1], { files, sheetRows } = D(em), dv = D(em);
    calls.push(em + ' ' + m + ' ' + url.replace(/\?.*/, '').replace('https://', ''));
    const u = new URL(url); let mm;
    if (u.pathname === '/oauth2/v3/userinfo') return J({ email: em });
    if (u.pathname === '/drive/v3/files' && m === 'GET') {
      const q = u.searchParams.get('q'), name = q.match(/name = '([^']*)'/)[1], parent = (q.match(/'([^']*)' in parents/) || [])[1];
      return J({ files: Object.entries(files).filter(([, f]) => f.name === name && !f.trashed && (!parent || (f.parents || []).includes(parent))).map(([id]) => ({ id })) });
    }
    if (u.pathname === '/drive/v3/files' && m === 'POST') { const b = JSON.parse(opt.body), id = 'f' + dv.nextId++; files[id] = { ...b, parents: b.parents || ['root'] }; return J({ id }); }
    if ((mm = u.pathname.match(/^\/drive\/v3\/files\/(\w+)$/))) {
      const f = files[mm[1]]; if (!f) return J({ error: { message: 'nf' } }, 404);
      if (m === 'PATCH') { f.parents = [u.searchParams.get('addParents')]; return J({ id: mm[1] }); }
      if (f.content === undefined && u.searchParams.get('alt') === 'media') return J({ error: { message: 'nf' } }, 404);
      if (u.searchParams.get('alt') === 'media') return J(JSON.parse(f.content));
      return J({ id: mm[1], trashed: !!f.trashed, version: String(f.version || 1) });
    }
    if ((mm = u.pathname.match(/^\/upload\/drive\/v3\/files\/(\w+)$/))) { files[mm[1]].content = opt.body; files[mm[1]].version = (files[mm[1]].version || 1) + 1; return J({ id: mm[1], version: String(files[mm[1]].version) }); }
    if (u.pathname === '/upload/drive/v3/files') {
      const parts = opt.body.split(/--yg\w+/); const meta = JSON.parse(parts[1].split('\r\n\r\n')[1]); const content = parts[2].split('\r\n\r\n')[1].replace(/\r\n$/, '');
      const id = 'f' + dv.nextId++; files[id] = { ...meta, content, version: 1 }; return J({ id, version: '1' });
    }
    if (u.pathname === '/v4/spreadsheets' && m === 'POST') { const id = 's' + dv.nextId++; files[id] = { name: JSON.parse(opt.body).properties.title, mimeType: 'application/vnd.google-apps.spreadsheet', parents: ['root'] }; sheetRows[id] = []; return J({ spreadsheetId: id }); }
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
let CS = new Map();   // 기기 Cache Storage (다시 열어도 남음)
const fakeCaches = {
  async open(n) { if (!CS.has(n)) CS.set(n, new Map()); const mp = CS.get(n); return {
    async match(k) { k = String(k.url || k); return mp.has(k) ? { json: async () => JSON.parse(mp.get(k)) } : undefined; },
    async put(k, res) { mp.set(String(k.url || k), await res.text()); }, async delete(k) { return mp.delete(String(k.url || k)); } }; },
  async delete(n) { return CS.delete(n); }, async keys() { return [...CS.keys()]; } };
class Loader extends ResourceLoader { fetch(url) { const u = new URL(url); if (u.hostname === 'localhost') { let b = fs.readFileSync(path.join(APP, u.pathname)); if (u.pathname === '/config.js') b = Buffer.from(String(b).replace(/publicUrl: '[^']*'/, `publicUrl: '${PUB}'`).replace(/webClientId: '[^']*'/, `webClientId: '${WEB ? 'web-client-1' : ''}'`)); return Promise.resolve(b); } return null; } }
const vc = new VirtualConsole(); const errs = [];
vc.on('jsdomError', e => { if (!/navigation|scrollTo|Not implemented/.test(e.message)) errs.push(e.message); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let storage = {}, win = null, reloads = 0, WEB = false;
async function open() {
  if (win) win.close();
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'https://localhost/index.html', runScripts: 'dangerously', resources: new Loader(), virtualConsole: vc, pretendToBeVisual: true,
    beforeParse(w) { w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.fetch = fakeFetch; w.caches = fakeCaches; w.Response = class { constructor(b) { this.b = b; } async text() { return this.b; } };
      w.confirm = () => true;
      // PC(웹): Capacitor 없음 + 가짜 구글 웹 로그인(GIS)
      if (WEB) { w.google = { accounts: { oauth2: { initTokenClient: o => ({ requestAccessToken() { granted = granted || pickAccount; o.callback({ access_token: 'tok-' + granted + '-' + (++tokN), expires_in: 3600 }); } }), revoke: (t, cb) => { granted = null; cb && cb(); } } } }; }
      else w.Capacitor = { isNativePlatform: () => true, Plugins: {
        GoogleAuth: { async authorize({ interactive }) { if (!granted) { if (!interactive) throw Object.assign(Error('need'), { code: 'NEED_LOGIN' }); granted = pickAccount; } return { accessToken: 'tok-' + granted + '-' + (++tokN) }; },
          async signOut() { granted = null; } },
        App: { addListener() {} } } };
      for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
      w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; } });
  win = dom.window;
  // location.reload 대신: 기기 저장소를 들고 앱을 다시 열어요
  await sleep(900); return win;
}
const save = () => { storage = Object.fromEntries(Object.keys(win.localStorage).map(k => [k, win.localStorage.getItem(k)])); };
const own = () => JSON.parse(win.localStorage.getItem('yg-profile-owner'));
const click = sel => win.document.querySelector(sel).click();

let pass = 0, failN = 0;
const ok = (c, msg) => { if (c) { pass++; console.log('PASS', msg); } else { failN++; console.log('FAIL', msg); } };
const until = async (f, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(50); } return false; };
const cards = () => win.YG.Prog.state.cards.map(c => c.title).sort().join(',');
// 기기 = localStorage + Cache Storage + 로그인 상태
const devs = { phone: { storage: {}, cs: new Map(), granted: null }, pc: { storage: {}, cs: new Map(), granted: null, web: true } };
let cur = null;
async function use(name) {
  if (cur) { save(); cur.storage = storage; cur.granted = granted; }
  cur = devs[name]; storage = cur.storage; CS = cur.cs; granted = cur.granted; WEB = !!cur.web;
  return open();
}
const reloaded = () => { try { return !!win.sessionStorage.getItem('yeolgong-v43-flash'); } catch (e) { return false; } };
async function reopen() { save(); return open(); }
async function syncNow(opts) { const r = await win.YG_CLOUD.profile.sync(opts); await sleep(50); return r; }
async function login(email) { pickAccount = email; win.YG_APP.openSetup(); win.document.querySelector('[data-yg=login]').click(); await sleep(700); return reopen(); }
const addCard = (id, title) => { win.YG.Prog.state.cards.push({ id, title, exam: 'e', books: [] }); win.YG.Prog.save(); };

(async () => {
  await use('phone'); await login('a@gmail.com');
  addCard('c1', '휴대폰 카드'); await syncNow();
  await use('pc'); await login('a@gmail.com'); await sleep(300);
  ok(!win.Capacitor && win.YG_APP.mode() === 'cloud', 'PC(웹): 구글 웹 로그인으로 내 드라이브 모드');
  ok(cards() === '휴대폰 카드', 'PC 로그인: 휴대폰에서 만든 카드 보임');
  // PC에서 카드·교재 추가
  addCard('c2', 'PC 카드');
  const ex = win.YG.Shelf.addExam('PC 시험');
  await win.YG.Shelf.addImported('PC 교재', 'phone', [{ subject: '보험업법', question: 'PC 질문', options: ['가', '나'], answer: 1, acceptedAnswers: [1], type: 'choice', explanations: ['', ''] }], ex);
  win.YG.Shelf.save();
  win.google.script.run.recordStudyV4({ eventId: 'ev-pc1', questionId: 'q1', action: 'answer', selected: 1, at: Date.now() });
  await sleep(400); await syncNow();
  // 휴대폰 다시 띄우기 → PC 자료 받기
  await use('phone');
  await sleep(1800);   // 앱 열 때 동기화
  ok(reloaded(), '휴대폰: 다른 기기 자료가 있으면 받아서 다시 그림');
  await reopen(); await sleep(400);
  ok(cards() === 'PC 카드,휴대폰 카드', '휴대폰: PC에서 만든 카드 받음 (' + cards() + ')');
  ok(win.YG.Shelf.data.books.some(b => b.title === 'PC 교재') && win.YG.Store.all.some(q => q.question === 'PC 질문'), '휴대폰: PC에서 넣은 교재 문제까지 받음');
  await until(() => win.YG.Store.history.q1 && win.YG.Store.history.q1.correct, 3000);
  ok(win.YG.Store.history.q1 && win.YG.Store.history.q1.correct === 1, '휴대폰: PC에서 푼 기록 받음');
  // 동시 수정: 휴대폰은 이름 바꾸고 카드 추가(아직 안 올림), PC는 카드 하나 지우고 올림
  win.YG.Prog.state.cards.find(c => c.id === 'c1').title = '휴대폰 카드(수정)'; addCard('c3', '휴대폰 새 카드');
  save(); devs.phone.storage = storage;
  await use('pc'); await sleep(1800); if (reloaded()) await reopen();
  win.YG.Prog.state.cards = win.YG.Prog.state.cards.filter(c => c.id !== 'c2'); win.YG.Prog.save(); await syncNow();
  ok(cards() === '휴대폰 카드', 'PC: 카드 지우고 올림 (' + cards() + ')');
  await use('phone'); await sleep(1800); if (reloaded()) await reopen(); await sleep(300);
  ok(cards() === '휴대폰 새 카드,휴대폰 카드(수정)', '휴대폰: 내 수정·추가 유지 + PC에서 지운 카드 지움 (' + cards() + ')');
  await use('pc'); await sleep(1800); if (reloaded()) await reopen(); await sleep(300);
  ok(cards() === '휴대폰 새 카드,휴대폰 카드(수정)', 'PC: 휴대폰 수정 받음 (' + cards() + ')');
  // 풀이 중에는 기다렸다가 끝나면 반영
  addCard('c4', 'PC 카드2'); await syncNow();
  await use('phone'); win.YG.UI.view = 'solve';
  const r = await syncNow();
  ok(r === false && !reloaded(), '휴대폰 풀이 중: 다시 그리지 않고 기다림');
  win.YG.UI.go('home'); await sleep(600);
  ok(reloaded(), '풀이 끝나면 기다리던 자료 반영');
  await reopen(); await sleep(300);
  ok(cards().includes('PC 카드2'), '휴대폰: PC 카드2 받음');
  // 아무것도 안 바뀌면 다시 받지 않음 (버전만 확인)
  await sleep(200); calls.length = 0; await syncNow();
  ok(!calls.some(c => /alt=media|upload/.test(c) || /upload\/drive/.test(c)), '바뀐 것 없으면 버전만 확인 (' + calls.filter(c => /googleapis/.test(c)).length + '회 호출)');
  console.log(errs.length ? 'ERRORS\n' + errs.slice(0, 5).join('\n') : 'no script errors');
  console.log(`${pass} PASS, ${failN} FAIL`); process.exit(failN ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
