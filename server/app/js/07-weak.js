/* ── 7. 5분 취약유형 이론학습 ────────────────────────────────────────
   '5분'은 이름일 뿐 시간 제한은 없어요. 한 번에 유형 하나의 핵심정리를 보여 주고 [이전/다음 유형 학습]으로 넘겨요.
   - 범위: 그 학습카드의 교재 (모든 학습은 학습카드에서 시작 · 2026-12-17 결정). 핵심정리가 있는 교재일 때만 버튼이 보여요
   - 순서: 최근 3번 오답률이 높은 유형부터 → 나머지는 교재 유형 순서 (기록이 없으면 교재 순서 그대로)
   - 위치 저장: 다시 열면 지난번에 본 유형의 다음 유형부터
   핵심정리는 교재 파일의 '핵심정리' 탭(유형별, Importer.applyNotes). 예전 문제별 '핵심정리' 칸도 읽어요. 같은 글은 한 번만 보여요. */
// 핵심정리가 있는 문제: 유형 공통(핵심정리 탭) 또는 문제별(핵심정리 칸)
const hasNote = q => !!(q.typeNote || q.summary);
// 핵심이론 글: 교재에 **이렇게** 감싼 말은 테마 강조색으로 (헷갈리기 쉬운 포인트·숫자 등, 12/18 사용자)
//   줄 맨 앞의 **제목**은 소제목(검은 굵은 글씨), 그 밖의 **강조**는 강조색
const noteHtml = t => esc(t).split('\n').map(l => l.replace(/^(\s*)\*\*([^*]+?)\*\*/, '$1<b class="sub">$2</b>').replace(/\*\*([^*]+?)\*\*/g, '<b class="key">$1</b>')).join('<br>');
const Weak = {
  scope(id) {
    const c = Cards.get(id) || Cards.last();
    return c ? { key: 'card:' + c.id, card: c.id, label: Cards.title(c), qs: Cards.base(c) } : { key: 'none', card: null, label: '', qs: [] };
  },
  available(c) { return !!c && Cards.hasSummary(c); },
  // 다음에 열릴 유형 (카드 버튼 설명용)
  next(sc) { const l = this.list(sc), at = l.findIndex(g => g.key === this.pos(sc).key); return l[at < 0 ? 0 : (at + 1) % l.length]; },
  list(sc = this.scope()) {
    const gs = Type.of(sc.qs).filter(g => g.qs.some(hasNote));
    const w = new Map(gs.map(g => [g.key, Attempts.wrongRate(g.qs, Cram.RECENT)]));
    // 같은 오답률이면 핵심정리 탭에 적은 순서 → 교재 문제 순서
    const no = g => Math.min(...g.qs.map(q => q.noteOrder ?? Infinity));
    return gs.map(g => ({ ...g, weak: w.get(g.key), no: no(g) })).sort((a, b) => ((b.weak || 0) - (a.weak || 0)) || (a.no - b.no) || a.index - b.index);
  },
  // 같은 핵심정리 글은 한 번만 (교재 순서)
  // 유형 공통 정리(핵심정리 탭)가 있으면 그것 하나만, 없으면 문제별 정리를 중복 없이 순서대로
  notes(g) {
    const seen = new Set(), uniq = k => g.qs.map(q => String(q[k] || '').trim()).filter(t => t && !seen.has(t) && seen.add(t));
    const common = uniq('typeNote'); return common.length ? common : uniq('summary');
  },
  pos(sc) { return Prog.state.weak[sc.key] || {}; },
  // 홈에서 열기: 지난번 본 유형의 다음 유형
  open(id) {
    const sc = this.scope(id), l = this.list(sc); if (!l.length) { UI.toast('핵심이론이 있는 교재가 없어요'); return; }
    const i = l.findIndex(g => g.key === this.pos(sc).key); if (UI.view !== 'weak') (UI.backOf || (UI.backOf = {})).weak = UI.view;
    this.show(sc, l[i < 0 ? 0 : (i + 1) % l.length].key);
  },
  show(sc, key) { Prog.state.weak[sc.key] = { key, at: Date.now() }; Prog.save(); UI.go('weak', { key, card: sc.card }); },
  step(dir) { const sc = this.scope(UI.p.card), l = this.list(sc), i = l.findIndex(g => g.key === UI.p.key); this.show(sc, l[(Math.max(0, i) + dir + l.length) % l.length].key); }
};
