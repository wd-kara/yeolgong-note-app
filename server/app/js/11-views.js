// ㅇㄴ 임시 로고 (테마 색상을 따라가요). 정식 로고가 나오면 이것만 바꾸면 돼요
const LOGO = '<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--color-brand-default)"/><circle cx="11.5" cy="12" r="5" fill="none" stroke="var(--color-on-brand)" stroke-width="3"/><path d="M18 8v12.5a3 3 0 0 0 3 3h5" fill="none" stroke="var(--color-on-brand)" stroke-width="3" stroke-linecap="round"/></svg>';
const V = {
  wrongIds() { return Store.all.filter(isWrong).map(q => q.id); },
  bar: (v, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div>`,
  top(title, { back = null, right = '', sync = true } = {}) {
    return `<header class="topbar">${back ? `<button class="icon-btn" data-act="${back}" aria-label="뒤로">${ic('back')}</button>` : ''}<h1>${title === '열공노트' ? LOGO : ''}${title}</h1>${right}${sync ? '<button class="sync-chip" data-sync data-act="tab" data-v="desk" aria-label="동기화 상태"></button>' : ''}</header>`;
  },
  loading() { return `${this.top('열공노트')}${UI.slow ? '<div class="banner">구글시트 응답이 늦어지고 있어요. 문제 수가 많으면 처음 한 번은 30초 넘게 걸릴 수 있어요. 계속 이 화면이면 새로고침해 주세요.</div>' : ''}<div class="sk" style="height:132px;margin-top:8px"></div><div class="sk" style="height:96px;margin-top:12px"></div><div class="sk" style="height:220px;margin-top:12px"></div><p class="state" style="padding:16px">문제은행을 불러오는 중이에요</p>`; },
  crash(e) {
    const msg = String(e && (e.stack || e.message) || e).split('\n').slice(0, 4).join('\n');
    return `${this.top('열공노트', { sync: false })}<div class="state"><div class="em">!</div><b>화면을 그리다 오류가 났어요</b><p class="body-s" style="margin-top:6px">학습 기록은 구글시트에 안전하게 남아 있어요. 아래 내용을 캡처해 보내 주시면 바로 고칠게요.</p><pre class="diag">${esc(CFG.version + ' · ' + (UI.view || '') + '\n' + msg)}</pre><button class="btn primary" data-act="tab" data-v="home">홈으로</button> <button class="btn secondary" data-act="reset-local">이 기기 임시 데이터 지우고 다시 열기</button></div>`;
  },
  error() { return `${this.top('열공노트', { sync: false })}<div class="state"><div class="em">!</div><b>문제은행을 불러오지 못했어요</b><p class="body-s" style="margin-top:6px">${esc(Store.error)}</p><p class="body-s">푼 기록은 기기와 구글시트에 안전하게 남아 있어요</p><button class="btn primary" data-act="reload">다시 시도</button></div>`; },
  qCard(q, extra = '') {
    const h = hist(q);
    return `<span class="grow"><span class="caption tert">${esc(q.subject)} · ${q.year} 제${q.exam}회 · ${q.number}번 · ${esc(q.categoryMiddle || '')}</span><span class="t">${esc(q.question)}</span></span>${extra || (h.wrong ? `<span class="pill">오답 ${h.wrong}${h.unanswered ? ' · 미응답 ' + h.unanswered : ''}</span>` : h.legacy ? '<span class="pill">구버전 오답</span>' : '')}`;
  },

  /* ── 풀이 ── */
  // 지금 풀이 화면의 문제·상태 (모든 풀이는 Side 세션 하나로 돌아가요)
  ctx() {
    const s = Side.s, q = Side.q(); if (!s || !q) return null;
    const reading = s.study === 'reading', sel = s.answers[q.id], done = reading ? s.reads.includes(q.id) : sel !== undefined;
    return { q, s, reading, sel, done, order: reading ? QShape.ident(q) : s.orders[q.id] || QShape.ident(q), pos: s.pos, total: s.ids.length, label: s.label || '바로 풀기', override: UI.override, expanded: Store.prefs.expanded !== false,
      states: s.ids.map(id => reading ? (s.reads.includes(id) ? 'r' : '') : s.answers[id] === undefined ? '' : isCorrect(Store.byId.get(id), s.answers[id]) ? 'c' : 'w') };
  },
  // 주관식: 답 입력 → 정답과 같으면 자동 채점, 다르면 모범답안을 보고 스스로 채점
  subjBox(q, reveal, selfGrade, label) {
    if (reveal) return UI.subjText ? `<div class="card subj-mine"><span class="caption tert">내 답</span><p>${esc(UI.subjText)}</p></div>` : '';
    if (selfGrade) return `<div class="card subj-mine"><span class="caption tert">내 답</span><p>${UI.subjText ? esc(UI.subjText) : '<span class="tert">(입력 안 함)</span>'}</p></div><div class="verdict">모범답안 · ${label}</div><p class="note" style="margin:8px 0 0">내 답이 맞았나요? 스스로 채점해 주세요.</p>`;
    return `<textarea class="input subj-in" id="subj-in" rows="3" placeholder="답을 입력하세요 (비워 두고 '답 확인'을 누르면 정답을 보고 스스로 채점해요)" ${Rec.busy ? 'disabled' : ''}>${esc(UI.subjText || '')}</textarea>`;
  },
  // V4.9: 정답 확인 후 보기 바로 아래에 그 보기의 해설 (정답·내 선택은 펼침, 나머지는 눌러서 보기)
  optExp(q, i, ok, mine, hl, reading) {
    const t = q.explanations?.[i]; if (!t || reading) return '';  // 회독 모드는 보기별 해설 없이 아래 상세해설·핵심이론으로
    const body = mark(t, hl.gpt), cls = ok ? 'ok' : mine ? 'bad' : '';
    return ok || mine ? `<div class="optx ${cls}">${body}</div>` : `<details class="optx"><summary>해설 보기</summary><div>${body}</div></details>`;
  },
  solve() {
    const x = this.ctx();
    if (!x) return Side.s?.kind === 'cram' ? this.cramDone() : Side.s?.kind === 'card' ? this.cardDone() : this.sideDone();
    const { q, reading, sel, order } = x, h = hist(q), answered = !reading && sel !== undefined, reveal = reading || answered;
    const show = reveal && (x.override ?? x.expanded), changed = order.some((v, i) => v !== i), hl = q.highlights || {}, pick = UI.pick;
    const subj = isSubj(q), label = subj ? q.answerTexts.map(esc).join(' / ') : accepted(q).map(n => MARKS[order.indexOf(n - 1)]).sort().join(', ');
    const selfGrade = subj && !reveal && UI.subjSelf === q.id;
    const opts = subj ? this.subjBox(q, reveal, selfGrade, label) : order.map((i, j) => {
      const ok = isCorrect(q, i + 1), mine = answered && sel === i + 1;
      const cls = reveal && ok ? 'correct' : mine ? 'wrong' : !reveal && pick === i + 1 ? 'sel' : '';
      return `<button class="opt ${cls}" data-act="pick" data-v="${i + 1}" ${reveal || Rec.busy ? 'disabled' : ''} aria-pressed="${pick === i + 1}"><span class="no">${j + 1}</span><span class="tx">${show ? mark(q.options[i], hl.options?.[i]) : esc(q.options[i])}</span>${reveal && ok ? '<span class="st">정답</span>' : mine ? '<span class="st">내 선택</span>' : ''}</button>${reveal ? this.optExp(q, i, ok, mine, hl, reading) : ''}`;
    }).join('') + (reveal && !subj && q.reference ? `<p class="ref">${esc(q.reference)}</p>` : '');
    const histLine = `회독 ${totalRead(h)} · <span class="ok-t">정답 ${h.correct}</span> · <span class="bad-t">오답 ${h.wrong}${h.unanswered ? ` (미응답 ${h.unanswered})` : ''}</span> · 정답률 ${rateOf(h) === null ? '—' : rateOf(h) + '%'} · 연속 정답 ${h.streak}${h.legacy ? ' · 구버전 오답 이력' : ''}`;
    const verdict = !reveal ? '' : reading ? `<div class="verdict">${ic('check')} 회독 학습 · 정답 ${label}</div>`
      : sel === null ? `<div class="verdict no">미응답 오답 · 정답 ${label}</div>` : isCorrect(q, sel) ? `<div class="verdict ok">${ic('check')} 정답이에요 · ${label}</div>` : `<div class="verdict no">오답이에요 · 정답은 ${label}</div>`;
    // 해설 = 상세해설(교재 원문) → 핵심이론(유형 공통·문제별 정리, 예전 이름 핵심정리) 순서 (12/18 사용자). 내용이 없는 칸은 제목까지 숨겨요. [해설 다 열어두기/다 닫아두기]로 둘 다 접고 펴요
    const notes = [...new Set([q.typeNote, q.summary].map(t => String(t || '').trim()).filter(Boolean))];  // 유형 공통 → 이 문제만
    const blocks = [q.explanationText ? `<section class="xp xp-orig"><h4>상세해설</h4><div class="in">${changed ? `<p class="note" style="margin:0 0 8px">교재 원문 번호 유지 · ${order.map((i, j) => `현재 ${MARKS[j]} = 원문 ${MARKS[i]}`).join(' · ')}</p>` : ''}<div class="orig">${mark(q.explanationText, hl.original)}</div>${q.source ? `<p class="ref">${esc(q.source)}</p>` : ''}</div></section>` : '',
      notes.length ? `<section class="xp xp-sum"><h4>핵심이론</h4>${notes.map(t => `<div class="in">${noteHtml(t)}</div>`).join('')}</section>` : ''].filter(Boolean);
    const expl = show ? blocks.join('') : '';
    const segs = `<div class="row-b"><span class="caption brand-t">${esc(x.label)} · ${reading ? '회독 모드' : '문제풀이 모드'}</span></div>${Side.s?.kind === 'cram' && x.label === Side.s.label ? `<p class="cram-line">${Cram.line(Side.s, x.pos)}</p>` : ''}${this.bar(pct(x.pos + (x.done ? 1 : 0), x.total))}`;
    const last = x.pos === x.total - 1;
    const main = reveal ? `<button class="btn primary l" data-act="next" ${Rec.busy ? 'disabled' : ''}>${last ? '결과 보기' : '다음 문제'}</button>`
      : selfGrade ? `<div style="display:flex;gap:8px"><button class="btn secondary l" style="flex:1" data-act="subj-self" data-v="0" ${Rec.busy ? 'disabled' : ''}>틀렸어요</button><button class="btn primary l" style="flex:1" data-act="subj-self" data-v="1" ${Rec.busy ? 'disabled' : ''}>맞았어요</button></div>`
      : subj ? `<button class="btn primary l" data-act="subj-check" ${Rec.busy ? 'disabled' : ''}>답 확인</button>`
      : pick ? `<button class="btn primary l" data-act="check" ${Rec.busy ? 'disabled' : ''}>정답 확인</button>` : `<button class="btn secondary l" data-act="skip-show" ${Rec.busy ? 'disabled' : ''}>모르겠어요 · 정답 보기</button>`;
    return { focus: true, html: `<header class="topbar solvebar"><button class="icon-btn" data-act="solve-close" aria-label="닫기">${ic('close')}</button><h1 class="qcount">${x.pos + 1} <span class="tert">/ ${x.total}</span></h1>
        <button class="icon-btn ${h.bookmark ? 'on' : ''}" data-act="bookmark" aria-label="${h.bookmark ? '중요문제 해제' : '중요문제 등록'}" aria-pressed="${h.bookmark}">${ic('star', h.bookmark ? 'fill' : '')}</button><button class="icon-btn" data-act="grid" aria-label="문제 목록">${ic('grid')}</button></header>
      <div class="solve-head">${segs}</div>
      <div class="qmeta"><span class="chip info">${q.year} · 제${q.exam}회</span><span class="chip info">${esc(q.subject)}</span><span class="chip info">원문 ${q.number}번</span><span class="chip info">${esc(q.categoryMiddle || q.categoryLarge || '')}</span>${h.bookmark ? '<span class="chip info imp">중요</span>' : ''}<button class="chip report-q" data-act="report-q" data-v="${esc(q.id)}">오류 신고</button></div>
      <p class="hist">${histLine}</p>
      ${changed ? '<p class="note" style="margin:0 0 8px">선지 순서 변경 적용 · 문제 번호 및 채점 기준은 유지</p>' : ''}
      <p class="question">${String(q.number).padStart(2, '0')}. ${esc(q.question)}</p>${opts}${verdict}
      ${reveal && blocks.length ? `<div class="explain-bar"><button class="btn ghost sm" data-act="explain-toggle" aria-expanded="${show}">${show ? '해설 다 닫아두기 −' : '해설 다 열어두기 ＋'}</button></div>` : ''}${expl}
      ${Rec.error && Rec.pending ? '<div class="banner bad">기록 저장을 완료하지 못했어요. 같은 기록을 다시 저장해요.<button data-act="rec-retry">저장 재시도</button></div>' : ''}
      <div class="card flag-card"><label class="toggle"><span><b>다시 풀기 · 집중 복습 대상</b><span class="caption tert">오답노트에 모여요</span></span><input type="checkbox" data-act-change="flag" ${getFlag(q.id) ? 'checked' : ''}></label><button class="link" data-act="list-add-one">${List.a.includes(q.id) ? '학습리스트에 담김' : '학습리스트에 담기'}</button></div>
      <p class="note">${reading ? '해설을 읽고 다음 문제로 넘어가면 회독에 반영돼요. 정오답은 집계하지 않아요.' : answered ? '' : "모르겠으면 '정답 보기'를 눌러요. 오답(미응답)으로 기록되고 정답과 해설이 바로 보여요."}</p>`,
      cta: `${x.pos === 0 && UI.solveFrom?.view === 'weak' ? '<button class="btn secondary l prev" data-act="solve-close">이론으로</button>'  // 이론학습에서 들어온 첫 문제: 이전 = 이론으로 돌아가기
        : `<button class="btn secondary l prev" data-act="prev" ${x.pos === 0 || Rec.busy ? 'disabled' : ''}>이전</button>`}${main}` };
  },

  /* ── 결과 ── */
  retryCards() {
    return `<h3 class="section-t">다시 풀 때</h3><div class="choice-cards">${[[false, '기존 순서 유지', '직전 선지 순서 그대로'], [true, '선지 순서 변경', '정답 번호 암기 방지']].map(([v, b, s]) => `<button data-act="retry-order" data-v="${v}" class="${UI.retryChange === v ? 'on' : ''}"><b>${b}</b><span>${s}</span></button>`).join('')}</div><p class="note">문제 순서는 유지돼요. 선지 번호에 의존하는 문제는 순서를 바꾸지 않아요.</p>`;
  },
  sideDone() {
    const s = Side.s, st = Side.stats(), reading = s.study === 'reading';
    return { html: `${this.top(esc(s.label || '풀이') + ' 결과', { back: 'side-close', sync: false })}
      <div class="card score">${reading ? `<p class="display">${st.reads}<small> / ${st.n}</small></p><p class="muted">회독 완료</p>` : `<p class="display">${st.rate}<small>%</small></p><span class="badge ${st.rate >= CFG.target ? 'ok' : ''}">${st.rate >= CFG.target ? `목표 ${CFG.target}% 달성` : `목표 ${CFG.target}% 미달`}</span>
      <div class="tiles" style="margin-top:16px"><div class="tile correct"><b>${st.correct}</b><span>정답</span></div><div class="tile wrong"><b>${st.wrong}</b><span>오답</span></div><div class="tile"><b>${st.unanswered}</b><span>미응답</span></div></div>`}</div>
      ${!reading && st.wrongQs.length ? `<section class="section">${this.retryCards()}</section>` : ''}`,
      cta: `${!reading && st.wrongQs.length ? `<button class="btn secondary l prev" data-act="side-retry">오답 ${st.wrongQs.length}개 다시</button>` : ''}<button class="btn primary l" data-act="side-close">완료</button>`, focus: true };
  },
  /* ── 오답노트 · 학습리스트 ── */
  wrong() {
    const tab = UI.wtab, sub = UI.wsub;
    const sets = { wrong: Store.all.filter(isWrong), flag: Store.all.filter(q => getFlag(q.id)), bookmark: Store.all.filter(q => hist(q).bookmark), list: List.ids().map(id => Store.byId.get(id)) };
    const seg = `<div class="chips scroll">${[['wrong', '오답'], ['flag', '다시 풀기'], ['bookmark', '중요'], ['list', '학습리스트']].map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-act="wtab" data-v="${k}">${l} ${sets[k].length}</button>`).join('')}</div>`;
    if (tab === 'list') return this.listView(seg, sets.list);
    let qs = sets[tab].filter(q => subjectMatch(q, sub));
    qs = tab === 'wrong' ? qs.sort((a, b) => hist(b).wrong - hist(a).wrong || ordered(a, b)) : qs.sort(ordered);
    const subs = [ALL, ...CFG.subjects.filter(s => sets[tab].some(q => q.subject === s))];
    const names = { wrong: '오답 문제 풀기', flag: '다시 풀기 체크 문제 풀기', bookmark: '중요문제 풀기' };
    return { html: `${this.top('오답노트', { back: 'go-study' })}${seg}
      <div class="chips" style="margin-top:12px">${subs.map(s => `<button class="chip ${sub === s ? 'on' : ''}" data-act="wsub" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      ${qs.length ? `<section class="section"><h3>${qs.length}문제 <button class="link" data-act="list-add-many">모두 학습리스트에 담기</button></h3><div class="card list-card">${qs.map(q => `<div class="list-item"><button class="grow row-btn" data-act="quick-one" data-v="${q.id}">${this.qCard(q, tab === 'wrong' ? '' : getFlag(q.id) && tab === 'flag' ? '<span class="pill">체크</span>' : '<span class="pill imp">중요</span>')}</button><button class="icon-btn sm" data-act="list-add-q" data-v="${q.id}" aria-label="학습리스트에 담기">${List.a.includes(q.id) ? ic('check', 'ok') : ic('plus')}</button></div>`).join('')}</div></section>`
        : `<div class="state"><div class="em">${ic('check')}</div><b>${tab === 'wrong' ? '틀린 문제가 없어요' : tab === 'flag' ? '다시 풀기 체크한 문제가 없어요' : '중요문제가 없어요'}</b><p class="body-s">${tab === 'wrong' ? '새 세트를 풀면 오답이 여기에 모여요' : '풀이 화면에서 체크하거나 ☆를 누르면 여기에 모여요'}</p><button class="btn primary" data-act="tab" data-v="study">문제 풀러 가기</button></div>`}`,
      cta: qs.length ? `<div class="cta-sum"><b>${qs.length}문제</b>${sub === ALL ? '전체 과목' : esc(sub)}</div><button class="btn primary l" data-act="quick-start" data-v="${tab}">${names[tab]}</button>` : '' };
  },
  listView(seg, qs) {
    const cats = {}; qs.forEach(q => { const k = q.categoryMiddle || '미분류'; cats[k] = (cats[k] || 0) + 1; });
    const f = UI.p.lcat && cats[UI.p.lcat] ? UI.p.lcat : ALL, shown = qs.filter(q => f === ALL || (q.categoryMiddle || '미분류') === f), edit = UI.edit;
    return { html: `${this.top('오답노트', { back: 'go-study', right: qs.length ? `<button class="link" data-act="edit">${edit ? '완료' : '편집'}</button>` : '' })}${seg}
      ${qs.length ? `<div class="row-b section"><b class="title-m">학습리스트</b><span class="body-s muted">${qs.length}문제 · 담은 순서대로</span></div>
      <div class="chips scroll" style="margin-top:8px"><button class="chip ${f === ALL ? 'on' : ''}" data-act="lcat" data-v="${ALL}">전체 ${qs.length}</button>${Object.entries(cats).map(([k, n]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="lcat" data-v="${esc(k)}">${esc(k)} ${n}</button>`).join('')}</div>
      <div class="card list-card section">${shown.map(q => `<div class="list-item"><span class="tag">${esc((q.categoryMiddle || '미분류').slice(0, 6))}</span><span class="grow"><span class="t">${esc(q.topic || q.question)}</span><span class="caption tert">${q.year} · ${esc(q.subject)} ${q.number}번 · ${studied(q) ? (isWrong(q) ? '오답 ' + hist(q).wrong : '정답 ' + hist(q).correct) : '미학습'}</span></span>${edit ? `<button class="icon-btn sm" data-act="list-move" data-v="${q.id}" data-d="-1" aria-label="위로">${ic('up')}</button><button class="icon-btn sm" data-act="list-move" data-v="${q.id}" data-d="1" aria-label="아래로">${ic('down')}</button><button class="icon-btn sm" data-act="list-remove" data-v="${q.id}" aria-label="빼기">${ic('close')}</button>` : ''}</div>`).join('')}</div>
      ${edit ? '<button class="btn danger section" data-act="list-clear">학습리스트 비우기</button>' : ''}`
      : `<div class="state"><div class="em">${ic('plus')}</div><b>학습리스트가 비어 있어요</b><p class="body-s">유형 순서, 오답노트, 풀이 화면에서 문제를 담을 수 있어요</p><button class="btn primary" data-act="tab" data-v="study">학습카드로 가기</button></div>`}`,
      cta: shown.length ? `<div class="cta-sum">담은 문제 <b style="display:inline;color:var(--color-brand-default)">${shown.length}개</b><br>예상 ${Math.max(1, Math.round(shown.length * 1.2))}분</div><button class="btn primary l" data-act="list-start">학습리스트 풀기</button>` : '' };
  },

  /* ── 통계 ── */
  stats() {
    const all = Store.all, hs = all.map(hist), c = hs.reduce((s, h) => s + h.correct, 0), w = hs.reduce((s, h) => s + h.wrong, 0), r = hs.reduce((s, h) => s + h.read, 0), st = all.filter(studied).length;
    const dist = [0, 0, 0, 0, 0, 0]; all.forEach(q => dist[Math.min(5, passes(q))]++);
    const mids = {}; all.forEach(q => { const h = hist(q), k = middleOf(q); const m = mids[k] = mids[k] || { c: 0, w: 0, n: 0 }; m.c += h.correct; m.w += h.wrong; m.n++; });
    const weak = Object.entries(mids).filter(([, m]) => m.c + m.w).map(([k, m]) => [k, Math.round(m.c * 100 / (m.c + m.w)), m]).sort((a, b) => a[1] - b[1]).slice(0, 6);
    return { html: `${this.top('통계', { back: 'go-study' })}
      <div class="tiles"><div class="tile"><b>${st}<small>/${all.length}</small></b><span>학습한 문제</span></div><div class="tile ${c + w && pct(c, c + w) >= CFG.target ? 'correct' : ''}"><b>${c + w ? pct(c, c + w) + '%' : '—'}</b><span>누적 정답률</span></div><div class="tile"><b>${c + w}</b><span>누적 풀이</span></div>
        <div class="tile"><b>${r}</b><span>회독(읽기)</span></div><div class="tile wrong"><b>${this.wrongIds().length}</b><span>오답 문제</span></div><div class="tile"><b>${all.filter(q => hist(q).bookmark).length}</b><span>중요문제</span></div></div>
      <section class="section"><h3>과목별 정답률</h3><div class="card">${CFG.subjects.map(s => { const qs = all.filter(q => q.subject === s), cc = qs.reduce((a, q) => a + hist(q).correct, 0), ww = qs.reduce((a, q) => a + hist(q).wrong, 0); return `<div class="subj-row"><span>${s}</span>${this.bar(cc + ww ? pct(cc, cc + ww) : 0, cc + ww && pct(cc, cc + ww) >= CFG.target ? 'correct' : '')}<span>${cc + ww ? pct(cc, cc + ww) + '%' : '—'}</span></div>`; }).join('')}<p class="caption tert" style="margin-top:6px">초록색은 목표 ${CFG.target}% 이상</p></div></section>
      <section class="section"><h3>회독 분포 <span class="caption tert">문제별 누적 회독 수</span></h3><div class="card dist">${dist.map((n, i) => `<div><i style="height:${Math.max(3, pct(n, all.length))}%"></i><b>${n}</b><span>${i === 5 ? '5회+' : i + '회'}</span></div>`).join('')}</div></section>
      <section class="section"><h3>약한 유형 <span class="caption tert">정답률 낮은 순</span></h3><div class="card list-card">${weak.map(([k, v, m]) => `<button class="list-item" data-act="type-go" data-v="${esc(k)}"><span class="grow"><b class="body-s">${esc(k.split(' / ').slice(1).join(' › '))}</b><span class="caption tert">${esc(k.split(' / ')[0])} · ${m.n}문제</span></span><span class="pill ${v >= CFG.target ? 'ok' : ''}">${v}%</span>${ic('chev', 'tert')}</button>`).join('') || '<p class="body-s muted">아직 풀이 기록이 없어요.</p>'}</div></section>` };
  },

  /* ── 시트 ── */
  sheet() {
    const s = UI.sheet;
    if (s.type === 'confirm') return `<div class="scrim" data-act="sheet-close"></div><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-head"><h2>${esc(s.title)}</h2></div><div class="sheet-body"><p class="muted" style="margin-top:8px">${esc(s.body)}</p></div><div class="sheet-foot"><button class="btn secondary l" data-act="sheet-close">취소</button><button class="btn ${s.danger ? 'danger' : 'primary'} l" data-act="sheet-ok">${esc(s.ok)}</button></div></div>`;
    if (s.type === 'retry') return `<div class="scrim" data-act="sheet-close"></div><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-head"><h2>${esc(s.title)}</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div><div class="sheet-body"><p class="muted">${s.n}문항 · 선지 순서를 선택해 주세요.</p>${this.retryCards()}</div><div class="sheet-foot"><button class="btn primary l" data-act="sheet-ok">학습 시작</button></div></div>`;
    if (s.type === 'grid') {
      const x = this.ctx(); if (!x) return '';
      return `<div class="scrim" data-act="sheet-close"></div><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-head"><h2>문제 목록</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div><div class="sheet-body"><div class="chips" style="margin-bottom:12px"><span class="chip info c">정답</span><span class="chip info w">오답</span><span class="chip info r">회독</span></div><div class="grid-nums">${x.states.map((st, i) => `<button class="${st} ${i === x.pos ? 'cur' : ''}" data-act="grid-go" data-v="${i}">${i + 1}</button>`).join('')}</div></div></div>`;
    }
    if (s.type === 'filter') return this.filterSheet();
    return '';
  },
};
