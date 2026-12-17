// V4.7.0 교재 폴더·표지 시험 (jsdom + 가짜 Apps Script): node tools/test/t47-books.js <www 폴더> <통합 Code.gs>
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
(async () => {
  // ── 서버: 폴더 훑기 ──
  const cat = JSON.parse(gs.getCatalogV4()).books, T0 = cat.map(b => b.title);
  check('catalog titles (number prefix = order)', JSON.stringify(T0) === JSON.stringify(['손해사정사 1차 기출문제집', '기출 10문항', '1회', '2회', '민법 기초 (개정판)', '보험업법 요약', '옛 탭 교재']), JSON.stringify(T0));
  check('hidden skipped', !T0.some(t => /숨김|준비중/.test(t)));
  check('same-name cover (no folder)', /^data:image\/jpeg;base64,/.test(by(cat, '보험업법 요약').cover) && GAS.decode(by(cat, '보험업법 요약').cover) === 'thumb400:img-bu');
  check('folder 표지.png cover', GAS.decode(by(cat, '기출 10문항').cover) === 'thumb400:img-gi');
  check('multi-sheet folder: same-name beats cover.jpg', GAS.decode(by(cat, '1회').cover) === 'thumb400:img-1' && GAS.decode(by(cat, '2회').cover) === 'thumb400:img-cv');
  check('no cover', by(cat, '민법 기초 (개정판)').cover === '');
  check('count + 요약 from 2nd tab (key row / free text)', by(cat, '보험업법 요약').count === 2 && by(cat, '기출 10문항').desc === '기출 모음' && by(cat, '보험업법 요약').desc === '요약 설명');
  check('legacy tab kept', by(cat, '옛 탭 교재') && by(cat, '옛 탭 교재').id === 'ygn-old');
  let bad = ''; try { gs.getBookV4('ygn-f-' + GAS.DB_ID); } catch (e) { bad = e.message; }
  check('outside folder blocked', /찾을 수 없어요/.test(bad), bad);
  const v1 = by(cat, '보험업법 요약').ver; GAS.touch('img-bu');
  check('cover change -> new ver', JSON.parse(gs.getCatalogV4()).books.find(b => b.title === '보험업법 요약').ver !== v1);
  check('thumbnail cached', GAS.fetches.filter(u => /img-gi/.test(u)).length === 2, GAS.fetches.join(' '));

  // ── 앱: 받기 → 책장 표지 ──
  let d = await open({ 'yg-cloud-email': '"kim@gmail.com"', 'yg-app-login-asked': '1' }); authState.granted = true; d.window.close();
  d = await open({ 'yg-cloud-email': '"kim@gmail.com"', 'yg-app-login-asked': '1' }); let w = d.window, Y = w.YG; await sleep(300);
  const T = () => w.document.getElementById('app').textContent.replace(/\s+/g, ' ');
  Y.UI.go('storeView'); Y.UI.render(); await sleep(400);
  check('store shows books', /보험업법 요약/.test(T()) && /기출 10문항/.test(T()), T().slice(0, 200));
  check('store cover imgs', w.document.querySelectorAll('.store-item .cover.img img').length === 4, w.document.querySelectorAll('.store-item .cover.img img').length);
  const get = async t => { const c = Y.Catalog.list.find(x => x.title === t); w.document.querySelector(`[data-act=store-get][data-v="${c.id}"]`).click(); await sleep(400); return c; };
  const bu = await get('보험업법 요약'); await get('민법 기초 (개정판)');
  check('book saved', Y.Shelf.book(bu.id) && Y.Shelf.book(bu.id).count === 2 && Y.Shelf.book(bu.id).desc === '요약 설명');
  check('cover saved', GAS.decode(Y.Covers.get(bu.id)) === 'thumb400:img-bu' && !Y.Covers.mine(bu.id));
  Y.UI.go('shelf'); Y.UI.render(); await sleep(50);
  const cards = [...w.document.querySelectorAll('.book-card')];
  const cardOf = t => cards.find(c => c.querySelector('b').textContent === t);
  check('shelf image cover', !!cardOf('보험업법 요약').querySelector('.cover.img img'));
  check('shelf default cover', !!cardOf('민법 기초 (개정판)').querySelector('.cover:not(.img) i') && /--c:#/.test(cardOf('민법 기초 (개정판)').querySelector('.cover').getAttribute('style')));
  const snap = n => { if (process.env.SNAP) fs.writeFileSync(path.join(process.env.SNAP, n + '.html'), '<!doctype html>' + w.document.documentElement.outerHTML.replace(/<script[\s\S]*?<\/script>/g, '')); };
  snap('shelf'); Y.UI.shelfEdit = true; Y.UI.render(); snap('shelf-edit'); Y.UI.shelfEdit = false; Y.UI.go('storeView'); Y.UI.render(); snap('store');
  check('home row covers', (() => { w.localStorage.setItem('yeolgong-onboard-v1', 'true'); Y.UI.go('home'); Y.UI.render(); snap('home'); return w.document.querySelectorAll('.book-mini .cover').length >= 3; })());
  // 내 표지는 서버 업데이트로 덮어쓰지 않음
  Y.Covers.set(bu.id, 'data:image/jpeg;base64,TUlORQ==', 'user'); GAS.touch('sh-bu');
  Y.Catalog.list = null; await Y.Catalog.fetch(); Y.UI.go('storeView'); Y.UI.render(); await sleep(50);
  check('update button', /업데이트/.test(w.document.querySelector(`[data-act=store-get][data-v="${bu.id}"]`).textContent));
  w.document.querySelector(`[data-act=store-get][data-v="${bu.id}"]`).click(); await sleep(400);
  check('user cover kept', Y.Covers.get(bu.id) === 'data:image/jpeg;base64,TUlORQ==' && Y.Covers.mine(bu.id));
  Y.UI.go('shelf'); Y.UI.shelfEdit = true; Y.UI.render(); await sleep(50);
  check('edit: cover input', w.document.querySelectorAll('input[data-act-change=cover-file]').length === Y.Shelf.data.books.length);
  w.document.querySelector(`[data-act=cover-reset][data-v="${bu.id}"]`).click(); await sleep(50);
  check('reset to ygn cover', GAS.decode(Y.Covers.get(bu.id)) === 'thumb400:img-bu' && !Y.Covers.mine(bu.id));
  w.document.querySelector(`[data-act=book-del][data-v="${bu.id}"]`).click(); await sleep(50);
  w.document.querySelector('[data-act=sheet-ok]').click(); await sleep(300);
  check('delete drops cover', !Y.Shelf.book(bu.id) && Y.Covers.get(bu.id) === '' && !w.localStorage.getItem('yeolgong-cover-' + bu.id));
  for (const t of ['home', 'question', 'wrong', 'stats', 'desk']) { w.document.querySelector(`[data-act=tab][data-v=${t}]`).click(); await sleep(20); if (/오류가 났어요/.test(T())) check('tab ' + t, false); }
  console.log('errors:', errs.slice(0, 6));
})().catch(e => { console.log('CRASH', e); console.log('errors:', errs.slice(0, 6)); });
