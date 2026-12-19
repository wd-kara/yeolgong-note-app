/* ════════════════════════════════════════════════════════════════
   열공노트 앱 연결 모듈 (bridge.js)
   - 화면 코드(Apps Script와 같은 V4 화면)는 그대로 두고, google.script.run 자리를 이 모듈이 대신합니다.
   - 문제: 기기에 저장(처음엔 앱에 들어 있는 data/questions.json) → 인터넷이 되면 바뀐 경우에만 새로 내려받기
   - 학습 기록·위치: 기기에 먼저 저장하고 바로 화면에 반영 → 인터넷이 되면 저장소로 자동 전송
   - 저장소는 두 가지 (backend()):
       · 내 드라이브 모드 (APK 기본): 구글 로그인 → 내 드라이브 '열공노트' 폴더 (cloud.js)
                                     문제·열공노트 교재는 공개 문제 서버(config.js publicUrl)에서 읽기만 함
       · 관리자 서버 모드: Apps Script 웹앱 주소 + 관리자 키 → 관리자 구글시트 (기존 방식)
   모듈 순서: 1 설정·저장소 → 2 서버 호출 → 3 문제 저장 → 4 기록 계산 → 5 저장소(백엔드) → 6 전송 대기열
             → 7 화면 함수 → 8 상태 표시·로그인 창 → 9 google.script.run 대체
   ════════════════════════════════════════════════════════════════ */
(function () {
'use strict';

/* ── 1. 설정 · 저장소 ── */
const CFG = Object.assign({ execUrl: '', publicUrl: '', bundle: 'data/questions.json', timeoutMs: 45000, batch: 100 }, window.YG_CONFIG || {});
const K = { url: 'yg-app-exec-url', key: 'yg-app-owner-key', hist: 'yg-app-history', plan: 'yg-app-plan', planQ: 'yg-app-plan-pending', queue: 'yg-app-queue', qcopy: 'yg-app-questions', asked: 'yg-app-login-asked' };
const DATA_CACHE = 'yg-data-v1', Q_KEY = new URL('__data/questions.json', location.href).href;
const VALID = /^https:\/\/script\.google\.com\/(a\/[^/]+\/)?macros\/s\/[\w-]+\/exec$/;
const ls = {
  get(k, f) { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? f; } catch (e) { return f; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
if (new URLSearchParams(location.search).has('reset')) { ls.del(K.url); ls.del(K.key); }
const CLOUD = window.YG_CLOUD || null;                         // APK에서만 있음
// 4.4 이하에서 넣어 둔 서버 주소(관리자 키 없음)는 4.5부터 쓸 수 없어 내 드라이브 모드로 옮김
if (CLOUD && localStorage.getItem(K.url) && !ls.get(K.key, '')) ls.del(K.url);
const ownerUrl = () => { const c = String(CFG.execUrl || '').trim(); return VALID.test(c) ? c : (localStorage.getItem(K.url) || ''); };
const publicUrl = () => { const c = String(CFG.publicUrl || '').trim(); return VALID.test(c) ? c : ''; };
const mode = () => (CLOUD && !ownerUrl() ? 'cloud' : 'server');
const offlineErr = msg => Object.assign(Error(msg), { offline: true });

/* ── 2. 서버 호출 (Code.gs doPost). 관리자 서버는 관리자 키를 함께 보냄 ── */
async function remote(fn, args, url = ownerUrl()) {
  if (!url) throw offlineErr('서버 주소가 아직 설정되지 않았어요');
  if (!navigator.onLine) throw offlineErr('인터넷에 연결되어 있지 않아요');
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), CFG.timeoutMs);
  const body = { fn, args };
  if (url === ownerUrl() && ls.get(K.key, '')) body.key = ls.get(K.key, '');
  let res;
  try {
    // text/plain으로 보내면 브라우저 사전확인(CORS preflight) 없이 Apps Script에 바로 전달됩니다.
    res = await fetch(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: ctl.signal });
  } catch (e) { throw offlineErr('서버에 연결할 수 없어요. 웹앱 액세스가 "모든 사용자"인지 확인해 주세요'); }
  finally { clearTimeout(t); }
  let j;
  try { j = await res.json(); } catch (e) { throw Error('서버 응답을 읽지 못했어요. Code.gs를 최신 버전으로 새 배포했는지 확인해 주세요'); }
  if (!j || !j.ok) throw Error(j && j.error || '서버 오류');
  return j.result;
}
const publicCall = (fn, args) => remote(fn, args, mode() === 'cloud' ? publicUrl() : ownerUrl());

/* ── 3. 문제 저장 (Cache Storage, 안 되면 localStorage) ── */
async function readQuestions() {
  try { const r = await (await caches.open(DATA_CACHE)).match(Q_KEY); if (r) return await r.json(); } catch (e) {}
  const copy = ls.get(K.qcopy, null); if (copy) return copy;
  try { const r = await fetch(CFG.bundle); if (r.ok) { const j = await r.json(); if (Array.isArray(j.questions) && j.questions.length) return j; } } catch (e) {}
  return null;
}
async function writeQuestions(obj) {
  const body = JSON.stringify(obj);
  try { await (await caches.open(DATA_CACHE)).put(Q_KEY, new Response(body, { headers: { 'Content-Type': 'application/json' } })); ls.del(K.qcopy); return; } catch (e) {}
  ls.set(K.qcopy, obj);
}

/* ── 4. 기록 계산 (서버 summarize_와 같은 규칙) ── */
const blank = () => ({ read: 0, correct: 0, wrong: 0, unanswered: 0, streak: 0, bookmark: false, legacy: false });
let byId = new Map();
function resetSubject(h, subject) {
  for (const k of Object.keys(h)) if (subject === '*' || h[k].subject === subject) {
    if (h[k].bookmark) h[k] = { ...blank(), subject: h[k].subject, bookmark: true }; else delete h[k];
  }
  return h;
}
// 기기에 쌓인 원본 기록(선택한 답 포함) 반영
function applyEvent(h, e) {
  if (e.action === 'reset') return resetSubject(h, e.subject);
  const q = byId.get(e.questionId); if (!q) return h;
  const x = h[q.id] = { ...blank(), ...h[q.id], subject: q.subject };
  if (e.action === 'read') x.read++;
  else if (e.action === 'answer') {
    const acc = accepted(q);
    if (e.selected === null) { x.wrong++; x.unanswered++; x.streak = 0; }
    else if (acc.includes(e.selected)) { x.correct++; x.streak++; }
    else { x.wrong++; x.streak = 0; }
  }
  else if (e.action === 'bookmark_on') x.bookmark = true;
  else if (e.action === 'bookmark_off') x.bookmark = false;
  return h;
}
const accepted = q => (Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length ? q.acceptedAnswers : [q.answer]);
// 시트 한 줄 [eventId, timestamp, questionId, subject, action] 반영 (정오답은 이미 판정됨)
function applyRow(h, r) {
  const [, , id, subject, action] = r;
  if (action === 'reset') return resetSubject(h, subject);
  if (!id) return h;
  const x = h[id] || (h[id] = { ...blank(), subject });
  if (action === 'read') x.read++;
  else if (action === 'correct') { x.correct++; x.streak++; }
  else if (action === 'wrong' || action === 'unanswered') { x.wrong++; x.streak = 0; if (action === 'unanswered') x.unanswered++; }
  else if (action === 'bookmark_on') x.bookmark = true;
  else if (action === 'bookmark_off') x.bookmark = false;
  else if (action === 'legacy') x.legacy = true;
  return h;
}
function summarizeRows(rows) {
  const seen = new Set(), h = Object.create(null);
  for (const r of rows) { const id = String(r[0] || ''); if (!id || seen.has(id)) continue; seen.add(id); applyRow(h, r); }
  return h;
}
// 원본 기록 → 시트 한 줄 (서버 recordStudy와 같은 판정)
function eventRow(e) {
  const ts = new Date(e.at || Date.now()).toISOString();
  if (e.action === 'reset') return [e.eventId, ts, '', e.subject, 'reset'];
  const q = byId.get(e.questionId); if (!q) return null;
  const action = e.action === 'answer' ? (e.selected === null ? 'unanswered' : accepted(q).includes(e.selected) ? 'correct' : 'wrong') : e.action;
  return [e.eventId, ts, q.id, q.subject, action];
}
const viewHistory = () => ls.get(K.queue, []).reduce(applyEvent, JSON.parse(JSON.stringify(ls.get(K.hist, {}))));

/* ── 5. 저장소 (백엔드). 화면 함수는 backend()만 부릅니다 ── */
const ServerBackend = {
  ready: () => !!ownerUrl(),
  async load(legacy, qver) {
    const r = JSON.parse(await remote('getStudyDataApp', [legacy, qver]));
    return { qver: r.qver, questions: r.questions, history: r.history || {}, plan: r.plan || null };
  },
  async send(events) {
    const r = JSON.parse(await remote('recordStudyBatch', [events]));
    if (r.rejected && r.rejected.length) console.warn('[열공노트] 서버가 거부한 기록', r.rejected);
    return r.history || {};
  },
  savePlan: plan => remote('saveStudyPlan', [plan]),
  getGoal: () => remote('getGoalSyncV4', []),
  saveGoal: req => remote('saveGoalSync', [req]),
  importSheet: url => remote('importSheetV4', [url])
};
const CloudBackend = {
  // 기기 자료의 주인이 로그인한 계정일 때만 보내요 (계정 전환 중에는 다른 사람 기록이 섞이지 않게)
  ready: () => !!(CLOUD && CLOUD.signedIn() && !CLOUD.profile.mismatch()),
  async load(legacy, qver) {
    const out = { qver, questions: null, history: null, plan: null, error: null };
    try {
      if (!publicUrl()) { if (!qver) throw offlineErr('문제 서버 주소가 앱에 없어요'); }
      else { const r = JSON.parse(await remote('getQuestionsPublic', [qver], publicUrl())); out.qver = r.qver; out.questions = r.questions; }
    } catch (e) { out.error = e; }
    if (this.ready()) {
      // 학습카드 등 학습 위치는 appdata.json 동기화(cloud.js §8)가 항목별로 합쳐요. plan.json(통째 덮어쓰기)은 백업으로만 써요
      try { out.history = summarizeRows(await CLOUD.readRows()); }
      catch (e) { out.error = out.error || e; if (e.login) loginNeeded(); }
    }
    return out;
  },
  async send(events) {
    if (!this.ready()) throw Object.assign(Error('구글 로그인 전이에요'), { login: true });
    const rows = events.map(eventRow).filter(Boolean);
    await CLOUD.appendRows(rows);
    return rows.reduce(applyRow, JSON.parse(JSON.stringify(ls.get(K.hist, {}))));
  },
  savePlan(plan) {
    if (!this.ready()) throw Object.assign(Error('구글 로그인 전이에요'), { login: true });
    return CLOUD.writeJson('plan.json', plan);
  },
  // 목표학습 동기화: goal.json = { rev, op, updatedAt, state } (서버 saveGoalSync와 같은 규칙)
  async getGoal() {
    if (!this.ready()) throw offlineErr('구글 로그인 후 목표학습이 동기화돼요');
    const g = await CLOUD.readJson('goal.json') || {};
    return JSON.stringify({ rev: g.rev || 0, op: g.op || null, updatedAt: g.updatedAt || null, state: g.state ?? null });
  },
  async saveGoal(req) {
    if (!this.ready()) throw offlineErr('구글 로그인 후 목표학습이 동기화돼요');
    if (!req || !Number.isSafeInteger(req.baseRev) || req.baseRev < 0 || !/^[-a-zA-Z0-9_]{12,100}$/.test(String(req.op))) throw Error('동기화 요청 오류');
    const g = await CLOUD.readJson('goal.json') || {}, rev = g.rev || 0;
    if (g.op && g.op === req.op) return { ok: true, rev, op: g.op, updatedAt: g.updatedAt };
    if (req.baseRev !== rev) return { ok: false, conflict: true, rev, op: g.op || null, updatedAt: g.updatedAt || null };
    const next = { rev: rev + 1, op: req.op, updatedAt: Date.now(), state: req.state };
    await CLOUD.writeJson('goal.json', next);
    return { ok: true, rev: next.rev, op: next.op, updatedAt: next.updatedAt };
  },
  async importSheet(url) {
    const rows = parseCsv(await CLOUD.publicSheetCsv(url));
    return JSON.stringify({ title: '구글 시트 교재', rows });
  }
};
const backend = () => (mode() === 'cloud' ? CloudBackend : ServerBackend);
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = String(text).replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim()));
}

/* ── 6. 전송 대기열: 기록 → 학습 위치 순서로 보냄 ── */
let flushing = null, lastError = '';
function flush() {
  if (flushing) return flushing;
  flushing = (async () => {
    const B = backend();
    if (!B.ready()) { status(); return; }
    for (;;) {
      const q = ls.get(K.queue, []); if (!q.length) break;
      const part = q.slice(0, CFG.batch);
      const history = await B.send(part);
      const sent = new Set(part.map(e => e.eventId));
      ls.set(K.queue, ls.get(K.queue, []).filter(e => !sent.has(e.eventId)));
      ls.set(K.hist, history);
    }
    const plan = ls.get(K.planQ, null);
    if (plan) {
      await B.savePlan(plan);
      const cur = ls.get(K.planQ, null); if (cur && cur.savedAt === plan.savedAt) ls.del(K.planQ);
    }
    lastError = ''; status(navigator.onLine ? 'online' : 'offline');
  })().catch(e => { lastError = e.message; if (e.login) loginNeeded(); else status(e.offline ? 'offline' : 'error'); throw e; })
    .finally(() => {
      flushing = null;
      // 보내는 도중(학습 위치 저장 등)에 새 기록이 쌓였으면 한 번 더 보냄
      if (!lastError && navigator.onLine && backend().ready() && ls.get(K.queue, []).length) setTimeout(flushQuiet, 0);
    });
  return flushing;
}
const flushQuiet = () => flush().catch(() => {});

/* ── 7. 화면이 부르는 함수 (이름·응답 형식은 Code.gs와 동일) ── */
// 기기에 문제가 있으면 바로 화면을 열고(서버를 기다리지 않음), 최신 문제·기록은 뒤에서 받아 'yg-data-updated'로 알려요
async function getStudyDataV4(legacyIds) {
  const local = await readQuestions();
  if (local && local.questions && local.questions.length) {
    byId = new Map(local.questions.map(q => [q.id, q]));
    setTimeout(() => refreshInBackground(legacyIds, local), 300);
    return JSON.stringify({ questions: local.questions, history: viewHistory(), plan: ls.get(K.planQ, null) || ls.get(K.plan, null) });
  }
  return loadFromServer(legacyIds, local);
}
async function refreshInBackground(legacyIds, local) {
  try {
    const before = JSON.stringify(viewHistory()), r = JSON.parse(await loadFromServer(legacyIds, local, true));
    const changedQ = r.qverChanged, changedH = JSON.stringify(r.history) !== before;
    if (changedQ || changedH) window.dispatchEvent(new CustomEvent('yg-data-updated', { detail: { questions: changedQ ? r.questions : null, history: r.history, plan: r.plan } }));
  } catch (e) { /* 오프라인 등: 기기 데이터로 계속 */ }
}
async function loadFromServer(legacyIds, local, quiet) {
  await flushQuiet();
  let r = null, err = null;
  try { r = await backend().load(legacyIds || [], local && local.qver || ''); err = r.error || null; } catch (e) { err = e; }
  let questions = r && r.questions;
  if (questions) {
    await writeQuestions({ qver: r.qver, savedAt: Date.now(), questions });
    if (local && !quiet) toast(`문제 ${questions.length}개를 최신으로 내려받았어요`);
  } else if (local) questions = local.questions;
  if (!questions) {
    status(err && err.offline ? 'offline' : 'error');
    const msg = err && err.message || '';
    throw Error(mode() === 'server' && !ownerUrl() ? '처음 한 번은 서버 연결이 필요해요. 화면 위 "서버 연결 설정"을 눌러 주세요.' : '처음 한 번은 인터넷에 연결해 문제를 내려받아야 해요. (' + msg + ')');
  }
  byId = new Map(questions.map(q => [q.id, q]));
  if (r && r.history) ls.set(K.hist, r.history);
  const plan = ls.get(K.planQ, null) || (r && r.plan) || ls.get(K.plan, null);
  ls.set(K.plan, plan);
  if (err) { lastError = err.message; status(err.offline ? 'offline' : 'error'); } else status('online');
  return JSON.stringify({ questions, history: viewHistory(), plan, qverChanged: !!(r && r.questions) });
}
// 기록은 기기에 먼저 저장하고 바로 반영 → 화면이 서버 응답을 기다리지 않아 빠릅니다.
async function recordStudyV4(event) {
  if (!event || !event.eventId) throw Error('잘못된 기록');
  const q = ls.get(K.queue, []);
  if (!q.some(e => e.eventId === event.eventId)) { q.push({ ...event, at: event.at || Date.now() }); if (!ls.set(K.queue, q)) throw Error('기기 저장 공간이 부족해요'); }
  status();
  flushQuiet();
  return JSON.stringify(viewHistory());
}
async function saveStudyPlan(plan) {
  ls.set(K.planQ, plan); ls.set(K.plan, plan);
  flushQuiet();
  return { savedAt: plan && plan.savedAt };
}
const LOCAL = {
  getStudyDataV4, recordStudyV4, saveStudyPlan,
  getGoalSyncV4: () => backend().getGoal(),
  saveGoalSync: req => backend().saveGoal(req),
  getCatalogV4: opt => publicCall('getCatalogV4', opt ? [opt] : []),
  getCoversV4: ids => publicCall('getCoversV4', [ids]),
  getBookInfoV4: id => publicCall('getBookInfoV4', [id]),
  getBookV4: id => publicCall('getBookV4', [id]),
  importSheetV4: url => backend().importSheet(url),
  reportErrorV4: r => publicCall('reportErrorV4', [r]),
  claimReportRewardsV4: (d, a) => publicCall('claimReportRewardsV4', [d, a])
};

/* ── 8. 상태 표시 · 로그인/서버 연결 창 ── */
const css = `
#yg-pill{position:fixed;z-index:9999;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 6px);display:flex;align-items:center;gap:6px;height:28px;padding:0 12px;border-radius:999px;font:600 12px/1 Pretendard,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;background:var(--color-bg-surface,#fff);color:var(--color-text-secondary,#5B6270);border:1px solid var(--color-border-default,#DDE1E6);box-shadow:0 2px 8px rgba(16,24,40,.12);white-space:nowrap;cursor:pointer}
#yg-pill[hidden],#yg-setup[hidden],#yg-setup [hidden]{display:none}
#yg-pill i{width:8px;height:8px;border-radius:50%;background:#F2A900;flex:none}
#yg-pill.err i{background:#E0453A}#yg-pill.ok i{background:#1E9E62}
#yg-setup{position:fixed;inset:0;z-index:10000;background:rgba(15,17,21,.5);display:flex;align-items:flex-end;justify-content:center}
#yg-setup .box{width:100%;max-width:560px;background:var(--color-bg-surface,#fff);color:var(--color-text-primary,#191C21);border-radius:24px 24px 0 0;padding:24px 20px calc(24px + env(safe-area-inset-bottom));font:15px/1.5 Pretendard,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
#yg-setup h2{margin:0 0 8px;font-size:18px}#yg-setup p{margin:0 0 12px;font-size:13px;color:var(--color-text-secondary,#5B6270)}
#yg-setup input{width:100%;box-sizing:border-box;min-height:48px;border-radius:12px;border:1px solid var(--color-border-default,#DDE1E6);background:var(--color-bg-canvas,#F6F7F9);color:inherit;padding:0 14px;font:inherit;margin-bottom:8px}
#yg-setup .row{display:flex;gap:8px;margin-top:12px}#yg-setup button{flex:1;min-height:48px;border-radius:12px;border:1px solid var(--color-border-default,#DDE1E6);background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer}
#yg-setup button.primary{background:var(--color-brand-default,#2F5BEA);border-color:transparent;color:var(--color-on-brand,#fff)}
#yg-setup button.link{flex:none;display:block;margin:16px auto 0;min-height:32px;border:0;font-size:13px;font-weight:500;color:var(--color-text-secondary,#5B6270);text-decoration:underline}
#yg-setup .acct{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:12px;background:var(--color-bg-canvas,#F6F7F9);font-weight:600;word-break:break-all}
#yg-setup .err{color:#E0453A;font-size:13px;min-height:18px;margin-top:6px}`;
let pill, setup, state = 'online', toastTimer = 0;
const $s = sel => setup.querySelector(sel);
function ensureUI() {
  if (pill || !document.body) return;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  pill = document.createElement('button'); pill.id = 'yg-pill'; pill.hidden = true; pill.type = 'button';
  pill.addEventListener('click', async () => {
    if (state === 'offline' && backend().ready()) return flushQuiet();
    // 로그인은 되어 있는데 토큰만 끝난 경우(PC 웹): 바로 이어서 로그인
    if (state === 'login' && CLOUD && CLOUD.signedIn()) { try { await CLOUD.getToken(true, true); status('online'); flushQuiet(); CLOUD.profile.sync().catch(() => {}); } catch (e) { toast(e.message); } return; }
    openSetup();
  });
  setup = document.createElement('div'); setup.id = 'yg-setup'; setup.hidden = true;
  setup.innerHTML = `<div class="box" role="dialog" aria-label="계정·저장 위치">
    <section data-panel="cloud">
      <h2>구글 계정으로 시작하기</h2>
      <p>로그인하면 학습 기록·학습 위치·목표학습이 <b>내 구글 드라이브 '열공노트' 폴더</b>에 저장돼요. 휴대폰을 바꿔도 같은 계정으로 이어서 공부할 수 있어요. 열공노트는 직접 만든 파일만 볼 수 있어요.</p>
      <div class="acct" data-in hidden><span>●</span><span data-email></span></div>
      <div class="err" data-err></div>
      <div class="row" data-out><button type="button" data-yg="close">나중에</button><button type="button" class="primary" data-yg="login">Google 계정으로 로그인</button></div>
      <div class="row" data-in hidden><button type="button" data-yg="logout">로그아웃</button><button type="button" class="primary" data-yg="close">닫기</button></div>
      <button type="button" class="link" data-yg="to-server">관리자 서버로 연결하기</button>
    </section>
    <section data-panel="choose" hidden>
      <h2>이 기기의 학습 자료를 어떻게 할까요?</h2>
      <p data-choose-msg></p>
      <div class="row" style="flex-direction:column"><button type="button" class="primary" data-choose="keep"></button><button type="button" data-choose="account"></button><button type="button" data-choose="cancel">로그인 취소</button></div>
    </section>
    <section data-panel="server" hidden>
      <h2>서버 연결 설정</h2>
      <p>Apps Script [배포 관리]의 웹앱 URL(…/exec)을 붙여 넣으세요.${CLOUD ? ' 관리자 서버에 연결하면 기록이 내 드라이브 대신 관리자 구글시트에 저장돼요. 관리자 키는 Code.gs 맨 위 OWNER_KEY_ 값이에요.' : ' 이 기기에서 한 번만 하면 돼요.'}</p>
      <input data-url type="url" inputmode="url" autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec">
      <input data-key type="text" autocomplete="off" placeholder="관리자 키 (Code.gs의 OWNER_KEY_)">
      <div class="err" data-err></div>
      <div class="row"><button type="button" data-yg="${CLOUD ? 'to-cloud' : 'close'}">${CLOUD ? '뒤로' : '닫기'}</button><button type="button" class="primary" data-yg="save">저장하고 다시 열기</button></div>
      <button type="button" class="link" data-yg="disconnect" ${CLOUD && ownerUrl() ? '' : 'hidden'}>관리자 서버 연결 끊고 내 드라이브 모드로</button>
    </section></div>`;
  setup.addEventListener('click', async e => {
    const c = e.target.closest('[data-choose]')?.dataset.choose;
    if (c && chooseDone) { const f = chooseDone; chooseDone = null; f(c); return; }
    if (chooseDone) return;                                   // 고르는 중에는 바깥을 눌러도 닫지 않아요
    const a = e.target.closest('[data-yg]')?.dataset.yg;
    if (e.target === setup || a === 'close') { setup.hidden = true; ls.set(K.asked, 1); }
    if (a === 'to-server') panel('server');
    if (a === 'to-cloud') panel('cloud');
    if (a === 'login') {
      const btn = e.target.closest('button'); btn.disabled = true; $s('[data-panel=cloud] [data-err]').textContent = '';
      try { await CLOUD.signIn(); ls.set(K.asked, 1); await enterAccount(); }
      catch (err) { $s('[data-panel=cloud] [data-err]').textContent = err.message || String(err); }
      finally { btn.disabled = false; }
    }
    if (a === 'logout') {
      const btn = e.target.closest('button'); btn.disabled = true; btn.textContent = '드라이브에 저장 중…';
      try { await logoutAccount(); } finally { btn.disabled = false; btn.textContent = '로그아웃'; }
    }
    if (a === 'disconnect') { ls.del(K.url); ls.del(K.key); location.reload(); }
    if (a === 'save') {
      const v = $s('[data-url]').value.trim(), k = $s('[data-key]').value.trim();
      if (!VALID.test(v)) { $s('[data-panel=server] [data-err]').textContent = 'https://script.google.com/macros/s/…/exec 형태인지 확인해 주세요.'; return; }
      localStorage.setItem(K.url, v); if (k) ls.set(K.key, k); else ls.del(K.key);
      ls.del(K.hist); ls.del(K.plan); location.reload();
    }
  });
  document.body.append(pill, setup);
}
function panel(name) {
  setup.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== name; });
  if (name === 'cloud') {
    const inn = CLOUD.signedIn();
    setup.querySelectorAll('[data-in]').forEach(x => { x.hidden = !inn; });
    setup.querySelectorAll('[data-out]').forEach(x => { x.hidden = inn; });
    $s('[data-email]').textContent = CLOUD.email();
  } else {
    $s('[data-url]').value = ownerUrl(); $s('[data-key]').value = ls.get(K.key, '');
    $s('[data-panel=server] [data-err]').textContent = lastError && state === 'error' ? lastError : '';
  }
}
/* 계정 전환: 로그인 → 이 계정 자료만 기기에 (cloud.js profile) */
let chooseDone = null;
function chooseData({ remote }) {
  ensureUI(); panel('choose'); setup.hidden = false;
  $s('[data-choose-msg]').textContent = remote
    ? `${CLOUD.email()} 계정에 저장된 학습 자료가 있어요. 이 기기에는 로그인 없이 공부한 자료가 있어요. 둘 중 하나만 남아요.`
    : `이 기기에서 로그인 없이 공부한 자료가 있어요. ${CLOUD.email()} 계정에 저장할까요?`;
  $s('[data-choose=keep]').textContent = remote ? '이 기기 자료로 계정 자료 바꾸기' : '이 계정에 저장하기';
  $s('[data-choose=account]').textContent = remote ? '계정 자료 불러오기 (이 기기 자료는 지움)' : '지우고 새로 시작하기';
  // 계정에 자료가 있으면 '계정 자료 불러오기'를 먼저(추천) 보여 줘요
  const keep = $s('[data-choose=keep]'), acc = $s('[data-choose=account]');
  keep.className = remote ? '' : 'primary'; acc.className = remote ? 'primary' : '';
  if (remote) acc.parentNode.insertBefore(acc, keep); else keep.parentNode.insertBefore(keep, acc);
  return new Promise(ok => { chooseDone = ok; });
}
async function enterAccount() {
  ensureUI(); pillText('계정 자료를 불러오는 중…');
  const r = await CLOUD.profile.enter(chooseData);
  if (r === 'cancel') { setup.hidden = true; status(); toast('로그인을 취소했어요'); return; }
  location.reload();
}
async function logoutAccount() {
  let ok = true;
  const wait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('시간 초과')), ms))]);
  try { await wait(flush(), 20000); } catch (e) { ok = false; }
  try { if (!(await wait(CLOUD.profile.sync({ noApply: true }), 30000))) ok = false; } catch (e) { ok = false; }
  const n = ls.get(K.queue, []).length + (ls.get(K.planQ, null) ? 1 : 0);
  if ((!ok || n) && !confirm('인터넷 연결이 불안정해 아직 드라이브에 저장하지 못한 자료가 있어요.\n지금 로그아웃하면 저장하지 못한 자료는 지워져요.\n\n[취소]를 누르고 인터넷 연결 뒤 다시 로그아웃하는 것을 추천해요. 그래도 로그아웃할까요?')) return;
  await CLOUD.profile.leave();
  location.reload();
}
function pillText(t) { if (!pill) return; pill.className = ''; pill.innerHTML = '<i></i><span></span>'; pill.lastChild.textContent = t; pill.hidden = false; }
function openSetup() { ensureUI(); panel(mode() === 'cloud' ? 'cloud' : 'server'); setup.hidden = false; }
let loginPrompted = false;
function loginNeeded() { status('login'); if (!loginPrompted && !ls.get(K.asked, 0)) { loginPrompted = true; openSetup(); } }
function status(s) {
  if (s) state = s;
  ensureUI(); if (!pill) return;
  const n = ls.get(K.queue, []).length + (ls.get(K.planQ, null) ? 1 : 0);
  let text = '', cls = '';
  if (mode() === 'server' && !ownerUrl()) { text = '서버 연결 설정'; cls = 'err'; }
  else if (mode() === 'cloud' && !CLOUD.signedIn()) { text = n ? `구글 로그인하고 기록 ${n}개 저장` : '구글 로그인하고 기록 저장'; cls = 'err'; }
  else if (mode() === 'cloud' && state === 'login') { text = '눌러서 구글 로그인 이어가기'; cls = 'err'; }
  else if (state === 'error') { text = mode() === 'cloud' ? '드라이브 저장 확인 필요' : '서버 연결 확인 필요'; cls = 'err'; }
  else if (state === 'offline' || !navigator.onLine) text = n ? `오프라인 · 보낼 기록 ${n}개` : '오프라인 · 기기에 저장 중';
  if (!text) { if (!toastTimer) pill.hidden = true; return; }
  pill.className = cls; pill.innerHTML = '<i></i><span></span>'; pill.lastChild.textContent = text; pill.hidden = false;
}
function toast(msg) {
  ensureUI(); if (!pill) return;
  pill.className = 'ok'; pill.innerHTML = '<i></i><span></span>'; pill.lastChild.textContent = msg; pill.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastTimer = 0; status(); }, 3500);
}
// 내 책상 맨 위 프로필 카드 → 계정 표시 + 누르면 계정 창 (화면 코드는 그대로 두고 덧씌움)
function decorateProfile() {
  const card = window.document && document.querySelector('.profile.card'); if (!card || card.dataset.yg) return;
  card.dataset.yg = '1'; card.style.cursor = 'pointer'; card.setAttribute('role', 'button');
  const title = card.querySelector('b'), sub = card.querySelector('.body-s');
  if (mode() === 'cloud') {
    const em = CLOUD.email();
    if (title) title.textContent = em || '구글 로그인 안 됨';
    if (sub) sub.textContent = em ? '내 구글 드라이브에 저장 · 계정 관리' : '눌러서 로그인하면 기록이 드라이브에 저장돼요';
  } else if (sub) sub.textContent = '관리자 구글시트 연동 · 서버 설정';
  card.addEventListener('click', openSetup);
}
window.addEventListener('online', () => { status('online'); flushQuiet(); });
window.addEventListener('offline', () => status('offline'));
let lastPull = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !navigator.onLine) return;
  flushQuiet();
  // 다시 띄우면 다른 기기(PC 등)에서 푼 기록 받기
  if (mode() === 'cloud' && backend().ready() && Date.now() - lastPull > 15e3) { lastPull = Date.now(); readQuestions().then(local => local && refreshInBackground([], local)); }
});
document.addEventListener('DOMContentLoaded', () => {
  status();
  new MutationObserver(decorateProfile).observe(document.body, { childList: true, subtree: true });
  if (CLOUD && CLOUD.profile.mismatch()) { enterAccount().catch(e => { lastError = e.message; status('error'); }); return; }  // 계정 전환이 중간에 끊긴 경우 이어서
  if (mode() === 'cloud' && !CLOUD.signedIn() && !ls.get(K.asked, 0)) { loginPrompted = true; openSetup(); }
});

/* ── 9. google.script.run 대체 (화면 코드 수정 없이 연결) ── */
function runner(ok, fail) {
  return new Proxy({}, {
    get(_, name) {
      if (name === 'withSuccessHandler') return f => runner(f, fail);
      if (name === 'withFailureHandler') return f => runner(ok, f);
      if (typeof name !== 'string') return undefined;
      return (...args) => {
        const fn = LOCAL[name] || ((...a) => remote(name, a));
        Promise.resolve().then(() => fn(...args)).then(r => ok && ok(r), e => { if (e && e.offline) status('offline'); fail && fail(e); });
      };
    }
  });
}
window.google = window.google || {};
window.google.script = { run: runner(null, null) };
window.YG_APP = { flush, openSetup, mode, pending: () => ls.get(K.queue, []).length };

/* ── 설치형 앱(서비스워커) 등록 (APK에서는 native.js가 끔) ── */
if ('serviceWorker' in navigator && !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()))
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
