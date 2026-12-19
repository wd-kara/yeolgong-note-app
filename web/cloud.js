/* ════════════════════════════════════════════════════════════════
   열공노트 내 드라이브 저장소 (cloud.js) — 설치형 앱(APK)에서만 동작
   - 구글 로그인(앱 전용 GoogleAuth 플러그인) → 내 구글 드라이브에 '열공노트' 폴더를 만들고
     · 열공노트 학습기록 (구글 시트, StudyHistoryV3 탭: 관리자 서버와 같은 5열)
     · plan.json (학습 위치) · goal.json (목표학습 동기화)
     를 저장합니다. 권한은 drive.file(열공노트가 만든 파일만)이라 다른 파일은 볼 수 없어요.
   - bridge.js가 window.YG_CLOUD를 보고 '내 드라이브 모드'로 동작합니다.
   모듈 순서: 1 로그인 → 2 구글 API 호출 → 3 폴더·파일 찾기/만들기 → 4 기록(시트) → 5 JSON 파일 → 6 공개 시트 가져오기
   ════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const C = window.Capacitor;
const NATIVE = !!(C && C.isNativePlatform && C.isNativePlatform());
// 앱(APK): 앱 전용 GoogleAuth 플러그인 · PC(웹): config.js webClientId 가 있으면 구글 웹 로그인(GIS)
const Auth = NATIVE ? C.Plugins && C.Plugins.GoogleAuth : (window.YG_CONFIG && window.YG_CONFIG.webClientId ? webAuth(window.YG_CONFIG.webClientId) : null);
if (!Auth) return;                                   // 웹 로그인 설정이 없으면 기존 서버 모드 그대로

/* PC(웹) 로그인: 구글 Identity Services 토큰 방식 (drive.file + email). 브라우저는 팝업으로만 토큰을 받을 수 있어
   한 시간쯤 지나 토큰이 끝나면 화면 위 알림을 한 번 눌러 이어서 로그인해요. 토큰(1시간짜리)은 기기에 두고 로그아웃하면 지워요. */
function webAuth(clientId) {
  const SCOPE = 'https://www.googleapis.com/auth/drive.file email', TK = 'yg-web-token';
  let lib = null;
  const loadLib = () => lib || (lib = new Promise((ok, no) => {
    if (window.google && google.accounts && google.accounts.oauth2) return ok();
    const keep = window.google && window.google.script;                // bridge.js의 google.script.run 대체를 지켜요
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => { if (keep && !window.google.script) window.google.script = keep; ok(); };
    s.onerror = () => { lib = null; no(Error('구글 로그인 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.')); };
    document.head.appendChild(s);
  }));
  const saved = () => { try { const t = JSON.parse(localStorage.getItem(TK) || 'null'); return t && t.exp > Date.now() + 60e3 ? t.token : ''; } catch (e) { return ''; } };
  if (document.readyState !== 'loading') loadLib().catch(() => {}); else document.addEventListener('DOMContentLoaded', () => loadLib().catch(() => {}));
  return {
    async authorize({ interactive }) {
      const t = saved(); if (t) return { accessToken: t };
      if (!interactive) throw Object.assign(Error('구글 로그인을 이어서 해 주세요'), { code: 'NEED_LOGIN' });
      await loadLib();
      const hint = (() => { try { return JSON.parse(localStorage.getItem('yg-cloud-email') || '""'); } catch (e) { return ''; } })();
      const r = await new Promise((ok, no) => {
        const tc = google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: SCOPE, hint: hint || undefined,
          callback: x => (x && x.access_token ? ok(x) : no(Object.assign(Error(x && x.error_description || '로그인하지 못했어요'), { code: 'CANCELED' }))),
          error_callback: x => no(Object.assign(Error(x && x.type === 'popup_closed' ? '로그인 창을 닫았어요' : '로그인 창을 열지 못했어요. 팝업 차단을 풀어 주세요.'), { code: 'CANCELED' })) });
        tc.requestAccessToken({ prompt: hint ? '' : 'select_account' });
      });
      try { localStorage.setItem(TK, JSON.stringify({ token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 })); } catch (e) {}
      return { accessToken: r.access_token };
    },
    async signOut() {
      const t = saved(); try { localStorage.removeItem(TK); } catch (e) {}
      if (t) try { await loadLib(); google.accounts.oauth2.revoke(t, () => {}); } catch (e) {}
    }
  };
}

const K = { email: 'yg-cloud-email', ids: 'yg-cloud-ids' };
const FOLDER = '열공노트', BOOK = '열공노트 학습기록', TAB = 'StudyHistoryV3';
const HEAD = ['eventId', 'timestamp', 'questionId', 'subject', 'action'];
const DRIVE = 'https://www.googleapis.com/drive/v3', UPLOAD = 'https://www.googleapis.com/upload/drive/v3', SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const ls = {
  get(k, f) { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? f; } catch (e) { return f; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
const offlineErr = msg => Object.assign(Error(msg), { offline: true });
const loginErr = msg => Object.assign(Error(msg), { login: true });

/* ── 1. 로그인 ── */
let token = '', tokenAt = 0;
async function getToken(interactive, fresh) {
  if (!fresh && token && Date.now() - tokenAt < 45 * 60e3) return token;
  if (!navigator.onLine) throw offlineErr('인터넷에 연결되어 있지 않아요');
  try {
    const r = await Auth.authorize({ interactive: !!interactive });
    token = r.accessToken; tokenAt = Date.now();
    return token;
  } catch (e) {
    if (e && (e.code === 'NEED_LOGIN' || e.code === 'CANCELED')) throw loginErr(e.message);
    throw e;
  }
}
async function signIn() {
  const t = await getToken(true, true);
  const me = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + t } })).json().catch(() => ({}));
  if (me.email && me.email !== ls.get(K.email, '')) ls.del(K.ids);   // 다른 계정이면 파일 위치 새로 찾기
  ls.set(K.email, me.email || '구글 계정');
  return ls.get(K.email, '');
}
async function signOut() {
  const email = ls.get(K.email, '');
  try { await Auth.signOut({ email }); } catch (e) {}
  token = ''; ls.del(K.email); ls.del(K.ids);
}
const signedIn = () => !!ls.get(K.email, '');

/* ── 2. 구글 API 호출 (토큰 만료 시 한 번 새로 받아 재시도) ── */
async function api(url, opt = {}, retry = true) {
  const t = await getToken(false);
  let res;
  try { res = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + t } }); }
  catch (e) { throw offlineErr('구글 드라이브에 연결할 수 없어요'); }
  if (res.status === 401 && retry) { token = ''; return api(url, opt, false); }
  if (res.status === 404 && opt.notFoundOk) return null;
  if (!res.ok) {
    let msg = ''; try { msg = (await res.json()).error.message; } catch (e) {}
    throw Object.assign(Error('구글 드라이브 오류 (' + res.status + ') ' + msg), { status: res.status });
  }
  return res.status === 204 ? null : res.json();
}
const jsonBody = o => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

/* ── 3. 폴더·파일 찾기/만들기 (위치는 기기에 기억) ── */
let idsPromise = null;
function ids() {
  if (!idsPromise) idsPromise = findOrCreate().catch(e => { idsPromise = null; throw e; });
  return idsPromise;
}
async function stillThere(id) {
  const f = await api(`${DRIVE}/files/${id}?fields=id,trashed`, { notFoundOk: true });
  return f && !f.trashed;
}
async function find(name, mime, parent) {
  const where = [`name = ${q(name)}`, 'trashed = false', mime ? `mimeType = ${q(mime)}` : '', parent ? `${q(parent)} in parents` : ''].filter(Boolean).join(' and ');
  const r = await api(`${DRIVE}/files?spaces=drive&orderBy=createdTime&fields=files(id)&q=${encodeURIComponent(where)}`);
  return r.files && r.files[0] && r.files[0].id || '';
}
async function findOrCreate() {
  const saved = ls.get(K.ids, null);
  if (saved && saved.folder && saved.sheet && await stillThere(saved.sheet)) return saved;
  const FOLDER_MIME = 'application/vnd.google-apps.folder', SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
  const folder = await find(FOLDER, FOLDER_MIME) || (await api(`${DRIVE}/files?fields=id`, { method: 'POST', ...jsonBody({ name: FOLDER, mimeType: FOLDER_MIME }) })).id;
  let sheet = await find(BOOK, SHEET_MIME, folder);
  if (!sheet) {
    const made = await api(`${SHEETS}?fields=spreadsheetId`, { method: 'POST', ...jsonBody({ properties: { title: BOOK, locale: 'ko_KR' }, sheets: [{ properties: { title: TAB, gridProperties: { frozenRowCount: 1 } } }] }) });
    sheet = made.spreadsheetId;
    await api(`${DRIVE}/files/${sheet}?addParents=${folder}&removeParents=root&fields=id`, { method: 'PATCH', ...jsonBody({}) });
    await api(`${SHEETS}/${sheet}/values/${encodeURIComponent(TAB + '!A1:E1')}?valueInputOption=RAW`, { method: 'PUT', ...jsonBody({ values: [HEAD] }) });
  }
  const out = { folder, sheet, files: {} };
  ls.set(K.ids, out);
  return out;
}

/* ── 4. 학습 기록 (시트) ── */
async function readRows() {
  const { sheet } = await ids();
  const r = await api(`${SHEETS}/${sheet}/values/${encodeURIComponent(TAB + '!A2:E')}?majorDimension=ROWS`);
  return r.values || [];
}
async function appendRows(rows) {
  if (!rows.length) return;
  const { sheet } = await ids();
  await api(`${SHEETS}/${sheet}/values/${encodeURIComponent(TAB + '!A1:E1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { method: 'POST', ...jsonBody({ values: rows }) });
}

/* ── 5. JSON 파일 (plan.json · goal.json) ── */
async function fileId(name) {
  const st = await ids();
  if (st.files[name] && await stillThere(st.files[name])) return st.files[name];
  const id = await find(name, '', st.folder);
  st.files[name] = id; ls.set(K.ids, st);
  return id;
}
async function readJson(name) {
  const id = await fileId(name); if (!id) return null;
  return api(`${DRIVE}/files/${id}?alt=media`, { notFoundOk: true });
}
async function writeJson(name, obj) {
  const st = await ids(), id = await fileId(name), body = JSON.stringify(obj);
  if (id) return api(`${UPLOAD}/files/${id}?uploadType=media&fields=id,version`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
  const b = 'yg' + Math.random().toString(36).slice(2);
  const multi = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [st.folder], mimeType: 'application/json' })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
  const made = await api(`${UPLOAD}/files?uploadType=multipart&fields=id,version`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: multi });
  st.files[name] = made.id; ls.set(K.ids, st);
  return made;
}

/* ── 6. '링크가 있는 모든 사용자' 공개 시트 가져오기 (교재 추가 → 구글 시트) ── */
async function publicSheetCsv(url) {
  const id = (String(url).match(/\/d\/([\w-]{20,})/) || [])[1];
  if (!id) throw Error('구글 시트 주소를 확인해 주세요.');
  const gid = (String(url).match(/[#&?]gid=(\d+)/) || [])[1];
  const target = `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? '&gid=' + gid : ''}`;
  const Http = C.Plugins.CapacitorHttp;   // 앱(네이티브)에서 직접 받아 브라우저 제한(CORS)을 피함
  const r = Http ? await Http.get({ url: target, responseType: 'text' }) : await fetch(target).then(async x => ({ status: x.status, data: await x.text() }));
  const text = String(r.data || '');
  if (r.status !== 200 || /^\s*<(!doctype|html)/i.test(text)) throw Error('시트를 열 수 없어요. 시트 [공유]를 "링크가 있는 모든 사용자"로 바꾼 뒤 다시 시도해 주세요.');
  return text;
}

/* ── 7. 계정별 기기 데이터 (한 기기에서 계정을 바꿔도 내 자료만 보이게) ──
   - 기기 저장소(localStorage)의 열공노트 키를 세 가지로 나눠요
       · DEVICE : 기기 설정 (서버 주소·로그인 정보·기기ID·공용 문제 사본) → 계정을 바꿔도 남김
       · CACHE  : 드라이브 내용의 사본·보낼 대기열 → 계정을 바꾸면 지우고 드라이브에서 다시 받음
       · 나머지 : 사용자 자료 (책장·학습카드·교재 기록·쿠폰·화면 설정 …) → 드라이브 appdata.json 에 백업
   - 휴대폰·구글시트로 넣은 교재 문제는 book-<id>.json 으로 따로 올려요.
     열공노트 교재는 올리지 않고(파일로 내려받을 수 없게) 다시 로그인하면 문제 서버에서 다시 받아요.
   - yg-profile-owner = 지금 기기 자료의 주인 (구글 이메일, 로그인 안 함이면 '') */
const OWNER = 'yg-profile-owner', SYNC = 'yg-sync-state', APPDATA = 'appdata.json', BOOKS_CACHE = 'yg-data-books';
const DEVICE = new Set(['yg-cat-list', 'yg-app-exec-url', 'yg-app-owner-key', 'yg-app-questions', 'yg-app-login-asked', K.email, K.ids, OWNER, SYNC, 'yeolgong-device-id', 'yg-web-token']);
const CACHE = new Set(['yg-app-history', 'yg-app-plan', 'yg-app-queue', 'yg-app-plan-pending', 'yeolgong-v43-flash']);
const isOurs = k => /^(yeolgong-|yg-)/.test(k) && !DEVICE.has(k) && !k.startsWith('yg-fonts');
const isBookCopy = k => k.startsWith('yeolgong-v43-book-');           // 교재 문제(저장 공간 대체용) → 교재 파일로 따로
const keysNow = () => { try { return Object.keys(localStorage); } catch (e) { return []; } };
const raw = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const bookUrl = id => new URL('__books/' + encodeURIComponent(id) + '.json', location.href).href;
const owner = () => (raw(OWNER) === null ? null : ls.get(OWNER, ''));  // null = 아직 표시 없음(예전 버전)
function snapshot() {
  const keys = {};
  for (const k of keysNow().sort()) if (isOurs(k) && !CACHE.has(k) && !isBookCopy(k)) keys[k] = raw(k);
  return keys;
}
// 이 기기에 '로그인 없이 공부한 자료'가 있는지 (설정만 바꾼 정도는 빼고)
function hasGuestData() {
  const shelf = ls.get('yeolgong-v43-shelf', null), prog = ls.get('yeolgong-v5', null), lh = ls.get('yeolgong-book-history', null), q = ls.get('yg-app-queue', []);
  return !!((shelf && ((shelf.exams || []).length || (shelf.books || []).length)) || (prog && (prog.cards || []).length) || (lh && Object.keys(lh).length) || q.length);
}
async function wipeLocal() {
  for (const k of keysNow()) if (isOurs(k)) ls.del(k);
  try { sessionStorage.clear(); } catch (e) {}
  try { if (window.caches) { await caches.delete(BOOKS_CACHE); await caches.delete(BASE_CACHE); } } catch (e) {}
  ls.del(SYNC);
}
async function readBookRows(id) {
  try { const c = await caches.open(BOOKS_CACHE), r = await c.match(bookUrl(id)); if (r) return await r.json(); } catch (e) {}
  return ls.get('yeolgong-v43-book-' + id, null);
}
async function putBookRows(id, rows) {
  try { const c = await caches.open(BOOKS_CACHE); await c.put(bookUrl(id), new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json' } })); return; } catch (e) {}
  ls.set('yeolgong-v43-book-' + id, rows);
}
const ownBooks = (shelfRaw = raw('yeolgong-v43-shelf')) => { let sh = null; try { sh = JSON.parse(shelfRaw || 'null'); } catch (e) {} return ((sh || {}).books || []).filter(b => b && !b.builtin && b.source !== 'ygn'); };
const bookSig = b => (b.updatedAt || 0) + ':' + (b.count || 0);

/* ── 8. 여러 기기 동기화 (휴대폰 ↔ PC) ──
   드라이브 appdata.json 과 이 기기 자료를 '지난번 맞춘 상태(base)' 기준으로 3방향 합치기:
   - 한쪽만 바뀐 항목은 바뀐 쪽을 따르고, 양쪽이 다 바뀌면 항목별로 합쳐요
     · 객체: 칸마다 같은 규칙 · id가 있는 목록(학습카드·교재·시험·쿠폰…): id별로 합치고, 한쪽에서 지운 것은 지움
     · 그 밖의 목록(문제 id 목록 등): 더해진 것은 합치고 지운 것은 빼요 · 값 하나가 양쪽에서 다르면 이 기기 것
   - base 는 기기 Cache Storage 에 보관 (계정을 바꾸면 지움)
   - 시점: 앱 열 때 · 다시 화면에 띄울 때 · 자료가 바뀌고 10초 뒤 · 화면을 내릴 때 · 30초마다
   - 다른 기기 자료가 들어오면 앱을 다시 그려요(새로고침). 풀이 중·창이 열려 있으면 끝난 뒤에. */
const BASE_CACHE = 'yg-sync', BASE_URL = new URL('__sync/base.json', location.href).href;
const jparse = v => { if (v === undefined || v === null) return undefined; try { return JSON.parse(v); } catch (e) { return { __raw: v }; } };
const jstr = v => (v === undefined ? undefined : v && typeof v === 'object' && '__raw' in v && Object.keys(v).length === 1 ? v.__raw : JSON.stringify(v));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const idOf = x => (isObj(x) && x.id != null ? String(x.id) : null);
function merge3(b, l, r) {
  if (same(l, r)) return l;
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  if (isObj(l) && isObj(r)) {
    const bo = isObj(b) ? b : {}, out = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) { const v = merge3(bo[k], l[k], r[k]); if (v !== undefined) out[k] = v; }
    return out;
  }
  if (Array.isArray(l) && Array.isArray(r)) return mergeList(Array.isArray(b) ? b : [], l, r);
  return l === undefined ? r : l;                       // 한쪽은 지우고 한쪽은 고쳤으면 고친 쪽, 값 충돌은 이 기기 것
}
function mergeList(b, l, r) {
  if ([...l, ...r].length && [...l, ...r].every(x => idOf(x) !== null)) {
    const m = a => new Map(a.filter(x => idOf(x) !== null).map(x => [idOf(x), x]));
    const bm = m(b), lm = m(l), rm = m(r);
    return [...lm.keys(), ...[...rm.keys()].filter(id => !lm.has(id))].map(id => merge3(bm.get(id), lm.get(id), rm.get(id))).filter(v => v !== undefined);
  }
  const S = a => new Set(a.map(x => JSON.stringify(x))), bs = S(b), lset = S(l), rs = S(r);
  return l.filter(x => { const k = JSON.stringify(x); return rs.has(k) || !bs.has(k); })
    .concat(r.filter(x => { const k = JSON.stringify(x); return !lset.has(k) && !bs.has(k); }));
}
// 저장소 키 단위 합치기 (값은 localStorage 문자열)
function mergeKeys(base, local, remote) {
  const out = {};
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(base || {})])) {
    const L = local[k], R = remote[k], B = base ? base[k] : undefined;
    let v;
    if (L === R) v = L; else if (base && L === B) v = R; else if (base && R === B) v = L;
    else v = jstr(merge3(jparse(B), jparse(L), jparse(R)));
    if (v !== undefined) out[k] = v;
  }
  return out;
}
async function loadBase(em) { try { const r = await (await caches.open(BASE_CACHE)).match(BASE_URL); const o = r && await r.json(); return o && o.email === em ? o.keys : null; } catch (e) { return null; } }
async function saveBase(em, keys) { try { await (await caches.open(BASE_CACHE)).put(BASE_URL, new Response(JSON.stringify({ email: em, keys }), { headers: { 'Content-Type': 'application/json' } })); } catch (e) {} }
async function remoteVersion() {
  const st = await ids(); let id = st.files[APPDATA];
  let f = id ? await api(`${DRIVE}/files/${id}?fields=version,trashed`, { notFoundOk: true }) : null;
  if (!f || f.trashed) { st.files[APPDATA] = ''; ls.set(K.ids, st); id = await fileId(APPDATA); f = id ? await api(`${DRIVE}/files/${id}?fields=version`, { notFoundOk: true }) : null; }
  return { id: id || '', ver: f ? String(f.version) : '' };
}
// 지금 다시 그려도 되는지 (풀이 중·창이 열려 있으면 기다려요)
const canApply = () => { const U = window.YG && window.YG.UI; return !U || (U.view !== 'solve' && !U.sheet); };
let waitingApply = false;
function applyAndReload(merged, changed) {
  for (const k of changed) { if (merged[k] === undefined) ls.del(k); else try { localStorage.setItem(k, merged[k]); } catch (e) {} }
  try { sessionStorage.setItem('yeolgong-v43-flash', JSON.stringify('다른 기기에서 공부한 내용을 반영했어요')); } catch (e) {}
  location.reload();
}

let syncing = null, lastSync = 0;
// opts.force: 이 기기 자료로 드라이브를 덮어써요 · opts.noApply: 드라이브에만 합쳐 올리고 기기엔 반영 안 함 (로그아웃 직전)
function sync(opts = {}) {
  const run = () => (syncing = runSync(opts).finally(() => { syncing = null; lastSync = Date.now(); }));
  return syncing ? syncing.catch(() => {}).then(run) : run();
}
async function runSync(opts) {
  const em = ls.get(K.email, '');
  if (!em || owner() !== em || !navigator.onLine) return false;
  let st = ls.get(SYNC, null); if (!st || st.email !== em) st = { email: em, ver: '', books: {} };
  // 1) 이 기기에서 넣거나 바꾼 교재 문제 올리기
  for (const b of ownBooks()) {
    if (st.books[b.id] === bookSig(b)) continue;
    const rows = await readBookRows(b.id); if (!Array.isArray(rows)) continue;
    await writeJson('book-' + b.id + '.json', rows);
    st.books[b.id] = bookSig(b); ls.set(SYNC, st);
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    const local = snapshot(), base = await loadBase(em);
    let { id, ver } = await remoteVersion();
    // 2) 드라이브가 지난번 그대로면(다른 기기가 안 바꿈) 받지 않아요
    const remote = opts.force ? {} : !id ? {} : ver && ver === st.ver && base ? base : (((await readJson(APPDATA)) || {}).keys || {});
    const merged = opts.force ? local : mergeKeys(base, local, remote);
    const changed = [...new Set([...Object.keys(local), ...Object.keys(merged)])].filter(k => local[k] !== merged[k]);
    if (changed.length && !opts.noApply && !canApply()) { waitingApply = true; return false; }
    if (opts.force || !same(merged, remote) || !id) {
      if (id && (await remoteVersion()).ver !== ver) continue;            // 그사이 다른 기기가 저장했으면 다시 합치기
      const r = await writeJson(APPDATA, { v: 2, savedAt: Date.now(), keys: merged });
      ver = String(r && r.version || '');
    }
    st.ver = ver; ls.set(SYNC, st);
    await saveBase(em, merged);
    if (opts.noApply || !changed.length) return true;
    // 3) 다른 기기에서 넣거나 바꾼 교재 문제 받기 (화면에 반영하기 전에)
    for (const b of ownBooks(merged['yeolgong-v43-shelf'])) {
      if (st.books[b.id] === bookSig(b)) continue;
      try { const rows = await readJson('book-' + b.id + '.json'); if (Array.isArray(rows)) { await putBookRows(b.id, rows); st.books[b.id] = bookSig(b); } } catch (e) { console.warn('[열공노트] 교재 받기 실패', b.id, e); }
    }
    ls.set(SYNC, st);
    // 받는 사이 이 기기에서 또 바뀌었으면 처음부터 다시 합쳐요
    if (!same(snapshot(), local)) continue;
    applyAndReload(merged, changed);
    return true;
  }
  throw Error('드라이브 저장이 겹쳤어요. 잠시 뒤 다시 시도해요');
}
const syncQuiet = opts => sync(opts).catch(e => console.warn('[열공노트] 드라이브 동기화 실패', e));
let soonTimer = 0;
function syncSoon(ms = 10e3) { clearTimeout(soonTimer); soonTimer = setTimeout(() => syncQuiet(), ms); }
// 사용자 자료가 바뀌면 10초 뒤 올리기 (앱 코드는 그대로 두고 저장 함수에 덧붙임)
try {
  const set0 = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { set0.call(this, k, v); try { if (this === window.localStorage && isOurs(k) && !CACHE.has(k) && k !== OWNER) syncSoon(); } catch (e) {} };
} catch (e) {}

// 로그인한 계정으로 기기 자료 바꾸기. choose({ remote }) → 'keep'(이 기기 자료를 이 계정에) | 'account'(계정 자료 불러오기) | 'cancel'
async function enter(choose) {
  const em = ls.get(K.email, ''); if (!em) return 'none';
  if (owner() === em) return 'same';
  const remote = await readJson(APPDATA);
  // 로그인 없이 쓰던 자료가 있으면 어떻게 할지 물어봐요 (다른 계정 자료는 묻지 않고 지워요)
  const guest = !owner() && hasGuestData();
  const pick = guest ? await choose({ remote: !!(remote && remote.keys) }) : 'account';
  if (pick === 'cancel') { await signOut(); return 'cancel'; }
  if (pick === 'keep') {
    ls.set(OWNER, em); ls.del(SYNC);
    ls.del('yg-app-history'); ls.del('yg-app-plan');            // 이 계정의 드라이브 기록을 새로 받아 합쳐요 (대기열은 이 계정으로 보냄)
    await sync({ force: true }).catch(() => {});
    return 'keep';
  }
  await wipeLocal();
  if (remote && remote.keys) for (const [k, v] of Object.entries(remote.keys)) if (isOurs(k) && !CACHE.has(k) && typeof v === 'string') try { localStorage.setItem(k, v); } catch (e) {}
  const st = { email: em, ver: (await remoteVersion()).ver, books: {} };
  await saveBase(em, snapshot());
  for (const b of ownBooks()) {
    try { const rows = await readJson('book-' + b.id + '.json'); if (Array.isArray(rows)) { await putBookRows(b.id, rows); st.books[b.id] = bookSig(b); } }
    catch (e) { console.warn('[열공노트] 교재 복원 실패', b.id, e); }
  }
  ls.set(SYNC, st); ls.set(OWNER, em);
  return 'account';
}
// 로그아웃: (먼저 드라이브에 다 올린 뒤) 이 기기의 사용자 자료를 모두 지우고 '로그인 안 함' 상태로
async function leave() {
  await signOut();
  await wipeLocal();
  ls.set(OWNER, '');
}
// 앱 시작 때: 예전 버전 기기는 지금 자료를 지금 계정(또는 로그인 안 함)의 것으로 표시
if (owner() === null) ls.set(OWNER, ls.get(K.email, ''));
const mismatch = () => { const em = ls.get(K.email, ''); return !!em && owner() !== em; };
if (mismatch() && ls.get(OWNER, '')) {
  // 다른 계정 자료가 남아 있으면(전환 중 앱이 꺼진 경우) 화면에 보이기 전에 바로 지워요
  for (const k of keysNow()) if (isOurs(k)) ls.del(k);
  ls.set(OWNER, '');
}
setInterval(() => { if (document.visibilityState === 'visible') syncQuiet(); }, 30e3);
// 화면을 내리면 올리고, 다시 띄우면 다른 기기 자료 받기
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') syncQuiet(); else if (Date.now() - lastSync > 5e3) syncQuiet(); });
// 앱 열 때 한 번 받기 · 풀이·창이 끝난 뒤 기다리던 반영
setTimeout(() => syncQuiet(), 1500);
const afterUi = () => { if (waitingApply && canApply()) { waitingApply = false; syncQuiet(); } };

window.YG_CLOUD = { signIn, signOut, signedIn, email: () => ls.get(K.email, ''), getToken, readRows, appendRows, readJson, writeJson, publicSheetCsv, HEAD,
  profile: { enter, leave, sync, mismatch, owner, hasGuestData, afterUi, merge3, mergeKeys } };
})();
