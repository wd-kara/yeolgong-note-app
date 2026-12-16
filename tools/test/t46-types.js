// 내 드라이브 모드 시험 (jsdom): node tools/test/t45-cloud.js <www 폴더> <Code.gs>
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
const server = {
  getQuestionsPublic(qver) { return JSON.stringify({ qver: 'v1', questions: qver === 'v1' ? null : questions }); },
  getCatalogV4() { return JSON.stringify({ books: [] }); }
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
(async () => {
  let d = await open({ 'yg-cloud-email': '"kim@gmail.com"', 'yg-app-login-asked': '1', 'yeolgong-v4-prefs': '{}' }); authState.granted = true; d.window.close();
  d = await open({ 'yg-cloud-email': '"kim@gmail.com"', 'yg-app-login-asked': '1', 'yeolgong-v4-prefs': '{}' }); let w = d.window, Y = w.YG; await sleep(300);
  check('boot', Y.Store.all.length === 12, Y.Store.all.length);
  const T = () => w.document.getElementById('app').textContent.replace(/\s+/g, ' ');
  const sheetId = () => Object.keys(sheetRows)[0];
  // 5지선다
  Y.Free.jumpTo('T5'); Y.UI.go('solve', { runner: 'free' }); Y.UI.render(); await sleep(50);
  const opts = w.document.querySelectorAll('[data-act=pick]');
  check('5 options shown', opts.length === 5, opts.length);
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: '5', bubbles: true })); await sleep(20);
  check('key 5 picks', Y.UI.pick === 5, Y.UI.pick);
  w.document.querySelector('[data-act=check]').click(); await sleep(300);
  check('5th correct', /정답이에요/.test(T()) && /⑤/.test(T()), T().slice(0, 300));
  check('5 explanations', w.document.querySelectorAll('.optx').length === 5);
  const r5 = sheetRows[sheetId()].find(r => r[2] === 'T5'); check('5-choice row', r5 && r5[4] === 'correct', JSON.stringify(r5));
  // 주관식: 자동 채점
  w.document.querySelector('[data-act=next]')?.click(); Y.Free.jumpTo('TS'); Y.UI.go('solve', { runner: 'free' }); Y.UI.render(); await sleep(50);
  check('subjective input', !!w.document.getElementById('subj-in') && !w.document.querySelector('[data-act=pick]'));
  w.document.getElementById('subj-in').value = '300 억';
  w.document.querySelector('[data-act=subj-check]').click(); await sleep(300);
  check('auto correct', /정답이에요/.test(T()) && /300억원/.test(T()) && /내 답/.test(T()), T().slice(0, 300));
  const rs = sheetRows[sheetId()].find(r => r[2] === 'TS'); check('subj row correct', rs && rs[4] === 'correct', JSON.stringify(rs));
  // 주관식: 스스로 채점 (틀림)
  w.document.querySelector('[data-act=next]').click(); await sleep(50); Y.Free.jumpTo('TS'); Y.UI.go('solve', { runner: 'free' });
  Y.Free.answers = {}; Y.UI.render(); await sleep(50);
  w.document.getElementById('subj-in').value = '500억';
  w.document.querySelector('[data-act=subj-check]').click(); await sleep(50);
  check('self grade shown', /모범답안/.test(T()) && !!w.document.querySelector('[data-act=subj-self][data-v="0"]'), T().slice(0, 300));
  w.document.querySelector('[data-act=subj-self][data-v="0"]').click(); await sleep(300);
  check('self wrong', /오답이에요/.test(T()), T().slice(0, 200));
  const rows2 = sheetRows[sheetId()].filter(r => r[2] === 'TS'); check('subj rows', rows2.length === 2 && rows2[1][4] === 'wrong', JSON.stringify(rows2));
  check('history', Y.Store.history.TS?.correct === 1 && Y.Store.history.TS?.wrong === 1, JSON.stringify(Y.Store.history.TS));
  // 가져오기 양식 (4지·5지·주관식)
  const rt = Y.Importer.normalize(Y.Importer.csv(Y.Importer.template()));
  check('template 3 types', rt.ok.length === 3 && rt.ok[1].options.length === 5 && rt.ok[2].type === 'subjective' && rt.ok[2].answerTexts.length === 2, JSON.stringify(rt.errors));
  const bad = Y.Importer.normalize(Y.Importer.csv('과목,문제,보기1,보기2,보기3,정답\n법,q,a,b,c,4\n법,q2,a,,c,1\n법,q3,a,b,c,3'));
  check('import validation', bad.ok.length === 1 && bad.errors.length === 2, JSON.stringify(bad.errors));
  await sleep(2000); console.log('PILL', w.document.getElementById('yg-pill')?.textContent); console.log('ROWS', JSON.stringify(sheetRows), 'Q', w.localStorage.getItem('yg-app-queue'));
  for (const t of ['home', 'question', 'wrong', 'stats', 'desk']) { w.document.querySelector(`[data-act=tab][data-v=${t}]`).click(); await sleep(20); if (/오류가 났어요/.test(T())) check('tab ' + t, false); }
  console.log('errors:', errs.slice(0, 6));
})().catch(e => { console.log('CRASH', e); console.log('errors:', errs.slice(0, 6)); });
