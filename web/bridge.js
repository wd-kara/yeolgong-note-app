/* ════════════════════════════════════════════════════════════════
   열공노트 앱 연결 모듈 (bridge.js)
   - 화면 코드(Apps Script와 같은 V4 화면)는 그대로 두고, google.script.run 자리를 이 모듈이 대신합니다.
   - 문제: 기기에 저장(처음엔 앱에 들어 있는 data/questions.json) → 인터넷이 되면 바뀐 경우에만 새로 내려받기
   - 학습 기록·위치: 기기에 먼저 저장하고 바로 화면에 반영 → 인터넷이 되면 구글시트로 자동 전송
   - 목표학습 동기화(getGoalSync/saveGoalSync)는 원래처럼 서버와 직접 주고받습니다(오프라인이면 화면이 '동기화 확인'을 표시).
   모듈 순서: 1 설정·저장소 → 2 서버 호출 → 3 문제 저장 → 4 기록 계산 → 5 전송 대기열 → 6 화면 함수 → 7 상태 표시 → 8 google.script.run 대체
   ════════════════════════════════════════════════════════════════ */
(function () {
'use strict';

/* ── 1. 설정 · 저장소 ── */
const CFG = Object.assign({ execUrl: '', bundle: 'data/questions.json', timeoutMs: 45000, batch: 100 }, window.YG_CONFIG || {});
const K = { url: 'yg-app-exec-url', hist: 'yg-app-history', plan: 'yg-app-plan', planQ: 'yg-app-plan-pending', queue: 'yg-app-queue', qcopy: 'yg-app-questions' };
const DATA_CACHE = 'yg-data-v1', Q_KEY = new URL('__data/questions.json', location.href).href;
const VALID = /^https:\/\/script\.google\.com\/(a\/[^/]+\/)?macros\/s\/[\w-]+\/exec$/;
const ls = {
  get(k, f) { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? f; } catch (e) { return f; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
if (new URLSearchParams(location.search).has('reset')) ls.del(K.url);
const execUrl = () => { const c = String(CFG.execUrl || '').trim(); return VALID.test(c) ? c : (localStorage.getItem(K.url) || ''); };
const offlineErr = msg => Object.assign(Error(msg), { offline: true });

/* ── 2. 서버 호출 (Code.gs V4.2 doPost) ── */
async function remote(fn, args) {
  const url = execUrl();
  if (!url) throw offlineErr('서버 주소가 아직 설정되지 않았어요');
  if (!navigator.onLine) throw offlineErr('인터넷에 연결되어 있지 않아요');
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), CFG.timeoutMs);
  let res;
  try {
    // text/plain으로 보내면 브라우저 사전확인(CORS preflight) 없이 Apps Script에 바로 전달됩니다.
    res = await fetch(url, { method: 'POST', body: JSON.stringify({ fn, args }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: ctl.signal });
  } catch (e) { throw offlineErr('서버에 연결할 수 없어요. 웹앱 액세스가 "모든 사용자"인지 확인해 주세요'); }
  finally { clearTimeout(t); }
  let j;
  try { j = await res.json(); } catch (e) { throw Error('서버 응답을 읽지 못했어요. Code.gs V4.4.0으로 새 버전 배포했는지 확인해 주세요'); }
  if (!j || !j.ok) throw Error(j && j.error || '서버 오류');
  return j.result;
}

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
function applyEvent(h, e) {
  if (e.action === 'reset') {
    for (const k of Object.keys(h)) if (e.subject === '*' || h[k].subject === e.subject) {
      if (h[k].bookmark) h[k] = { ...blank(), subject: h[k].subject, bookmark: true }; else delete h[k];
    }
    return h;
  }
  const q = byId.get(e.questionId); if (!q) return h;
  const x = h[q.id] = { ...blank(), ...h[q.id], subject: q.subject };
  if (e.action === 'read') x.read++;
  else if (e.action === 'answer') {
    const acc = Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length ? q.acceptedAnswers : [q.answer];
    if (e.selected === null) { x.wrong++; x.unanswered++; x.streak = 0; }
    else if (acc.includes(e.selected)) { x.correct++; x.streak++; }
    else { x.wrong++; x.streak = 0; }
  }
  else if (e.action === 'bookmark_on') x.bookmark = true;
  else if (e.action === 'bookmark_off') x.bookmark = false;
  return h;
}
const viewHistory = () => ls.get(K.queue, []).reduce(applyEvent, JSON.parse(JSON.stringify(ls.get(K.hist, {}))));

/* ── 5. 전송 대기열: 기록 → 학습 위치 순서로 보냄 ── */
let flushing = null, lastError = '';
function flush() {
  if (flushing) return flushing;
  flushing = (async () => {
    for (;;) {
      const q = ls.get(K.queue, []); if (!q.length) break;
      const part = q.slice(0, CFG.batch);
      const r = JSON.parse(await remote('recordStudyBatch', [part]));
      const sent = new Set(part.map(e => e.eventId));
      ls.set(K.queue, ls.get(K.queue, []).filter(e => !sent.has(e.eventId)));
      ls.set(K.hist, r.history || {});
      if (r.rejected && r.rejected.length) console.warn('[열공노트] 서버가 거부한 기록', r.rejected);
    }
    const plan = ls.get(K.planQ, null);
    if (plan) {
      await remote('saveStudyPlan', [plan]);
      const cur = ls.get(K.planQ, null); if (cur && cur.savedAt === plan.savedAt) ls.del(K.planQ);
    }
    lastError = ''; status(navigator.onLine ? 'online' : 'offline');
  })().catch(e => { lastError = e.message; status(e.offline ? 'offline' : 'error'); throw e; })
    .finally(() => { flushing = null; });
  return flushing;
}
const flushQuiet = () => flush().catch(() => {});

/* ── 6. 화면이 부르는 함수 (이름·응답 형식은 Code.gs와 동일) ── */
async function getStudyDataV4(legacyIds) {
  const local = await readQuestions();
  await flushQuiet();
  try {
    const r = JSON.parse(await remote('getStudyDataApp', [legacyIds || [], local && local.qver || '']));
    let questions = r.questions;
    if (questions) {
      await writeQuestions({ qver: r.qver, savedAt: Date.now(), questions });
      if (local) toast(`문제 ${questions.length}개를 최신으로 내려받았어요`);
    } else questions = local.questions;
    byId = new Map(questions.map(q => [q.id, q]));
    ls.set(K.hist, r.history || {});
    const plan = ls.get(K.planQ, null) || r.plan || null;
    ls.set(K.plan, plan);
    status('online');
    return JSON.stringify({ questions, history: viewHistory(), plan });
  } catch (e) {
    if (!local) { status(e.offline ? 'offline' : 'error'); throw Error(e.offline && !execUrl() ? '처음 한 번은 서버 연결이 필요해요. 화면 위 "서버 연결 설정"을 눌러 주세요.' : '처음 한 번은 인터넷에 연결해 문제를 내려받아야 해요. (' + e.message + ')'); }
    lastError = e.message; status(e.offline ? 'offline' : 'error');
    byId = new Map(local.questions.map(q => [q.id, q]));
    return JSON.stringify({ questions: local.questions, history: viewHistory(), plan: ls.get(K.planQ, null) || ls.get(K.plan, null) });
  }
}
// 기록은 기기에 먼저 저장하고 바로 반영 → 화면이 서버 응답을 기다리지 않아 빠릅니다.
async function recordStudyV4(event) {
  if (!event || !event.eventId) throw Error('잘못된 기록');
  const q = ls.get(K.queue, []);
  if (!q.some(e => e.eventId === event.eventId)) { q.push(event); if (!ls.set(K.queue, q)) throw Error('기기 저장 공간이 부족해요'); }
  status();
  flushQuiet();
  return JSON.stringify(viewHistory());
}
async function saveStudyPlan(plan) {
  ls.set(K.planQ, plan); ls.set(K.plan, plan);
  flushQuiet();
  return { savedAt: plan && plan.savedAt };
}
const LOCAL = { getStudyDataV4, recordStudyV4, saveStudyPlan };

/* ── 7. 상태 표시 (오프라인·대기 기록·서버 설정) ── */
const css = `
#yg-pill{position:fixed;z-index:9999;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 6px);display:flex;align-items:center;gap:6px;height:28px;padding:0 12px;border-radius:999px;font:600 12px/1 Pretendard,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;background:var(--color-bg-surface,#fff);color:var(--color-text-secondary,#5B6270);border:1px solid var(--color-border-default,#DDE1E6);box-shadow:0 2px 8px rgba(16,24,40,.12);white-space:nowrap;cursor:pointer}
#yg-pill[hidden],#yg-setup[hidden]{display:none}
#yg-pill i{width:8px;height:8px;border-radius:50%;background:#F2A900;flex:none}
#yg-pill.err i{background:#E0453A}#yg-pill.ok i{background:#1E9E62}
#yg-setup{position:fixed;inset:0;z-index:10000;background:rgba(15,17,21,.5);display:flex;align-items:flex-end;justify-content:center}
#yg-setup .box{width:100%;max-width:560px;background:var(--color-bg-surface,#fff);color:var(--color-text-primary,#191C21);border-radius:24px 24px 0 0;padding:24px 20px calc(24px + env(safe-area-inset-bottom));font:15px/1.5 Pretendard,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
#yg-setup h2{margin:0 0 8px;font-size:18px}#yg-setup p{margin:0 0 12px;font-size:13px;color:var(--color-text-secondary,#5B6270)}
#yg-setup input{width:100%;box-sizing:border-box;min-height:48px;border-radius:12px;border:1px solid var(--color-border-default,#DDE1E6);background:var(--color-bg-canvas,#F6F7F9);color:inherit;padding:0 14px;font:inherit}
#yg-setup .row{display:flex;gap:8px;margin-top:12px}#yg-setup button{flex:1;min-height:48px;border-radius:12px;border:1px solid var(--color-border-default,#DDE1E6);background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer}
#yg-setup button.primary{background:var(--color-brand-default,#2F5BEA);border-color:transparent;color:var(--color-on-brand,#fff)}
#yg-setup .err{color:#E0453A;font-size:13px;min-height:18px;margin-top:6px}`;
let pill, setup, state = 'online', toastTimer = 0;
function ensureUI() {
  if (pill || !document.body) return;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  pill = document.createElement('button'); pill.id = 'yg-pill'; pill.hidden = true; pill.type = 'button';
  pill.addEventListener('click', () => { if (state === 'offline' && execUrl()) flushQuiet(); else openSetup(); });
  setup = document.createElement('div'); setup.id = 'yg-setup'; setup.hidden = true;
  setup.innerHTML = `<div class="box" role="dialog" aria-label="서버 연결 설정"><h2>서버 연결 설정</h2>
    <p>Apps Script [배포 관리]의 웹앱 URL(…/exec)을 붙여 넣으세요. 이 기기에서 한 번만 하면 돼요.</p>
    <input id="yg-url" type="url" inputmode="url" autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec">
    <div class="err" id="yg-err"></div>
    <div class="row"><button type="button" data-yg="close">닫기</button><button type="button" class="primary" data-yg="save">저장하고 다시 열기</button></div></div>`;
  setup.addEventListener('click', e => {
    const a = e.target.closest('[data-yg]')?.dataset.yg;
    if (e.target === setup || a === 'close') setup.hidden = true;
    if (a === 'save') {
      const v = setup.querySelector('#yg-url').value.trim();
      if (!VALID.test(v)) { setup.querySelector('#yg-err').textContent = 'https://script.google.com/macros/s/…/exec 형태인지 확인해 주세요.'; return; }
      localStorage.setItem(K.url, v); location.reload();
    }
  });
  document.body.append(pill, setup);
}
function openSetup() { ensureUI(); setup.querySelector('#yg-url').value = execUrl(); setup.querySelector('#yg-err').textContent = lastError && state === 'error' ? lastError : ''; setup.hidden = false; }
function status(s) {
  if (s) state = s;
  ensureUI(); if (!pill) return;
  const n = ls.get(K.queue, []).length + (ls.get(K.planQ, null) ? 1 : 0);
  let text = '', cls = '';
  if (!execUrl()) { text = '서버 연결 설정'; cls = 'err'; }
  else if (state === 'error') { text = '서버 연결 확인 필요'; cls = 'err'; }
  else if (state === 'offline' || !navigator.onLine) text = n ? `오프라인 · 보낼 기록 ${n}개` : '오프라인 · 기기에 저장 중';
  if (!text) { if (!toastTimer) pill.hidden = true; return; }
  pill.className = cls; pill.innerHTML = '<i></i><span></span>'; pill.lastChild.textContent = text; pill.hidden = false;
}
function toast(msg) {
  ensureUI(); if (!pill) return;
  pill.className = 'ok'; pill.innerHTML = '<i></i><span></span>'; pill.lastChild.textContent = msg; pill.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastTimer = 0; status(); }, 3500);
}
window.addEventListener('online', () => { status('online'); flushQuiet(); });
window.addEventListener('offline', () => status('offline'));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.onLine) flushQuiet(); });
document.addEventListener('DOMContentLoaded', () => status());

/* ── 8. google.script.run 대체 (화면 코드 수정 없이 연결) ── */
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
window.YG_APP = { flush, openSetup, pending: () => ls.get(K.queue, []).length };

/* ── 설치형 앱(서비스워커) 등록 ── */
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
