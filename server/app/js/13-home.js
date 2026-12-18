/* ── 13. 홈 ───────────────────────────────────────────────────────
   모든 학습은 학습카드에서 시작해요 (2026-12-17 결정). 위에서부터:
   한 줄 요약(오늘 공부 시간 · 연속 학습일 · 가까운 D-day) → 광고 보고 1일 받기 배너 · 광고 자리(무료)
   → 마지막 학습카드 크게 + 버튼 3개(이어서 학습 · 벼락치기 10문제 · 취약유형 이론학습) → 이번 주 학습 → 바로가기 */
const Home = {
  empty() {
    return { html: `${V.top('열공노트')}
      <div class="card state home-empty"><b>공부할 시험을 골라 보세요</b><p class="body-s" style="margin:6px 0 16px">시험을 고르고 학습카드를 만들면 여기서 바로 이어서 공부할 수 있어요.</p>
      <button class="btn primary" data-act="ob-reopen">시험 고르기</button></div>` };
  },
  // 맨 위 한 줄: 오늘 공부 1분 | 연속 1일 | 손해사정사 D-87 (누르면 시험 관리)
  topLine() {
    const r = DayLog.report(), nx = Shelf.nearest();
    return `<p class="topline">오늘 공부 <b>${r.min}분</b><i>|</i>연속 <b>${r.streak}일</b><i>|</i><button data-act="go" data-v="examManage">${nx ? `${esc(nx.e.name)} <b>${Shelf.ddayText(nx.e)}</b>` : '시험일 <b>설정</b>'}</button></p>`;
  },
  // 광고 보고 1일 받기 배너(제휴 광고가 생기면 열림) · 무료 사용자는 그 아래 광고 자리
  ad: () => `<button class="ad-reward calm-hide" data-act="ad-reward"><span class="ico-box ad">${ic('ad')}</span><span class="grow"><b>광고 보고 1일 받기</b><span class="caption tert">30초 광고 · 하루 1번 · 준비 중</span></span><span class="get">받기</span></button>`
    + (Plan.plus ? '' : `<div class="ad-banner calm-hide"><span class="caption tert">광고</span><b>무료 버전 광고 자리</b><span class="caption tert">플러스는 광고 없이 공부해요</span></div>`),
  // 홈 큰 카드: 마지막 학습카드 (카드 이름을 누르면 다른 카드로 바꿔요) + 버튼 3개
  hero(c) {
    if (!c) return `<section class="card hero empty"><p class="caption tert">학습카드</p><h3 class="title-m" style="margin:6px 0 4px">학습카드를 만들어 시작해요</h3>
      <p class="body-s muted">모든 학습은 학습카드에서 시작해요. 교재를 누르면 바로 카드를 만들어 공부할 수 있어요.</p>
      ${Shelf.data.books.slice(0, 4).map(b => `<button class="pick-row" data-act="book-start" data-v="${esc(b.id)}">${ic('book')}<span class="grow"><b>${esc(b.title)}</b><span class="caption tert">문제 ${b.count.toLocaleString()} · 눌러서 학습하기</span></span>${ic('chev', 'tert')}</button>`).join('')}
      <button class="btn primary l" style="margin-top:14px;width:100%" data-act="card-new">${ic('plus')} 학습카드 직접 만들기</button></section>`;
    const st = Cards.stats(c), many = Cards.list.length > 1;
    return `<section class="card hero"><div class="hero-top"><span class="tags">${cardTags(c)}</span></div>
      <button class="hero-name" ${many ? 'data-act="sheet-open" data-v="homeCard"' : 'data-act="card-open" data-v="' + c.id + '"'}><b class="title-l">${esc(Cards.title(c))}</b>${many ? `<span class="caption">바꾸기 ${ic('chev')}</span>` : ''}</button>
      <div class="hero-stats"><span><b>${st.round}</b><small>회독</small></span><span><b>${pct(st.pos, st.total)}%</b><small>${st.finished ? '다 풀었어요' : `${st.pos} / ${st.total}`}</small></span>
        <span><b class="${st.rate === null ? '' : st.rate >= CFG.target ? 'ok-t' : 'bad-t'}">${st.rate === null ? '—' : st.rate + '%'}</b><small>정답률</small></span><span><b>${st.wrongs || 0}</b><small>오답</small></span></div>
      ${V.bar(pct(st.pos, st.total))}${cardActs(c, true)}</section>`;
  },
  // 최근 7일 푼 문제 수 (하루 막대)
  week() {
    const m = DayLog.all(), days = [6, 5, 4, 3, 2, 1, 0].map(i => ({ k: DayLog.dayKey(i), i })), max = Math.max(10, ...days.map(d => m[d.k]?.n || 0)), W = '일월화수목금토';
    const tot = days.reduce((a, d) => a + (m[d.k]?.n || 0), 0);
    return `<section class="card wk"><div class="row-b"><b>이번 주 학습</b><span class="caption tert">7일 동안 ${tot}문제</span></div>
      <div class="wk-bars">${days.map(d => { const n = m[d.k]?.n || 0; return `<span class="${d.i ? '' : 'today'}"><i style="height:${Math.max(4, n * 100 / max)}%"></i><small>${d.i ? W[new Date(d.k + 'T00:00:00').getDay()] : '오늘'}</small></span>`; }).join('')}</div></section>`;
  },
  links: () => `<div class="quick-links"><button class="card" data-act="go" data-v="wrong">${ic('wrong')}<span>오답노트</span></button><button class="card" data-act="go" data-v="stats">${ic('stats')}<span>통계</span></button><button class="card" data-act="tab" data-v="study">${ic('study')}<span>학습카드 ${Cards.list.length}</span></button></div>`,
  view() {
    if (Onboard.needed()) return Onboard.view();
    if (!Cards.list.length && !Shelf.data.books.length) return this.empty();
    const c = Cards.last();
    return { html: `${V.top('열공노트')}${this.topLine()}${this.ad()}${this.hero(c)}${this.week()}${this.links()}` };
  }
};
// 학습카드마다 같은 버튼 3개: 이어서 학습 / 벼락치기 10문제 / 취약유형 이론학습 (핵심정리가 없는 교재면 흐리게 + 누르면 안내, 12/18 결정)
function cardActs(c, big = false) {
  const st = Cards.stats(c), s = Cram.sess(c.id), i = Cram.info(c.id), going = s && s.pos < s.ids.length, w = Weak.available(c) ? Weak.next(Weak.scope(c.id)) : null;
  // 목록(작은 카드)에서는 짧은 이름: 이어서 학습 · 벼락치기 · 이론학습
  const b = (act, cls, icon, label, sub) => `<button class="ca ${cls}" data-act="${act}" data-v="${c.id}">${ic(icon)}<span><b>${big ? label : label.replace(' 10문제', '').replace('취약유형 ', '')}</b>${big && sub ? `<small>${sub}</small>` : ''}</span></button>`;
  return `<div class="card-acts ${big ? 'big' : ''}">${b('card-open', 'main', 'play', '이어서 학습', !st.total ? '교재를 먼저 추가해 주세요' : st.finished ? '다음 회독 시작' : `${st.pos + 1}번째 문제부터`)}
    ${b('cram-open', 'hot', 'stats', '벼락치기 10문제', going ? `풀던 판 ${s.pos} / ${s.ids.length}` : `${i.lap}바퀴째 ${i.passed} / ${i.types}유형`)}
    ${w ? b('weak-open', 'th', 'book', '취약유형 이론학습', '다음: ' + esc(w.label)) : b('weak-none', 'th off', 'book', '취약유형 이론학습', '이 교재에는 핵심이론이 없어요')}</div>`;
}
SHEETS.homeCard = () => `<div class="sheet-head"><h2 class="title-m">홈에 보여 줄 학습카드</h2></div><div class="sheet-body">${Cards.sorted().map(x => { const st = Cards.stats(x); return `<button class="pick-row ${x.id === Cards.last()?.id ? 'on' : ''}" data-act="home-card" data-v="${x.id}"><span class="check">${ic('check')}</span><span class="grow"><b>${esc(Cards.title(x))}</b><span class="caption tert">${st.round}회독 · ${st.pos} / ${st.total}${st.rate === null ? '' : ' · 정답률 ' + st.rate + '%'}</span></span></button>`; }).join('')}</div>`;
V.home = () => Home.view();

/* ── 5분 취약유형 이론학습 화면 ── 유형 하나의 핵심정리 + 이론학습 아래 칸(문항 수·진행률·정답/오답률·버튼) + 이전/다음 */
V.weak = function () {
  const sc = Weak.scope(UI.p.card), l = Weak.list(sc), i = l.findIndex(g => g.key === UI.p.key), g = l[i];
  if (!g) { UI.view = 'home'; return Home.view(); }
  const c = g.qs.reduce((a, q) => a + hist(q).correct, 0), w = g.qs.reduce((a, q) => a + hist(q).wrong, 0), wrongN = g.qs.filter(isWrong).length;
  return { html: `${this.top('취약유형 이론학습', { back: 'weak-back', sync: false })}
    <p class="caption tert" style="margin-top:8px">${esc(sc.label)} · ${i + 1} / ${l.length} 유형${g.weak ? ` · <span class="bad-t">최근 오답률 ${Math.round(g.weak * 100)}%</span>` : ''}</p>
    <section class="card th-read section"><div class="qmeta th-meta"><span class="caption tert">${esc(g.key.split(' / ').slice(0, -1).join(' › '))}</span><button class="chip report-q" data-act="report-type" data-v="${esc(g.key)}">오류 신고</button></div><h2 class="title-m">${esc(g.label)}</h2>
      ${Weak.notes(g).map(t => `<div class="th-note">${noteHtml(t)}</div>`).join('')}</section>
    <section class="card th-foot section"><div class="tiles"><div class="tile"><b>${g.qs.length}</b><span>문항 수</span></div><div class="tile"><b>${g.progress}%</b><span>문제풀이 진행률</span></div><div class="tile ${c + w ? (pct(c, c + w) >= CFG.target ? 'correct' : 'wrong') : ''}"><b>${c + w ? pct(c, c + w) + '% / ' + pct(w, c + w) + '%' : '—'}</b><span>정답 / 오답률</span></div></div>
      <div class="row-b" style="margin-top:12px;gap:8px"><button class="btn secondary" style="flex:1" data-act="type-solve" data-v="${esc(g.key)}">유형 문제풀이</button><button class="btn ${wrongN ? 'danger' : 'secondary'}" style="flex:1" data-act="type-wrong" data-v="${esc(g.key)}" ${wrongN ? '' : 'disabled'}>오답 풀기${wrongN ? ' ' + wrongN : ''}</button></div></section>`,
    cta: `<button class="btn secondary l prev" data-act="weak-step" data-v="-1">이전 유형 학습</button><button class="btn primary l" data-act="weak-step" data-v="1">다음 유형 학습</button>` };
};
