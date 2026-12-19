/* ── 0. 설정 · 유틸 ─────────────────────────────────────────────── */
const LIVE = typeof google !== 'undefined' && google.script && google.script.run;
const CFG = {
  version: 'V4.14.19',
  subjects: ['보험업법', '보험계약법', '손해사정이론'],
  target: 80,
  // V1.1.1과 같은 브라우저 저장 키를 사용해 같은 기기에서 위치와 기록이 이어집니다.
  keys: {
    legacy: 'yeolgong-retry-order-test-wrong-v1',
    preview: 'yeolgong-retry-order-test-v3-preview',
    expanded: 'yeolgong-retry-order-test-v3-expanded',
    flags: 'yeolgong-retry-flags-v1',
    prefs: 'yeolgong-v4-prefs'
  }
};
const ALL = '전체';
const MARKS = '①②③④⑤';
/* V4.6 문제 형태: 보기 2~5개 객관식 · 보기 칸이 모두 비면 주관식 (서버 shapeQuestion_과 같은 규칙)
   주관식 기록은 객관식과 같은 자리에 1(맞음)·0(틀림)으로 저장 → 오답노트·통계·목표학습이 그대로 동작 */
const isSubj = q => q && q.type === 'subjective';
const QShape = {
  build(opts, rawAnswer, exps) {
    opts = (opts || []).map(o => String(o ?? '').trim());
    while (opts.length && !opts[opts.length - 1]) opts.pop();
    if (!opts.length) {
      const texts = String(rawAnswer ?? '').split(/\s*(?:\||\n)\s*/).map(x => x.trim()).filter(Boolean);
      if (!texts.length) throw Error('주관식 정답을 적어 주세요');
      return { type: 'subjective', options: [], answer: 1, acceptedAnswers: [1], answerTexts: texts, explanations: [] };
    }
    if (opts.length < 2 || opts.length > 5 || opts.some(o => !o)) throw Error('보기는 1번부터 빈칸 없이 2~5개 적어 주세요');
    const n = opts.length, ans = String(rawAnswer ?? '').replace(/[①②③④⑤]/g, m => MARKS.indexOf(m) + 1).split(/[,，、\s]+/).filter(Boolean).map(Number);
    if (!ans.length || ans.some(a => !(Number.isInteger(a) && a >= 1 && a <= n))) throw Error(`정답은 1~${n} 숫자로 적어 주세요`);
    return { type: 'choice', options: opts, answer: ans[0], acceptedAnswers: [...new Set(ans)], explanations: opts.map((_, i) => String((exps || [])[i] ?? '')) };
  },
  norm: x => String(x ?? '').normalize('NFC').toLowerCase().replace(/[\s.,·'"`()[\]{}~!?:;/-]/g, ''),
  match(q, text) { const t = this.norm(text); return !!t && (q.answerTexts || []).some(a => this.norm(a) === t); },
  ident: q => (q.options || []).map((_, i) => i)
};
const DAY = 86400000;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = v => JSON.parse(JSON.stringify(v));
const load = (k, f) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? f; } catch (e) { return f; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const uid = p => globalThis.crypto?.randomUUID?.() || (p || 'evt') + '-' + Date.now() + '-' + Math.random().toString(36).slice(2);
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const stamp = s => Date.parse(s + 'T00:00:00Z');
const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;
function toggleIn(arr, v) { const i = arr.indexOf(v); if (i < 0) arr.push(v); else arr.splice(i, 1); }
function shuffleArr(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// 밑줄 강조: highlights {text, kind:'good'|'bad'}
function mark(text, terms, kind = 'good') {
  text = String(text ?? '');
  const specs = (Array.isArray(terms) ? terms : []).map(t => typeof t === 'string' ? { text: t, kind } : t)
    .filter(t => t && typeof t.text === 'string' && t.text.length).sort((a, b) => b.text.length - a.text.length);
  let out = '', p = 0;
  while (p < text.length) {
    let next = -1, item = null;
    for (const t of specs) { const i = text.indexOf(t.text, p); if (i >= 0 && (next < 0 || i < next)) { next = i; item = t; } }
    if (next < 0) return out + esc(text.slice(p));
    out += esc(text.slice(p, next)) + `<span class="u-${item.kind === 'bad' ? 'bad' : 'good'}">${esc(item.text)}</span>`;
    p = next + item.text.length;
  }
  return out;
}
