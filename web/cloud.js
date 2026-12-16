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
const Auth = C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.GoogleAuth;
if (!Auth) return;                                   // 웹(PWA)에서는 기존 서버 모드 그대로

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
  if (id) { await api(`${UPLOAD}/files/${id}?uploadType=media&fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body }); return; }
  const b = 'yg' + Math.random().toString(36).slice(2);
  const multi = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [st.folder], mimeType: 'application/json' })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
  const made = await api(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: multi });
  st.files[name] = made.id; ls.set(K.ids, st);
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

window.YG_CLOUD = { signIn, signOut, signedIn, email: () => ls.get(K.email, ''), getToken, readRows, appendRows, readJson, writeJson, publicSheetCsv, HEAD };
})();
