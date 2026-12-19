// 계정 전환 시 자료 분리 시험 (jsdom): node tools/test/t49-profile.js <www 폴더(cloud.js 포함)>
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
      if (u.searchParams.get('alt') === 'media') return J(JSON.parse(f.content));
      return J({ id: mm[1], trashed: !!f.trashed });
    }
    if ((mm = u.pathname.match(/^\/upload\/drive\/v3\/files\/(\w+)$/))) { files[mm[1]].content = opt.body; return J({ id: mm[1] }); }
    if (u.pathname === '/upload/drive/v3/files') {
      const parts = opt.body.split(/--yg\w+/); const meta = JSON.parse(parts[1].split('\r\n\r\n')[1]); const content = parts[2].split('\r\n\r\n')[1].replace(/\r\n$/, '');
      const id = 'f' + dv.nextId++; files[id] = { ...meta, content }; return J({ id });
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
const CS = new Map();   // 기기 Cache Storage (다시 열어도 남음)
const fakeCaches = {
  async open(n) { if (!CS.has(n)) CS.set(n, new Map()); const mp = CS.get(n); return {
    async match(k) { k = String(k.url || k); return mp.has(k) ? { json: async () => JSON.parse(mp.get(k)) } : undefined; },
    async put(k, res) { mp.set(String(k.url || k), await res.text()); }, async delete(k) { return mp.delete(String(k.url || k)); } }; },
  async delete(n) { return CS.delete(n); }, async keys() { return [...CS.keys()]; } };
class Loader extends ResourceLoader { fetch(url) { const u = new URL(url); if (u.hostname === 'localhost') { let b = fs.readFileSync(path.join(APP, u.pathname)); if (u.pathname === '/config.js') b = Buffer.from(String(b).replace(/publicUrl: '[^']*'/, `publicUrl: '${PUB}'`)); return Promise.resolve(b); } return null; } }
const vc = new VirtualConsole(); const errs = [];
vc.on('jsdomError', e => { if (!/navigation|scrollTo|Not implemented/.test(e.message)) errs.push(e.message); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let storage = {}, win = null, reloads = 0;
async function open() {
  if (win) win.close();
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'https://localhost/index.html', runScripts: 'dangerously', resources: new Loader(), virtualConsole: vc, pretendToBeVisual: true,
    beforeParse(w) { w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.fetch = fakeFetch; w.caches = fakeCaches; w.Response = class { constructor(b) { this.b = b; } async text() { return this.b; } };
      w.confirm = () => true;
      w.Capacitor = { isNativePlatform: () => true, Plugins: {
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
const userKeys = () => Object.keys(win.localStorage).filter(k => /^(yeolgong-|yg-)/.test(k) && !['yg-app-login-asked', 'yg-cloud-email', 'yg-cloud-ids', 'yg-profile-owner', 'yg-sync-state', 'yeolgong-device-id', 'yg-app-questions'].includes(k));
const cards = () => win.YG.Prog.state.cards.map(c => c.title);
const books = () => win.YG.Shelf.data.books.map(b => b.title);
async function login(email, choice) {
  pickAccount = email; win.YG_APP.openSetup(); click('[data-yg=login]');
  if (choice) { await until(() => !win.document.querySelector('[data-panel=choose]').hidden); click(`[data-choose=${choice}]`); }
  await sleep(700); save(); return open();
}
async function logout() { win.YG_APP.openSetup(); click('[data-yg=logout]'); await sleep(900); save(); return open(); }
async function makeData(tag) {
  const Y = win.YG, ex = Y.Shelf.addExam(tag + ' 시험');
  await Y.Shelf.addImported(tag + ' 내 교재', 'phone', [{ subject: '보험업법', question: tag + ' 질문', options: ['가', '나'], answer: 1, acceptedAnswers: [1], type: 'choice', explanations: ['', ''] }], ex);
  Y.Shelf.data.books.push({ id: 'cat-1', title: '열공 교재', source: 'ygn', subjects: ['보험업법'], count: 1, examIds: [ex], updatedAt: 1 });
  Y.Shelf.save();
  Y.Prog.state.cards.push({ id: 'c-' + tag, title: tag + ' 카드', exam: ex, books: [] }); Y.Prog.save();
  win.localStorage.setItem('yeolgong-pass-v1', JSON.stringify({ coupons: [tag] }));
}

(async () => {
  await open();
  ok(own() === '', '새 기기: 주인 = 로그인 안 함');
  // A 로그인 → 자료 만들기 → 드라이브에 백업
  await login('a@gmail.com');
  ok(own() === 'a@gmail.com', 'A 로그인: 주인 = A');
  await makeData('A'); await win.YG_CLOUD.profile.sync(); save();
  const aFiles = Object.values(D('a@gmail.com').files).map(f => f.name);
  ok(aFiles.includes('appdata.json') && aFiles.some(n => /^book-phone-.*\.json$/.test(n)), 'A 드라이브: appdata.json + 내 교재 파일');
  ok(!aFiles.includes('book-cat-1.json'), '열공노트 교재는 드라이브에 파일로 올리지 않음');
  // A 로그아웃 → 기기에서 A 자료 없음
  await logout();
  const left = Object.keys(storage).filter(k => /^(yeolgong-|yg-)/.test(k) && !['yg-app-login-asked', 'yg-profile-owner', 'yeolgong-device-id', 'yg-app-questions'].includes(k));
  ok(!left.length, 'A 로그아웃: 기기에 남은 사용자 자료 없음 (' + left.join(',') + ')');
  ok(!CS.has('yg-data-books') || !CS.get('yg-data-books').size, 'A 로그아웃: 기기의 교재 문제 지움');
  ok(cards().length === 0 && !books().some(t => /A/.test(t)), 'A 로그아웃 뒤 화면: A 카드·교재 없음');
  // B 로그인 → A 자료 안 보임
  calls.length = 0;
  await login('b@gmail.com');
  ok(own() === 'b@gmail.com', 'B 로그인: 주인 = B');
  ok(cards().length === 0 && !books().some(t => /A/.test(t)), 'B 로그인: A 카드·교재 안 보임');
  ok(!calls.some(c => c.startsWith('a@gmail.com')), 'B 로그인 중 A 드라이브 접근 없음');
  await makeData('B'); await win.YG_CLOUD.profile.sync(); save();
  // 기록(문제 풀이)은 B 시트로
  win.google.script.run.recordStudyV4({ eventId: 'ev-b1', questionId: 'q1', action: 'answer', selected: 1, at: Date.now() });
  await sleep(500);
  const bSheet = Object.values(D('b@gmail.com').sheetRows)[0] || [], aSheet = Object.values(D('a@gmail.com').sheetRows)[0] || [];
  ok(bSheet.some(r => r[0] === 'ev-b1') && !aSheet.some(r => r[0] === 'ev-b1'), 'B 풀이 기록은 B 드라이브 시트에만');
  await logout();
  // A 다시 로그인 → A 자료만 복원
  await login('a@gmail.com');
  await until(() => cards().length > 0);
  ok(JSON.stringify(cards()) === '["A 카드"]', 'A 재로그인: A 카드만 (' + cards() + ')');
  ok(books().includes('A 내 교재') && !books().includes('B 내 교재'), 'A 재로그인: A 교재만');
  ok(win.YG.Store.all.some(q => q.question === 'A 질문'), 'A 재로그인: 휴대폰 교재 문제 복원');
  await until(() => win.YG.Store.all.some(q => q.question === '카탈로그 문제'), 3000);
  ok(win.YG.Store.all.some(q => q.question === '카탈로그 문제'), 'A 재로그인: 열공노트 교재는 문제 서버에서 다시 받음');
  ok(JSON.parse(win.localStorage.getItem('yeolgong-pass-v1')).coupons[0] === 'A', 'A 재로그인: 쿠폰함도 A 것');
  await logout();
  // 로그인 없이 공부 → C(새 계정) 로그인 → '이 계정에 저장하기'
  await makeData('G'); save();
  win.google.script.run.recordStudyV4({ eventId: 'ev-g1', questionId: 'q2', action: 'answer', selected: 2, at: Date.now() });
  await sleep(300); save();
  pickAccount = 'c@gmail.com'; win.YG_APP.openSetup(); click('[data-yg=login]');
  await until(() => !win.document.querySelector('[data-panel=choose]').hidden);
  ok(!win.document.querySelector('[data-panel=choose]').hidden, '로그인 없이 쓴 자료 있으면 물어봄');
  await sleep(300);
  ok(!(Object.values(D('c@gmail.com').sheetRows)[0] || []).some(r => r[0] === 'ev-g1'), '고르기 전에는 C 드라이브로 기록을 보내지 않음');
  click('[data-choose=keep]'); await sleep(800); save(); await open(); await sleep(500);
  ok(own() === 'c@gmail.com' && cards().includes('G 카드'), 'C: 이 기기 자료를 C 것으로');
  ok((Object.values(D('c@gmail.com').sheetRows)[0] || []).some(r => r[0] === 'ev-g1'), 'C: 로그인 전 풀이 기록이 C 시트로');
  ok(Object.values(D('c@gmail.com').files).some(f => f.name === 'appdata.json'), 'C: appdata.json 백업');
  await logout();
  // 로그인 없이 공부 → A 로그인 → '계정 자료 불러오기'
  await makeData('H'); save();
  await login('a@gmail.com', 'account');
  await until(() => cards().length > 0);
  ok(JSON.stringify(cards()) === '["A 카드"]', 'A: 계정 자료 불러오기 → 로그인 전 자료 지움');
  // 전환 중 앱이 꺼진 경우: 다른 계정 자료가 남아 있으면 시작 때 지움
  save(); storage['yg-cloud-email'] = JSON.stringify('b@gmail.com'); granted = 'b@gmail.com'; await open(); await sleep(800); save(); await open(); await until(() => cards().length > 0, 2000);
  ok(!cards().includes('A 카드') && cards().includes('B 카드'), '중간에 끊긴 전환: A 자료 지우고 B 자료로 (' + cards() + ')');
  console.log(errs.length ? 'ERRORS\n' + errs.slice(0, 5).join('\n') : 'no script errors');
  console.log(`${pass} PASS, ${failN} FAIL`); process.exit(failN ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
