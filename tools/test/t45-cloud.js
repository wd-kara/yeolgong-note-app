// 내 드라이브 모드 시험 (jsdom): node tools/test/t45-cloud.js <www 폴더> <Code.gs>
// 가짜: Capacitor(GoogleAuth·CapacitorHttp), 공개 문제 서버, 구글 드라이브·시트 API
const fs = require('fs'), path = require('path');
const { JSDOM, ResourceLoader, VirtualConsole } = require(process.env.JSDOM || '/tmp/pwt/node_modules/jsdom');
const APP = process.argv[2], code = fs.readFileSync(process.argv[3], 'utf8');
const seedSrc = code.slice(code.indexOf('function seedQuestions_()'), code.indexOf('function activatePendingQuestion39'));
const questions = new Function(seedSrc + '\nreturn seedQuestions_();')().map(q => ({ ...q, acceptedAnswers: [q.answer] }));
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
  // config.js의 publicUrl을 시험 주소로 바꿔 둔 사본을 씀
  let d = await open({}), w = d.window, Y = w.YG;
  check('boot without login', Y.Store.all.length === 10, Y.Store.all.length);
  check('login sheet shown', !w.document.getElementById('yg-setup').hidden && /구글 계정으로 시작하기/.test(w.document.getElementById('yg-setup').textContent));
  check('pill asks login', /구글 로그인/.test(w.document.getElementById('yg-pill').textContent), w.document.getElementById('yg-pill').textContent);
  const q0 = Y.Store.all[0];
  let h = await Y.Api.call('recordStudy', { action: 'answer', questionId: q0.id, selected: q0.answer, eventId: 'evt-offline-000001' });
  check('record before login kept on device', h[q0.id]?.correct === 1 && JSON.parse(w.localStorage.getItem('yg-app-queue')).length === 1);
  // 로그인
  w.document.querySelector('[data-yg=login]').click(); await sleep(300);
  check('signed in', w.localStorage.getItem('yg-cloud-email') === '"kim@gmail.com"');
  let st = dump(w); w.close();
  d = await open(st); w = d.window; Y = w.YG; await sleep(300);
  const sheetId = Object.keys(sheetRows)[0];
  check('folder+sheet created', Object.values(files).some(f => f.name === '열공노트') && sheetId && files[sheetId].parents[0] !== 'root', JSON.stringify(files));
  check('queued record uploaded', sheetRows[sheetId]?.length === 2 && sheetRows[sheetId][1][4] === 'correct', JSON.stringify(sheetRows[sheetId]));
  check('history from drive', Y.Store.history[q0.id]?.correct === 1);
  const q1 = Y.Store.all[1];
  h = await Y.Api.call('recordStudy', { action: 'answer', questionId: q1.id, selected: q1.answer === 1 ? 2 : 1, eventId: 'evt-online-0000001' }); await sleep(200);
  check('wrong answer saved', sheetRows[sheetId].length === 3 && sheetRows[sheetId][2][4] === 'wrong' && h[q1.id]?.wrong === 1);
  // 학습 위치
  await Y.Api.call('saveStudyPlan', { version: 2, savedAt: 123, pool: [], study: 'a', sessions: { a: {} } }); await sleep(200);
  const planF = Object.values(files).find(f => f.name === 'plan.json');
  check('plan saved to drive', planF && JSON.parse(planF.content).savedAt === 123);
  // 목표학습 동기화
  let g = await Y.Api.call('getGoalSync');
  check('goal empty', g.rev === 0 && g.state === null);
  let s = await Y.Api.call('saveGoalSync', { baseRev: 0, op: 'op-aaaaaaaaaaaa', state: { x: 1 } });
  check('goal save', s.ok && s.rev === 1);
  s = await Y.Api.call('saveGoalSync', { baseRev: 0, op: 'op-bbbbbbbbbbbb', state: { x: 2 } });
  check('goal conflict', !s.ok && s.conflict && s.rev === 1);
  g = await Y.Api.call('getGoalSync'); check('goal read', g.rev === 1 && g.state.x === 1);
  // 공개 시트 가져오기
  const r = await Y.Api.call('importSheet', 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit#gid=7');
  check('public sheet import', r.rows.length === 2 && r.rows[1][1] === '시트, 문제' && calls.some(c => /export\?format=csv&gid=7/.test(c)), JSON.stringify(r));
  // 새 기기(기기 저장 없음) + 같은 계정 → 기록 이어받기
  w.close(); authState.granted = true;
  d = await open({ 'yg-cloud-email': '"kim@gmail.com"' }); w = d.window; Y = w.YG; await sleep(300);
  check('new device restores history', Y.Store.history[q0.id]?.correct === 1 && Y.Store.history[q1.id]?.wrong === 1 && Object.keys(sheetRows).length === 1, Object.keys(sheetRows).length);
  check('profile shows email', /kim@gmail.com/.test((w.document.querySelector('[data-act=tab][data-v=desk]').click(), await sleep(50), w.document.querySelector('.profile.card')?.textContent || '')));
  // 로그아웃
  w.document.querySelector('.profile.card').click(); await sleep(50);
  check('account sheet', /kim@gmail.com/.test(w.document.getElementById('yg-setup').textContent) && !w.document.querySelector('[data-yg=logout]').closest('[hidden]'));
  console.log('calls:', [...new Set(calls)].join(' | '));
  console.log('errors:', errs.slice(0, 6));
})().catch(e => { console.log('CRASH', e); console.log('errors:', errs.slice(0, 6)); });
