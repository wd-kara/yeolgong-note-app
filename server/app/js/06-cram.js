/* ── 6. 벼락치기 (학습카드별 10문제씩) ───────────────────────────────
   규칙 (사용자와 정한 것)
   - 한 판 = 10문제, 유형마다 1문제. 카드의 모든 유형이 대상 (카드를 다 안 풀었어도 돼요)
   - 순서: ① 지난 판에 틀린 유형 (맞힐 때까지 다음 판에 다른 문제로 다시)
           ② 최근 3번 오답률이 높은 유형 ③ 기록 없는 유형 (교재 유형 순서) ④ 최근에 다 맞힌 유형 (확인만)
   - 이번 바퀴에서 맞힌 유형은 빠지고, 모든 유형을 다 맞히면 다음 바퀴로 처음부터 다시
   - 같은 유형의 안 본 문제가 없으면 예전에 틀린 문제를 오래된 것부터 다시
   - [취약유형 처음부터 학습] = 바퀴·이어지던 오답을 비우고 최근 3번 오답률로 다시 줄 세우기
   - 회독 판 뒤 [다음 회독하기] = 이번 회독에서 본 유형은 건너뛰고 다음 유형 10개를 회독 (다 보면 처음부터). 풀이 기록·바퀴에는 영향 없음
   진행 = Prog.state.cram[카드id] = { lap, passed[], carry[], seen{유형: [문제id]}, round, read[] } */
const Cram = {
  N: 10, RECENT: 3,
  st(id) { return Prog.state.cram[id] || (Prog.state.cram[id] = { lap: 1, passed: [], carry: [], seen: {}, round: 0 }); },
  skey: id => 'cram:' + id,
  sess(id) { return Prog.state.sessions[this.skey(id)] || null; },
  groups(c) { return Type.of(Cards.base(c)); },
  // 이번 바퀴 유형 순서: 취약(최근 오답률 높은 순) → 기록 없음(교재 순서) → 최근 다 맞힘
  order(gs) {
    const w = new Map(gs.map(g => [g.key, Attempts.wrongRate(g.qs, this.RECENT)]));
    const band = g => { const r = w.get(g.key); return r === null ? 1 : r > 0 ? 0 : 2; };
    return [...gs].sort((a, b) => band(a) - band(b) || (band(a) === 0 ? w.get(b.key) - w.get(a.key) : 0) || a.index - b.index);
  },
  // 한 유형에서 이번 판에 낼 문제
  pickQ(g, st, inRound, carry) {
    const seen = st.seen[g.key] || (st.seen[g.key] = []);
    const free = g.qs.filter(q => !inRound.has(q.id));
    let q = free.find(x => !seen.includes(x.id));
    if (!q && carry) q = free.filter(isWrong).sort((a, b) => Attempts.lastWrongAt(a.id) - Attempts.lastWrongAt(b.id))[0]; // 틀린 문제 중 오래된 것부터
    if (!q && free.length) { st.seen[g.key] = []; q = free[0]; }  // 다 봤으면 처음부터
    if (q && !st.seen[g.key].includes(q.id)) st.seen[g.key].push(q.id);
    return q || null;
  },
  build(c, study) {
    const st = this.st(c.id), reading = study === 'reading', read = st.read || (st.read = []), gs = this.groups(c), byKey = new Map(gs.map(g => [g.key, g])), picks = [], inRound = new Set(), keys = new Set();
    const add = (g, carry) => { const q = this.pickQ(g, st, inRound, carry); if (!q) return false; picks.push([q.id, g.key]); inRound.add(q.id); keys.add(g.key); return true; };
    st.carry = st.carry.filter(k => byKey.has(k));
    for (const k of st.carry) if (picks.length < this.N && !(reading && read.includes(k))) add(byKey.get(k), true);
    let order = this.order(gs), repeat = false, guard = 0;
    while (picks.length < this.N && guard++ < 200) {
      let cand = order.filter(g => !st.passed.includes(g.key) && !keys.has(g.key) && !(reading && read.includes(g.key)));
      if (!cand.length) {
        if (reading && read.length) { read.length = 0; continue; }            // 회독으로 다 봤으면 회독만 처음부터
        if (st.passed.length) { st.lap++; st.passed = []; continue; }        // 한 바퀴 끝 → 처음부터
        if (!repeat) { repeat = true; keys.clear(); continue; }              // 유형이 10개보다 적으면 같은 유형의 다른 문제로 채워요
        break;
      }
      if (!add(cand[0], false)) { keys.add(cand[0].key); if (repeat && !order.some(g => !keys.has(g.key))) break; }
    }
    st.round++;
    if (reading) picks.forEach(([, k]) => { if (!read.includes(k)) read.push(k); });
    return { ids: picks.map(p => p[0]), groupOf: Object.fromEntries(picks) };
  },
  // 한 판이 끝나면 맞힌 유형은 이번 바퀴에서 빼고, 틀린 유형은 다음 판에 다시 (한 번만 반영)
  settle(s) {
    if (!s || s.settled || s.study !== 'quiz') return;
    const st = this.st(s.cardId);
    for (const id of s.ids) {
      const k = s.groupOf[id], a = s.answers[id], q = Store.byId.get(id); if (!k || !q || a === undefined) continue;
      if (isCorrect(q, a)) { if (!st.passed.includes(k)) st.passed.push(k); st.carry = st.carry.filter(x => x !== k); }
      else if (!st.carry.includes(k)) st.carry.push(k);
    }
    s.settled = true; Prog.save();
  },
  begin(id, study) {
    const c = Cards.get(id); if (!c) return;
    const old = this.sess(id); if (old) this.settle(old);
    const r = this.build(c, study);
    if (!r.ids.length) { UI.toast('이 카드 교재에 문제가 없어요'); return; }
    Cards.touch(id);
    Side.open(Side.make({ key: this.skey(id), kind: 'cram', cardId: id, ids: r.ids, groupOf: r.groupOf, study, types: this.groups(c).length, readBefore: Math.max(0, (this.st(id).read || []).length - new Set(Object.values(r.groupOf)).size), label: '벼락치기 · ' + Cards.title(c), round: this.st(id).round }));
  },
  // 회독으로 본 10문제를 그대로 풀어 보기
  solveSame(id) {
    const s = this.sess(id); if (!s) return;
    Side.open(Side.make({ ...s, study: 'quiz', settled: false }));
  },
  restartWeak(id) { const s = this.sess(id); this.settle(s); Object.assign(this.st(id), { lap: 1, passed: [], carry: [] }); Prog.save(); this.begin(id, s?.study || 'quiz'); },
  // 풀이 화면 위 한 줄: 회독이면 이번에 회독한 유형 수, 풀이면 이번 바퀴에 맞힌 유형 수 / 카드 전체 유형
  line(s, pos) {
    const st = this.st(s.cardId), n = s.types || this.info(s.cardId).types;
    return s.study === 'reading' ? `회독한 유형 ${Math.min((s.readBefore || 0) + pos + 1, n)} / 전체 ${n}유형` : `맞힌 유형 ${st.passed.length} / 전체 ${n}유형 · ${st.lap}바퀴째`;
  },
  info(id) { const st = this.st(id), c = Cards.get(id), n = c ? this.groups(c).length : 0; return { lap: st.lap, passed: st.passed.length, carry: st.carry.length, types: n }; }
};
