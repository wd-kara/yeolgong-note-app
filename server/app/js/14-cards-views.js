/* ── 14. 학습 탭 (학습카드 목록) · 학습카드 추가/설정 · 결과 화면 ─────────── */
const cardTags = c => {
  const e = Cards.exam(c), bs = (c.books || []).map(id => Shelf.book(id)).filter(Boolean);
  return [e ? `<span class="tag ex">${esc(e.name)}</span>` : '', ...(bs.length ? bs.map(b => `<span class="tag">${esc(b.title)}</span>`) : ['<span class="tag">교재 전체</span>']),
    ...(c.subjects || []).map(s => `<span class="tag sub">${esc(s)}</span>`), rangeCount(c.range) ? `<span class="tag sub">${esc(rangeText(c.range))}</span>` : ''].join('');
};
V.study = function () {
  const list = Cards.sorted(), sort = Prog.state.sort, re = UI.reorder && sort === 'custom';
  const links = `<span class="top-links"><button class="link" data-act="go" data-v="wrong">오답노트</button><button class="link" data-act="go" data-v="stats">통계</button></span>`;
  if (!list.length) return { html: `${this.top('학습카드', { right: links })}
    <div class="card state sl-empty"><b>저장된 학습카드가 없어요</b><p class="body-s" style="margin:6px 0 16px">학습카드를 추가하고 나만의 학습을 시작해 보세요.</p><button class="btn primary" data-act="card-new">${ic('plus')} 학습카드 추가하기</button></div>` };
  const card = (c, i) => {
    const st = Cards.stats(c), canUp = i > 0 && !!list[i - 1].star === !!c.star, canDown = i < list.length - 1 && !!list[i + 1].star === !!c.star;
    return `<div class="card lc ${c.star ? 'starred' : ''}" data-card="${c.id}">
      <div class="lc-top"><span class="tags">${cardTags(c)}</span>${re ? `<button class="icon-btn sm" data-act="card-move" data-v="${c.id}" data-d="-1" aria-label="위로" ${canUp ? '' : 'disabled'}>${ic('up')}</button><button class="icon-btn sm" data-act="card-move" data-v="${c.id}" data-d="1" aria-label="아래로" ${canDown ? '' : 'disabled'}>${ic('down')}</button>`
        : `<button class="icon-btn sm star ${c.star ? 'on' : ''}" data-act="card-star" data-v="${c.id}" aria-label="${c.star ? '별표 해제' : '맨 위에 고정'}">${ic('star', c.star ? 'fill' : '')}</button><button class="icon-btn sm" data-act="card-menu" data-v="${c.id}" aria-label="더보기">⋯</button>`}</div>
      <button class="lc-main" data-act="card-open" data-v="${c.id}" ${re ? 'disabled' : ''}><b class="title-m">${esc(Cards.title(c))}</b>
        <span class="caption tert">${STUDY[c.study]} · ${ORDER_LABEL[c.order] || ''}${c.wrongOnly ? ' · 오답 복습' : ''} · ${Cards.goalOn(c) ? `${st.round}/${st.goal}회독${Cards.daysLeft(c) !== null ? ' · 목표 D' + (Cards.daysLeft(c) >= 0 ? '-' + Cards.daysLeft(c) : '+' + -Cards.daysLeft(c)) : ''}` : st.round + '회독'} ${st.finished ? '완료' : `${st.pos} / ${st.total}`}</span></button>
      ${V.bar(pct(st.pos, st.total))}
      <div class="row-b lc-foot"><span class="body-s">${st.rate === null ? '<span class="tert">아직 푼 기록 없음</span>' : `정답률 <b class="${st.rate >= CFG.target ? 'ok-t' : 'bad-t'}">${st.rate}%</b> · 오답 ${st.wrongs}`}</span><span class="caption tert">${c.at ? '마지막 ' + whenText(c.at) : '새 카드'}</span></div>${re ? '' : cardActs(c)}</div>`;
  };
  return { html: `${this.top('학습카드', { right: links })}
    <div class="row-b sort-row"><div class="seg mini">${Object.entries(SORTS).map(([k, l]) => `<button data-act="card-sort" data-v="${k}" class="${sort === k ? 'on' : ''}">${l}</button>`).join('')}</div>${re ? '<button class="btn primary sm" data-act="reorder-done">완료</button>' : ''}</div>
    ${sort === 'custom' && !re ? '<p class="note" style="margin:0 0 8px">카드를 길게 누르면 순서를 바꿀 수 있어요.</p>' : ''}
    <div class="lc-list">${list.map(card).join('')}</div>
    <button class="card sl-new" data-act="card-new">${ic('plus')} 학습카드 추가</button>` };
};
function whenText(t) {
  const d = new Date(t), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const days = Math.round((stamp(localDay()) - stamp(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)) / DAY);
  return days === 0 ? '오늘 ' + hm : days === 1 ? '어제 ' + hm : (d.getMonth() + 1) + '/' + d.getDate();
}

/* 학습카드 추가·설정: 기본 선택 없음. 시험·교재는 고르기 창으로. 시험일도 여기서 */
const CardForm = {
  blank: () => ({ id: null, exam: null, books: [], subjects: [], range: {}, order: null, study: null, wrongOnly: false, title: '', mode: 'free', goal: 3, goalDate: '', perType: 'all' }),
  draft() { return UI.card || (UI.card = this.blank()); },
  edit(id) { const c = Cards.get(id); UI.card = c ? clone({ id: c.id, exam: c.exam, books: c.books, subjects: c.subjects, range: c.range || {}, order: ORDERS[c.order] ? c.order : c.order === 'wrong' ? 'weak' : null, study: c.study, wrongOnly: !!c.wrongOnly, title: c.title || '', mode: c.mode || 'free', goal: c.goal || 3, goalDate: c.goalDate || '', perType: c.perType || 'all' }) : this.blank(); },
  ready: d => !!(d.exam && d.order && d.study),
  missing(d) { return [!d.exam && '시험', !d.study && '학습 방식', !d.order && '출제 순서'].filter(Boolean); },
  // 미리 보기용 카드 (저장 전)
  preview(d) { return { ...d, books: d.books || [], subjects: d.subjects || [], range: d.range || {} }; },
  // 고른 교재·과목에 없는 세부 범위 값은 빼요 (교재를 바꿨을 때 안 보이는 조건이 남지 않게)
  prune(d) {
    const r = d.range || (d.range = {}), pool = Cards.base({ ...this.preview(d), range: {} });
    if ((r.cat || []).length) { const all = new Set(); const walk = l => l.forEach(n => { all.add(n.path); walk(n.kids); }); walk(catTree(pool)); r.cat = r.cat.filter(x => all.has(x)); }
    for (const x of RANGE) if (x.of && (r[x.k] || []).length) { const ok = new Set(pool.map(x.of)); r[x.k] = r[x.k].filter(v => ok.has(v)); }
  },
  // 세부 범위 접기 칸 (② 교재 바로 아래): 과목 · 분류 나무(여러 칸 체크) · 출제연도 · 출제회차 · 고른 문제 수
  rangeBox(d, subs) {
    const r = d.range || (d.range = {}), open = !!UI.rangeForm, n = Cards.base(this.preview(d)).length;
    const head = `<button class="pick-row range-head ${rangeCount(r) || (d.subjects || []).length ? 'on' : ''}" data-act="cf-range-form" aria-expanded="${open}"><span class="grow"><b>세부 범위 · ${rangeCount(r) || (d.subjects || []).length ? esc([(d.subjects || []).join('·'), rangeText(r)].filter(Boolean).join(' · ')) : '전체'}</b><span class="caption tert">문제 ${n.toLocaleString()}개${open ? '' : ' · 분류 · 출제연도 · 회차로 원하는 파트만'}</span></span>${ic(open ? 'up' : 'down', 'tert')}</button>`;
    if (!open) return head;
    const pool = Cards.base({ ...this.preview(d), range: {} }), sel = r.cat || [];
    const inSel = p => sel.some(x => p === x || p.startsWith(x + SEP)), part = p => sel.some(x => x.startsWith(p + SEP));
    const catOpen = UI.catOpen || (UI.catOpen = {});
    const pool2 = pool.filter(q => inRange(q, r, new Set(['cat'])));   // 연도·회차를 고르면 분류 칸의 문제 수도 그만큼
    const cnt = new Map(); for (const q of pool2) { const p = catPath(q); for (let i = 1; i <= p.length; i++) { const k = p.slice(0, i).join(SEP); cnt.set(k, (cnt.get(k) || 0) + 1); } }
    const tree = (list, depth) => list.map(nd => { const on = inSel(nd.path), pt = !on && part(nd.path), kids = nd.kids.length, op = catOpen[nd.path];
      return `<div class="cat-row" style="padding-left:${depth * 18}px"><button class="cat-chk ${on ? 'on' : pt ? 'part' : ''}" data-act="cf-cat" data-v="${esc(nd.path)}" aria-label="${esc(nd.name)} 선택">${on ? ic('check') : pt ? '−' : ''}</button><button class="cat-name" ${kids ? `data-act="cf-cat-open" data-v="${esc(nd.path)}"` : `data-act="cf-cat" data-v="${esc(nd.path)}"`}><span class="grow">${esc(nd.name)}</span><span class="caption tert">${(cnt.get(nd.path) || 0).toLocaleString()}</span>${kids ? ic(op ? 'up' : 'down', 'tert') : ''}</button></div>${kids && op ? tree(nd.kids, depth + 1) : ''}`; }).join('');
    const chips = (x, fmt) => { const m = new Map(); for (const q of pool) if (inRange(q, r, new Set([x.k]))) { const v = x.of(q); if (v) m.set(v, (m.get(v) || 0) + 1); }
      const vals = [...m.keys()].sort((a, b) => b.localeCompare(a, 'ko', { numeric: true })); if (vals.length < 2 && !(r[x.k] || []).length) return '';
      return `<p class="field-label">${x.label}</p><div class="chips">${vals.map(v => `<button class="chip ${(r[x.k] || []).includes(v) ? 'on' : ''}" data-act="cf-range" data-k="${x.k}" data-v="${esc(v)}">${esc(fmt(v))} <span class="tert">${m.get(v)}</span></button>`).join('')}</div>`; };
    const tr = catTree(pool);
    return `${head}<div class="range-box">
      ${subs.length > 1 ? `<p class="field-label">과목</p><div class="chips">${subs.map(s => `<button class="chip ${(d.subjects || []).includes(s) ? 'on' : ''}" data-act="cf-sub" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
      ${tr.length > 1 || (tr[0] && tr[0].kids.length) ? `<p class="field-label">분류 <span class="caption tert">여러 칸을 골라도 돼요</span></p><div class="cat-tree">${tree(tr, 0)}</div>` : ''}
      ${chips(RANGE_BY.year, v => v + '년')}${chips(RANGE_BY.exam, v => '제' + v + '회')}
      <div class="row-b range-foot"><b>선택한 문제 ${n.toLocaleString()}개</b><button class="btn ghost sm" data-act="cf-range-clear" ${rangeCount(r) || (d.subjects || []).length ? '' : 'disabled'}>전체로</button></div></div>`;
  },
  // 목표학습 펼침 칸: 목표 일정 · 목표 회독 수 · (유형별이면) 유형별 문항 수
  goalBox(d) {
    const days = d.goalDate ? Math.round((stamp(d.goalDate) - stamp(localDay())) / DAY) : '';
    return `<div class="goal-box">
      <p class="field-label">목표 일정</p><div class="row goal-date"><input class="input sm" type="number" min="1" inputmode="numeric" value="${days}" placeholder="100" data-act-change="cf-days" aria-label="목표 일수"><span>일</span><span class="tert">또는</span><input class="input sm" type="date" value="${esc(d.goalDate || '')}" data-act-change="cf-gdate" aria-label="목표 날짜"></div>
      <p class="field-label">목표 회독 수</p><div class="chips">${Array.from({ length: 10 }, (_, i) => i + 1).map(n => `<button class="chip ${(d.goal || 3) === n ? 'on' : ''}" data-act="cf-goal" data-v="${n}">${n}회독</button>`).join('')}</div>
      ${d.order === 'type' ? `<p class="field-label">유형별 문항 수</p><div class="row goal-per"><button class="chip ${d.perType === 'all' || !d.perType ? 'on' : ''}" data-act="cf-per" data-v="all">전체</button><input class="input sm" type="number" min="1" inputmode="numeric" value="${Number(d.perType) > 0 ? d.perType : ''}" placeholder="문항 수" data-act-change="cf-per-n" aria-label="유형별 문항 수"><span>문항씩</span></div><p class="note">유형에 문제가 모자라면 다음 유형에서 채워요.</p>` : ''}
    </div>`;
  },
  html(d) {
    const e = Shelf.exam(d.exam), pv = this.preview(d), bs = e ? Cards.books(pv) : [], subs = [...new Set(bs.flatMap(b => b.subjects))];
    const base = e ? Cards.base(pv) : [], wrongN = base.filter(isWrong).length;
    let no = 0; const step = (t, body, opt) => `<section class="section form-step"><h3><span><span class="step-n">${++no}</span>${t}${opt ? ' <span class="caption tert">선택</span>' : ''}</span></h3>${body}</section>`;
    const chosen = (d.books || []).map(id => Shelf.book(id)).filter(Boolean);
    return `${step('시험', `<button class="pick-row ${e ? 'on' : ''}" data-act="sheet-open" data-v="cardExam"><span class="grow"><b>${e ? esc(e.name) : '시험을 골라 주세요'}</b>${e ? `<span class="caption tert">${Shelf.ddayText(e)}</span>` : ''}</span>${ic('chev', 'tert')}</button>
        ${e ? `<label class="row inline-date"><span>시험일 (D-day)</span><input type="date" value="${esc(e.examDate || '')}" data-act-change="card-date"></label>` : ''}`)}
      ${step('교재', `<button class="pick-row ${chosen.length ? 'on' : ''}" data-act="sheet-open" data-v="cardBooks" ${e ? '' : 'disabled'}><span class="grow"><b>${chosen.length ? chosen.map(b => esc(b.title)).join(', ') : e ? '교재 고르기' : '시험을 먼저 골라 주세요'}</b>
        <span class="caption tert">${chosen.length ? `${chosen.length}권` : e ? `고르지 않으면 이 시험 교재 전체 (${bs.length}권)` : ''}</span></span>${ic('chev', 'tert')}</button>
        ${e && bs.length ? this.rangeBox(d, subs) : ''}`)}
      ${step('학습 방식', `<div class="seg">${Object.entries(STUDY).map(([k, l]) => `<button data-act="cf-study" data-v="${k}" class="${d.study === k ? 'on' : ''}">${l}</button>`).join('')}</div><p class="note">회독은 정답·해설을 보며 읽고, 문제풀이는 직접 풀어 채점해요.</p>`)}
      ${step('학습 목표', `<div class="seg">${Object.entries(MODES).map(([k, l]) => `<button data-act="cf-mode" data-v="${k}" class="${(d.mode || 'free') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <p class="field-label">출제 순서</p><div class="chips">${Object.entries(ORDERS).map(([k, l]) => `<button class="chip ${d.order === k ? 'on' : ''}" data-act="cf-order" data-v="${k}">${l}</button>`).join('')}</div>
        ${d.order === 'weak' ? '<p class="note">최근 3번 오답률이 높은 유형부터, 아직 안 푼 유형, 다 맞힌 유형 순서예요.</p>' : ''}
        ${d.mode === 'goal' ? this.goalBox(d) : ''}
        <label class="row toggle" style="margin-top:10px"><span><b>오답 복습</b><span class="caption tert">고른 교재에서 틀린 문제만${e ? ` · ${wrongN}문제` : ''}</span></span><input type="checkbox" data-act-change="cf-wrong" ${d.wrongOnly ? 'checked' : ''}></label>`)}
      ${step('카드 이름', `<input class="input" id="cf-title" value="${esc(d.title)}" placeholder="${esc(e ? Cards.autoTitle(pv) : '비우면 자동으로 지어요')}" autocomplete="off">`, true)}`;
  },
  save() {
    const d = this.draft(); d.title = ($('cf-title')?.value || d.title || '').trim();
    if (!this.ready(d)) { UI.toast(this.missing(d).join('·') + '을(를) 골라 주세요'); return null; }
    for (const id of d.books) Shelf.linkBook(id, d.exam, true);  // 다른 시험의 책장 교재를 골랐으면 이 시험에도 연결
    Shelf.data.current = d.exam; Shelf.save();
    const c = Cards.save({ ...(d.id ? { id: d.id } : {}), exam: d.exam, books: [...d.books], subjects: [...d.subjects], range: clone(d.range || {}), order: d.order, study: d.study, wrongOnly: d.wrongOnly, title: d.title, mode: d.mode || 'free', goal: d.goal || 3, goalDate: d.mode === 'goal' ? d.goalDate || '' : '', perType: d.mode === 'goal' && d.order === 'type' ? d.perType || 'all' : 'all' });
    UI.card = null; return c;
  }
};
V.cardEdit = function () {
  const d = CardForm.draft(), ok = CardForm.ready(d);
  return { html: `${this.top(d.id ? '학습카드 설정' : '학습카드 추가', { back: 'card-back', sync: false })}${CardForm.html(d)}${ok ? '' : `<p class="note">${CardForm.missing(d).join(' · ')}을(를) 고르면 저장할 수 있어요.</p>`}`,
    cta: `<button class="btn secondary l" data-act="card-save" ${ok ? '' : 'disabled'}>저장</button><button class="btn primary l" data-act="card-save-start" style="flex:2" ${ok ? '' : 'disabled'}>저장하고 시작</button>` };
};

/* 고르기 창들 */
Object.assign(SHEETS, {
  // 교재를 눌렀을 때: 학습카드를 만들까요? (이미 이 교재 카드가 있으면 이어서 학습도)
  bookStart() {
    const b = Shelf.book(UI.sheet.v), have = b && Cards.ofBook(b.id); if (!b) return '';
    const exam = Shelf.exam(b.examIds.find(id => Shelf.exam(id)))?.name || '내 교재';
    return `<div class="sheet-head"><h2 class="title-m">학습카드를 만드시겠어요?</h2><p class="caption tert">모든 학습은 학습카드에서 시작해요</p></div>
      <div class="sheet-body"><div class="card bs-sum"><b>${esc(b.title)}</b>
        <div class="kv"><span>시험</span><b>${esc(exam)}</b></div><div class="kv"><span>학습 방식</span><b>문제풀이 · 순서대로</b></div><div class="kv"><span>범위</span><b>전체 과목 · 문제 ${b.count.toLocaleString()}</b></div><div class="kv"><span>목표</span><b>3회독</b></div></div>
        <p class="note">설정은 학습카드 탭에서 언제든 바꿀 수 있어요.</p>
        ${have ? `<button class="pick-row on" data-act="card-open" data-v="${have.id}">${ic('play')} 이미 만든 '${esc(Cards.title(have))}' 카드로 이어서 학습</button>` : ''}</div>
      <div class="sheet-foot"><button class="btn secondary l" data-act="sheet-close">취소</button><button class="btn primary l" style="flex:2" data-act="book-start-go" data-v="${esc(b.id)}">${have ? '새 카드로 학습하기' : '학습하기'}</button></div>`;
  },
  cardExam() {
    const d = CardForm.draft(), o = UI.examQ || (UI.examQ = { q: '', cat: '전체' });
    return `<div class="sheet-head"><h2>시험 고르기</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div>
      <div class="sheet-body">${Shelf.data.exams.length ? `<p class="field-label">내 시험</p>${Shelf.data.exams.map(e => `<button class="pick-row ${d.exam === e.id ? 'on' : ''}" data-act="cf-exam" data-v="${e.id}"><span class="radio"></span><span class="grow"><b>${esc(e.name)}</b><span class="caption tert">교재 ${Shelf.booksOf(e.id).length}권 · ${Shelf.ddayText(e)}</span></span></button>`).join('')}` : ''}
      <p class="field-label">다른 시험 찾기</p><input class="input" id="cf-exam-q" type="search" placeholder="시험 이름으로 찾기 · 없으면 그대로 추가" value="${esc(o.q)}" autocomplete="off">
      <div class="chips scroll" style="margin-top:8px">${['전체', ...Object.keys(ObExam.CATS)].map(c => `<button class="chip ${o.cat === c ? 'on dark' : ''}" data-act="cf-exam-cat" data-v="${c}">${c}</button>`).join('')}</div>
      <div id="cf-exam-list" style="margin-top:8px">${ObExam.rows({ ...o, name: Shelf.exam(d.exam)?.name }, 'cf-exam-name')}</div></div>`;
  },
  cardBooks() {
    const d = CardForm.draft(), e = Shelf.exam(d.exam); if (!e) return '';
    if (!Catalog.error) Catalog.ensure();
    const mine = Shelf.booksOf(e.id), others = Shelf.data.books.filter(b => !b.examIds.includes(e.id)), rec = ObExam.books(e.name).filter(b => !Shelf.book(b.builtin ? BUILTIN_BOOK : b.id));
    const row = b => `<button class="pick-row ${d.books.includes(b.id) ? 'on' : ''}" data-act="cf-book" data-v="${b.id}"><span class="check">${ic('check')}</span><span class="grow"><b>${esc(b.title)}</b><span class="caption tert">문제 ${b.count.toLocaleString()} · ${b.subjects.map(esc).join(', ')}</span></span>${srcBadge(b)}</button>`;
    return `<div class="sheet-head"><h2>교재 고르기</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div>
      <div class="sheet-body"><p class="body-s muted" style="margin-bottom:8px">여러 권을 골라 한 카드로 묶을 수 있어요.</p>
      ${mine.length ? `<p class="field-label">${esc(e.name)} 교재</p>${mine.map(row).join('')}` : ''}
      ${rec.length ? `<p class="field-label">열공노트 추천 교재</p>${rec.map(b => `<div class="pick-row rec"><span class="grow"><b>${esc(b.title)}</b><span class="caption tert">문제 ${Number(b.count || 0).toLocaleString()}${b.desc ? ' · ' + esc(String(b.desc).slice(0, 40)) : ''}</span></span><button class="btn primary sm" data-act="cf-book-get" data-v="${esc(b.id)}" ${UI.storeBusy ? 'disabled' : ''}>${UI.storeBusy === b.id ? '받는 중…' : '받고 고르기'}</button></div>`).join('')}` : Catalog.loading ? '<p class="note">열공노트 교재 목록을 불러오는 중…</p>' : ''}
      ${others.length ? `<p class="field-label">책장의 다른 교재</p>${others.map(row).join('')}` : ''}
      ${!mine.length && !rec.length && !others.length ? '<p class="state">책장이 비어 있어요. 교재를 추가해 주세요.</p>' : ''}
      <button class="pick-row add" data-act="sheet-open" data-v="addbook">${ic('plus')} 교재 추가 (열공노트 · 구글 시트 · 휴대폰 파일)</button></div>
      <div class="sheet-foot"><button class="btn primary l" data-act="sheet-close">${d.books.length ? d.books.length + '권 고르기 완료' : '완료'}</button></div>`;
  },
  cardMenu() {
    const c = Cards.get(UI.sheet.v); if (!c) return '';
    if (UI.sheet.rename) return `<div class="sheet-head"><h2>카드 이름</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div>
      <div class="sheet-body"><input class="input" id="card-name" value="${esc(c.title || '')}" placeholder="${esc(Cards.autoTitle(c))}"><p class="note">비우면 자동 이름 (${esc(Cards.autoTitle(c))})</p></div>
      <div class="sheet-foot"><button class="btn primary l" data-act="card-rename-save" data-v="${c.id}">저장</button></div>`;
    return `<div class="sheet-head"><h2>${esc(Cards.title(c))}</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div>
      <div class="sheet-body"><button class="pick-row" data-act="card-rename" data-v="${c.id}">✎ 이름 바꾸기</button><button class="pick-row" data-act="card-edit" data-v="${c.id}">${ic('grid')} 학습 설정 바꾸기</button>
      <button class="pick-row" data-act="card-restart" data-v="${c.id}">↺ 이번 회독 처음부터</button><button class="pick-row danger-t" data-act="card-del" data-v="${c.id}">${ic('close')} 카드 삭제 (푼 기록은 남아요)</button></div>`;
  },
  // 벼락치기 시작: 카드와 방식 고르기
  cram() {
    const id = UI.sheet.v, c = Cards.get(id); if (!c) return '';
    const s = Cram.sess(id), going = s && s.pos < s.ids.length, i = Cram.info(id);
    return `<div class="sheet-head"><h2>벼락치기 10문제</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div>
      <div class="sheet-body">${Cards.list.length > 1 ? `<div class="chips scroll" style="margin-bottom:10px">${Cards.sorted().map(x => `<button class="chip ${x.id === id ? 'on dark' : ''}" data-act="cram-card" data-v="${x.id}">${esc(Cards.title(x))}</button>`).join('')}</div>` : `<p class="body-s"><b>${esc(Cards.title(c))}</b></p>`}
      <p class="body-s muted">유형마다 1문제씩 10문제. 최근에 틀린 유형부터 나오고, 틀린 유형은 맞힐 때까지 다음 판에 다른 문제로 다시 나와요. 지금 ${i.lap}바퀴째 · 맞힌 유형 ${i.passed} / ${i.types}</p>
      ${going ? `<button class="pick-row on" data-act="cram-resume" data-v="${id}">${ic('play')} 풀던 판 이어서 (${s.pos} / ${s.ids.length})</button>` : ''}</div>
      <div class="sheet-foot"><button class="btn secondary l" data-act="cram-go" data-v="reading">회독 모드로 보기</button><button class="btn primary l" data-act="cram-go" data-v="quiz">풀이 모드로 풀기</button></div>`;
  }
});

/* 카드 한 회독을 다 풀었을 때 */
V.cardDone = function () {
  const s = Side.s, st = Side.stats(), reading = s.study === 'reading', c = Cards.get(s.cardId);
  return { focus: true, html: `${this.top(esc(c ? Cards.title(c) : s.label) + ' · ' + (c?.round || 1) + '회독 완료', { back: 'side-close', sync: false })}
    <div class="card score">${reading ? `<p class="display">${st.reads}<small> / ${st.n}</small></p><p class="muted">회독 완료</p>` : `<p class="display">${st.rate}<small>%</small></p><span class="badge ${st.rate >= CFG.target ? 'ok' : ''}">${st.rate >= CFG.target ? `목표 ${CFG.target}% 달성` : `목표 ${CFG.target}%까지 ${CFG.target - st.rate}%p`}</span>
    <div class="tiles" style="margin-top:16px"><div class="tile correct"><b>${st.correct}</b><span>정답</span></div><div class="tile wrong"><b>${st.wrong}</b><span>오답</span></div><div class="tile"><b>${st.unanswered}</b><span>미응답</span></div></div>`}</div>
    ${c && Cards.goalOn(c) && (c.round || 1) >= (c.goal || 3) ? `<p class="banner ok-banner">목표 ${c.goal || 3}회독을 달성했어요! 계속 회독해도 돼요.</p>` : c && Cards.goalOn(c) ? `<p class="note" style="text-align:center">목표 ${c.goal || 3}회독까지 ${(c.goal || 3) - (c.round || 1)}회독 남았어요</p>` : ''}
    ${!reading && st.wrongQs.length ? `<section class="section">${this.retryCards()}</section>` : ''}`,
    cta: `${!reading && st.wrongQs.length ? `<button class="btn secondary l prev" data-act="side-retry">틀린 ${st.wrongQs.length}문제 다시</button>` : `<button class="btn secondary l prev" data-act="side-close">닫기</button>`}<button class="btn primary l" data-act="card-next-round" data-v="${s.cardId}">다음 회독 시작</button>` };
};

/* 벼락치기 한 판(10문제)이 끝났을 때 */
V.cramDone = function () {
  const s = Side.s, reading = s.study === 'reading'; Cram.settle(s);
  const i = Cram.info(s.cardId), st = Side.stats();
  const rows = s.ids.map(id => { const q = Store.byId.get(id); if (!q) return ''; const a = s.answers[id], ok = a !== undefined && isCorrect(q, a);
    return `<div class="cram-row ${reading ? '' : ok ? 'ok' : 'bad'}"><span class="mk">${reading ? '·' : ok ? '✓' : '✗'}</span><span class="grow"><b>${esc(leaf(s.groupOf[id] || ''))}</b><span class="caption tert">${esc(q.subject)} · ${q.year} ${q.number}번</span></span></div>`; }).join('');
  return { focus: true, html: `${this.top('벼락치기 ' + (reading ? '회독 끝' : '결과'), { back: 'side-close', sync: false })}
    <div class="card score">${reading ? `<p class="display">${st.reads}<small> / ${st.n}</small></p><p class="muted">회독으로 훑어봤어요. 같은 10문제를 풀어 보거나, 다음 10문제를 이어서 회독해요.</p>`
      : `<p class="display">${st.correct}<small> / ${st.n}</small></p><p class="muted">틀린 ${st.n - st.correct}유형은 다음 판에 다른 문제로 다시 나와요</p>`}
      <p class="caption tert" style="margin-top:8px">${i.lap}바퀴째 · 이번 바퀴 맞힌 유형 ${i.passed} / ${i.types}</p></div>
    <section class="section"><h3>유형별 결과</h3><div class="card list-card">${rows}</div></section>`,
    cta: reading ? `<button class="btn secondary l prev" data-act="cram-next-read" data-v="${s.cardId}">다음 회독하기</button><button class="btn primary l" data-act="cram-solve-same" data-v="${s.cardId}">풀어보기</button>`
      : `<button class="btn secondary l prev" data-act="cram-restart" data-v="${s.cardId}">취약유형 처음부터 학습</button><button class="btn primary l" data-act="cram-next" data-v="${s.cardId}">다음 문제 풀기</button>` };
};
