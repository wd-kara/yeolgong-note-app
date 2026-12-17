/* ── 3. 학습 리포트 · 기능 잠금 ── */
// 학습 리포트: 날짜별 푼 문제·정답·공부 시간을 이 기기에 모아요 (홈 3칸)
const DayLog = {
  KEY: 'yeolgong-daylog', GAP: 180, last: 0,
  all() { return load(this.KEY, {}); },
  add(ev) {
    if (ev.action !== 'answer' && ev.action !== 'read') return;
    const now = Date.now(), gap = this.last && now - this.last < 600000 ? Math.min(this.GAP, (now - this.last) / 1000) : 30; this.last = now;
    const m = this.all(), d = localDay(), r = m[d] || (m[d] = { n: 0, a: 0, c: 0, sec: 0 }), q = Store.byId.get(ev.questionId);
    r.n++; r.sec = Math.round(r.sec + gap);
    if (ev.action === 'answer' && !ev.skip) { r.a++; if (q && ev.selected != null && isCorrect(q, ev.selected)) r.c++; }
    const keep = Object.keys(m).sort().slice(-120); store(this.KEY, Object.fromEntries(keep.map(k => [k, m[k]])));
  },
  dayKey(off) { const t = new Date(); t.setDate(t.getDate() - off); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); },
  report() {
    const m = this.all(), today = m[this.dayKey(0)] || { sec: 0, n: 0 };
    let streak = 0; for (let i = today.n ? 0 : 1; i < 400 && m[this.dayKey(i)]?.n; i++) streak++;
    let a = 0, c = 0; for (let i = 0; i < 7; i++) { const r = m[this.dayKey(i)]; if (r) { a += r.a; c += r.c; } }
    return { min: Math.round(today.sec / 60), n: today.n, streak, rate: a ? Math.round(c * 100 / a) : null };
  },
};
// 기능 잠금 (무료/플러스). 지금은 모두 무료 사용자로 두고, 결제가 붙으면 Plan.plus만 바꾸면 돼요
const Plan = {
  get plus() { return !!load('yeolgong-plus', false); },
  FEATURES: {}, // 예: { 기능이름: 'plus' } → 플러스에서만
  can(f) { return this.FEATURES[f] !== 'plus' || this.plus; },
  badge: () => '<span class="plus-badge">플러스</span>'
};
