/* ── 8-B. 시험 · 교재 화면 (시험 선택 · 시험 관리 · 책장 · 교재 추가) ── */
// 교재 배지 = 만든 사람 (12/19 사용자: 열공노트·학원·공유를 따로 나누지 말고 저자를 보여 주기). 내가 넣은 교재는 '내 교재'
const bookAuthor = b => b.source === 'ygn' || b.builtin ? (b.author || '열공노트') : '내 교재';
const srcBadge = b => `<span class="src src-${b.source === 'ygn' || b.builtin ? 'ygn' : 'phone'}">${esc(bookAuthor(b))}</span>`;
const COVER = ['#2F5BEA', '#1E9E62', '#B7791F', '#7C5CD6', '#5B6270', '#D0533F'];
const coverOf = b => COVER[[...b.id].reduce((a, c) => a + c.charCodeAt(0), 0) % COVER.length];
// 표지 한 장: src(이미지)가 있으면 이미지, 없으면 제목으로 그린 기본 표지
const coverHtml = (b, cls = '', src = Covers.get(b.id)) => src
  ? `<span class="cover img ${cls}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></span>`
  : `<span class="cover ${cls}" style="--c:${coverOf(b)}"><i>${esc(b.title)}</i><small>열공노트</small></span>`;
const SV = {
  examManage() {
    const cur = Shelf.data.current;
    return { html: `${this.top('시험 관리', { back: 'go-desk', sync: false })}
      <div class="crumbs"><span>시험</span>›<span>교재</span>›<span>과목(자동)</span></div>
      ${Shelf.data.exams.length ? '' : '<p class="state">아직 시험이 없어요. 아래에서 추가하거나 학습카드를 만들 때 골라요.</p>'}
      ${Shelf.data.exams.map(e => { const bs = Shelf.booksOf(e.id), open = UI.openExam === e.id || (!UI.openExam && e.id === cur);
        return `<div class="card tree"><div class="tree-head"><button class="grow" data-act="exam-open" data-v="${e.id}"><b>${esc(e.name)} <span class="dday sm">${Shelf.ddayText(e)}</span></b><span class="caption tert">${e.subjects.length}과목 · 교재 ${bs.length}권 · 학습카드 ${Cards.list.filter(c => c.exam === e.id).length}장</span></button><button class="icon-btn" data-act="exam-edit" data-v="${e.id}" aria-label="시험 정보 수정">${ic('grid')}</button></div>
        ${open ? `<label class="row exam-date"><span>시험일 (D-day)</span><input type="date" value="${esc(e.examDate || '')}" data-act-change="exam-date" data-v="${e.id}"></label><div class="tree-sub"><span class="grow">교재 ${bs.length}권</span><span class="caption tert">한 권에 여러 과목이 들어 있어도 한 번만 저장돼요</span></div>
          ${bs.map(b => `<div class="tree-book2"><div class="tb-top"><span class="grow"><b>${esc(b.title)}</b><span class="caption tert"> · 문제 ${b.count.toLocaleString()}</span></span>${srcBadge(b)}<button class="tree-x" data-act="book-unlink" data-v="${e.id}|${b.id}" aria-label="${esc(b.title)} 이 시험에서 빼기">빼기</button></div><div class="tb-subs">${b.subjects.map(s => `<span class="chip info ${e.subjects.includes(s) ? 'on' : ''}">${esc(s)}</span>`).join('')}</div></div>`).join('') || '<p class="note" style="padding:8px 16px 12px">연결된 교재가 없어요. 교재를 연결하면 교재 속 과목이 자동으로 들어와요.</p>'}
          <div class="tree-sub"><span class="grow">과목 ${e.subjects.length}개</span><span class="caption tert">교재에서 자동으로 채워져요</span></div>
          <div class="tb-subs pad">${e.subjects.map(s => { const n = bs.filter(b => b.subjects.includes(s)).length; return `<span class="chip info sub-chip">${esc(s)}<span class="caption tert">${n ? '교재 ' + n : '교재 없음'}</span><button class="sub-x" data-act="sub-del" data-v="${e.id}|${esc(s)}" aria-label="${esc(s)} 과목 삭제">✕</button></span>`; }).join('')}<button class="chip info add-chip" data-act="exam-edit" data-v="${e.id}">+ 과목</button></div>
          <div class="tree-foot"><button class="link" data-act="link-open" data-v="${e.id}">${ic('plus', 'sm')} 책장에서 교재 연결</button></div>` : ''}</div>`; }).join('')}
      <p class="note">과목은 교재 파일의 "과목" 칸에서 자동으로 나뉘어요. 시험에서 교재를 빼도 책장에서는 지워지지 않아요.</p>`,
      cta: `<button class="btn primary l" data-act="exam-edit" data-v="">+ 새 시험 추가</button>` };
  },
  /* 교재 탭 (V4.14.6): [내 책장 | 교재 찾기]. 내 책장 = 받은 교재, 교재 찾기 = 열공노트 교재 + 공개 교재(준비 중) */
  shelf() {
    const t = UI.booksTab || 'mine', mine = t === 'mine';
    const seg = `<div class="seg" style="margin-bottom:14px">${[['mine', `내 책장 ${Shelf.data.books.length}`], ['find', '교재 찾기']].map(([k, l]) => `<button data-act="books-tab" data-v="${k}" class="${t === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const top = this.top('교재', { sync: false, right: mine ? `<button class="link" data-act="shelf-edit" style="padding:0 8px">${UI.shelfEdit ? '완료' : '편집'}</button>` : '' });
    if (!mine) return { html: `${top}${seg}${this.findBody()}` };
    const f = UI.shelfFilter || 'all', bs = Shelf.data.books.filter(b => f === 'all' || b.source === f);
    return { html: `${top}${seg}
      <div class="chips scroll">${[['all', '전체'], ['ygn', '열공노트'], ['drive', '구글 시트'], ['phone', '휴대폰']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="shelf-filter" data-v="${k}">${l}</button>`).join('')}</div>
      ${bs.length ? `<div class="book-grid">${bs.map(b => this.bookCard(b)).join('')}</div>` : Shelf.data.books.length ? '<p class="state">이 방식으로 추가한 교재가 없어요.</p>' : '<div class="card state"><b>책장이 비어 있어요</b><p class="body-s" style="margin-top:6px">교재 찾기에서 열공노트 교재를 받거나, 내 파일로 교재를 추가해 보세요.</p><button class="btn secondary" data-act="books-tab" data-v="find" style="margin-top:10px">교재 찾기</button></div>'}
      <p class="note">${UI.shelfEdit ? '표지를 눌러 휴대폰 사진으로 바꿀 수 있어요. ' : ''}교재를 지우면 이 기기의 교재 사본이 지워져요. 푼 기록은 남아서 다시 추가하면 이어져요.</p>`,
      cta: `<button class="btn primary l" data-act="sheet-open" data-v="addbook">+ 교재 추가</button>` };
  },
  // 교재 찾기: 검색 + 분류 칩 + 열공노트 교재 목록 + 공개 교재·학원 제휴 자리 (교재 탭과 '열공노트 교재 받기' 화면이 같이 써요)
  findBody() {
    const C = Catalog;
    if (!C.error) C.ensure();   // 지난 목록을 먼저 보여 주고 뒤에서 새로 받기
    return `<div class="find-search">${ic('search', 'tert')}<input class="input" id="find-q" type="search" placeholder="교재 · 시험 이름으로 찾기" value="${esc(UI.findQ || '')}" autocomplete="off"></div>
      <div id="find-list">${this.findList()}</div>
      <p class="note">교재나 표지가 바뀌면 '업데이트'가 떠요. 받은 교재는 내 책장에 들어가요.</p>`;
  },
  // 검색 결과 부분만 (검색창은 그대로 두고 이 부분만 바꿔야 한글 입력이 안 끊겨요)
  // V4.14.17: 분류(카테고리 › 시험) 칩 · 정렬 · 보기 크기(자세히/간단히) · 15권씩 나눠 보여 주기(스크롤하면 다음 15권)
  findList() {
    const C = Catalog, F = Find, all = C.list || [], q = (UI.findQ || '').trim().toLowerCase(), cat = UI.findCat || '', ex = UI.findExam || '';
    const cats = Object.keys(ObExam.CATS).filter(k => all.some(c => F.cat(c) === k));
    const inCat = all.filter(c => !cat || F.cat(c) === cat), exams = [...new Set(inCat.map(F.exam).filter(Boolean))];
    const hit = F.sort(inCat.filter(c => (!ex || F.exam(c) === ex) && (!q || [c.title, c.exam, c.desc].join(' ').toLowerCase().includes(q))));
    const shown = hit.slice(0, UI.findN || F.PAGE), small = Store.prefs.findView === 'small';
    CatCovers.load(shown);   // 보이는 교재의 표지만 받아요
    const chip = (act, k, l, on) => `<button class="chip ${on ? 'on' : ''}" data-act="${act}" data-v="${esc(k)}">${esc(l)}</button>`;
    return `${cats.length ? `<div class="chips scroll">${chip('find-cat', '', '전체', !cat)}${cats.map(k => chip('find-cat', k, k, cat === k)).join('')}</div>` : ''}
      ${cat && exams.length > 1 ? `<div class="chips scroll" style="margin-top:6px">${chip('find-exam', '', '전체 시험', !ex)}${exams.map(k => chip('find-exam', k, k, ex === k)).join('')}</div>` : ''}
      <div class="sec-head"><h3>열공노트 교재 <em>${hit.length}</em></h3><button class="btn ghost sm reload-btn" data-act="store-reload" ${C.loading ? 'disabled' : ''}>${ic('refresh')}${C.loading ? '불러오는 중' : '새로고침'}</button></div>
      ${all.length ? `<div class="row-b find-tools"><select class="input sm" data-act-change="find-sort" aria-label="정렬">${Object.entries(F.SORTS).map(([k, l]) => `<option value="${k}" ${F.sortKey() === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <div class="seg mini">${[['big', '자세히'], ['small', '간단히']].map(([k, l]) => `<button data-act="find-view" data-v="${k}" class="${(small ? 'small' : 'big') === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>` : ''}
      ${C.loading && !C.list ? '<p class="state">교재 목록을 불러오는 중…</p>' : ''}
      ${C.error ? `<div class="banner bad">${esc(C.error)}</div><button class="btn secondary l" data-act="store-reload" style="margin-top:8px;width:100%">다시 시도</button>` : ''}
      <div class="${small ? 'store-small' : ''}">${shown.map(c => this.storeItem(c)).join('')}</div>
      ${shown.length < hit.length ? `<button class="btn ghost l find-more" id="find-more" data-act="find-more" style="width:100%">더 보기 (${shown.length} / ${hit.length})</button>` : ''}
      ${C.list && !hit.length ? `<p class="state">${all.length ? '찾는 교재가 없어요.' : '아직 제공하는 교재가 없어요.'}</p>` : ''}`;
  },
  storeItem(c) {
    const id = c.builtin ? BUILTIN_BOOK : c.id, have = Shelf.book(id), busy = UI.storeBusy === c.id;
    const upd = have && !c.builtin && c.ver && have.ver !== c.ver;
    const label = busy ? '받는 중…' : upd ? '업데이트' : have ? '받음' : '받기';
    const count = c.builtin ? (Shelf.bankServer || []).length : c.count;
    return `<div class="card store-item" data-id="${esc(c.id)}"><button class="si-open" data-act="book-info" data-v="${esc(c.id)}" aria-label="${esc(c.title)} 자세히 보기">${coverHtml({ id, title: c.title }, 'sm', CatCovers.get(c) || Covers.get(id))}<span class="grow"><b>${esc(c.title)}</b><span class="caption tert">${esc(c.author || '열공노트')} · ${c.pending ? '교재 정리 중…' : '문제 ' + Number(count || 0).toLocaleString()}${c.exam ? ' · ' + esc(String(c.exam).split(',')[0]) : ''}</span>${c.desc ? `<span class="caption tert clamp2">${esc(c.desc)}</span>` : ''}<span class="caption ${upd ? 'brand-t' : have ? 'ok-t' : 'tert'}">${upd ? '새 버전이 있어요' : have ? '받음 · 최신 버전' : '무료'}</span></span></button><button class="btn ${have && !upd ? 'secondary' : 'primary'} sm" data-act="store-get" data-v="${esc(c.id)}" ${(have && !upd) || UI.storeBusy ? 'disabled' : ''}>${label}</button></div>`;
  },
  // 교재 상세 (V4.14.17): 교재정보 탭 전체 + 목차(대분류 › 중분류, 문제 수·유형 수). 유료 교재가 생기면 미리보기 자리로 써요.
  bookInfo() {
    const c = (Catalog.list || []).find(x => x.id === UI.infoId);
    if (!c) return { html: `${this.top('교재 정보', { back: 'info-back', sync: false })}<p class="state">교재를 찾을 수 없어요.</p>` };
    const id = c.builtin ? BUILTIN_BOOK : c.id, have = Shelf.book(id), upd = have && !c.builtin && c.ver && have.ver !== c.ver, busy = UI.storeBusy === c.id;
    const info = BookInfo.get(c), count = c.builtin ? (Shelf.bankServer || []).length : c.count;
    const toc = info && info.toc || [];
    const meta = n => `<span class="caption tert">${n.n.toLocaleString()}문제${n.types ? ' · ' + n.types + '유형' : ''}</span>`;
    const tree = (list, d) => list.map(n => n.kids && n.kids.length ? `<details class="toc-g d${d}" ${d === 0 && toc.length <= 3 ? 'open' : ''}><summary><span>${d ? esc(n.name) : `<b>${esc(n.name)}</b>`}</span>${meta(n)}</summary><div class="toc-m">${tree(n.kids, d + 1)}</div></details>`
      : `<div class="toc-leaf d${d}"><span>${d ? esc(n.name) : `<b>${esc(n.name)}</b>`}</span>${meta(n)}</div>`).join('');
    const tocHtml = toc.length ? tree(toc, 0) : info && !info.loading ? '<p class="note">목차 정보가 없어요.</p>' : '<p class="note">목차를 불러오는 중…</p>';
    const full = info && info.full || c.desc || '';
    return { html: `${this.top('교재 정보', { back: 'info-back', sync: false })}
      <section class="bi-head">${coverHtml({ id, title: c.title }, '', CatCovers.get(c) || Covers.get(id))}<div class="grow"><h2 class="title-m">${esc(c.title)}</h2>
        <p class="caption tert">${esc(c.author || '열공노트')}</p><p class="body-s">문제 ${Number(count || 0).toLocaleString()}${c.exam ? ' · ' + esc(String(c.exam).split(',')[0]) : ''}</p>
        <p class="caption ${upd ? 'brand-t' : have ? 'ok-t' : 'tert'}">${upd ? '새 버전이 있어요' : have ? '받음 · 최신 버전' : '무료'}</p></div></section>
      ${full ? `<div class="sec-head"><h3>교재 소개</h3></div><div class="card bi-desc">${esc(full)}</div>` : ''}
      <div class="sec-head"><h3>목차</h3></div><div class="card bi-toc">${tocHtml}</div>`,
      cta: `<button class="btn ${have && !upd ? 'secondary' : 'primary'} l" data-act="store-get" data-v="${esc(c.id)}" ${(have && !upd) || UI.storeBusy ? 'disabled' : ''}>${busy ? '받는 중…' : upd ? '업데이트' : have ? '받은 교재예요' : '받기'}</button>` };
  },
  bookCard(b) {
    const ed = UI.shelfEdit, exams = b.examIds.map(id => Shelf.exam(id)?.name).filter(Boolean);
    return `<div class="book-card" title="${esc(exams.join(', '))}">
      ${ed ? `<label class="cv-wrap">${coverHtml(b)}<span class="cv-btn">표지 바꾸기</span><input type="file" accept="image/*" data-act-change="cover-file" data-v="${esc(b.id)}" hidden></label>` : `<button class="cv-tap" data-act="book-start" data-v="${esc(b.id)}" aria-label="${esc(b.title)} 학습하기">${coverHtml(b)}</button>`}
      <b>${esc(b.title)}</b><span class="caption tert">문제 ${b.count.toLocaleString()} · ${b.subjects.length}과목</span>
      ${exams.length ? '' : '<span class="caption warn-t">시험에 연결 안 됨</span>'}<span>${srcBadge(b)}</span>
      ${ed && Covers.mine(b.id) ? `<button class="cv-reset" data-act="cover-reset" data-v="${esc(b.id)}">${b.source === 'ygn' && !b.builtin ? '열공노트 표지로' : '기본 표지로'}</button>` : ''}
      ${ed ? `<button class="del" data-act="book-del" data-v="${b.id}" aria-label="${esc(b.title)} 삭제">−</button>` : ''}</div>`;
  },
  // 학습카드·첫 실행에서 연 '열공노트 교재 받기' 화면 (교재 탭의 교재 찾기와 같은 내용, 뒤로 가면 연 곳으로)
  storeView() {
    return { html: `${this.top('교재 찾기', { back: 'go-shelf', sync: false })}${this.findBody()}` };
  },
  driveView() {
    const m = UI.imp && UI.imp.from === 'drive' ? UI.imp : null;
    if (m && (m.ok || m.busy)) return this.importResult('구글 시트에서 가져오기', m, 'go-drive-list');
    return { html: `${this.top('구글 시트에서 가져오기', { back: 'go-shelf', sync: false })}
      <p class="field-label">구글 시트 주소</p>
      <input class="input" id="sheet-url" type="url" inputmode="url" autocomplete="off" placeholder="https://docs.google.com/spreadsheets/d/…" value="${esc(m && m.url || '')}">
      ${m && m.error ? `<div class="banner bad" style="margin-top:8px">${esc(m.error)}</div>` : ''}
      <button class="btn primary l" data-act="sheet-read" style="width:100%;margin-top:12px">시트 읽기</button>
      <div class="card" style="margin-top:16px;padding:14px 16px"><b>이렇게 하면 돼요</b>
        <p class="body-s muted" style="margin-top:6px">1. 구글 시트를 열공노트 양식(과목·문제·보기1~5·정답·해설·선지별 해설1~5 열)으로 만들어요.<br>2. 브라우저 주소창의 시트 주소를 복사해 위에 붙여 넣어요.<br>3. 특정 탭을 가져오려면 그 탭을 연 상태의 주소를 복사하세요. 아니면 첫 번째 탭을 읽어요.</p></div>
      <p class="note">지금은 열공노트 서버(내 Apps Script) 계정이 열 수 있는 시트만 가져와요: 내 드라이브의 시트, 또는 '링크가 있는 모든 사용자'로 공유한 시트. 구글 로그인이 들어가면 각자 드라이브에서 바로 고를 수 있게 바뀌어요.</p>
      <button class="link" data-act="imp-template" style="display:block;margin:12px auto 0">교재 양식 보기 · 받기</button>`,
      cta: '' };
  },
  // 파일을 읽은 뒤 결과 확인 화면 (휴대폰 파일·드라이브·붙여넣기 공통)
  importResult(title, m, back) {
    return { html: `${this.top(title, { back, sync: false })}
      <div class="card" style="padding:14px 16px"><b>${esc(m.name || '')}</b><span class="caption tert" style="display:block">${m.busy ? '읽는 중…' : m.from === 'drive' ? '구글 시트' : m.from === 'paste' ? '붙여넣기' : '휴대폰 파일'}</span></div>
      ${this.impBody(m)}`,
      cta: `<button class="btn primary l" data-act="imp-save" ${m.ok && m.ok.length && !m.saving ? '' : 'disabled'}>${m.saving ? '저장 중…' : '책장에 추가'}</button>` };
  },
  impBody(m) {
    return `${m.error ? `<div class="banner bad">${esc(m.error)}</div>` : ''}
      ${m.ok ? `<div class="card" style="margin-top:12px"><b class="${m.ok.length ? 'ok-t' : 'bad-t'}">문제 ${m.ok.length}개 인식 · 오류 ${m.errors.length}개</b>${m.errors.length ? `<p class="note">${m.errors.slice(0, 3).map(esc).join('<br>')}${m.errors.length > 3 ? '<br>…' : ''}</p>` : ''}${m.ok[0] ? `<p class="caption tert" style="margin-top:8px">미리보기 · 1번</p><p class="body-s">${esc(m.ok[0].question)}</p><p class="caption tert">보기 4개 · 정답 ${m.ok[0].acceptedAnswers.map(n => MARKS[n - 1]).join(',')}</p>` : ''}</div>
        ${m.ok.length ? `<p class="field-label">교재 이름</p><input class="input" data-imp="title" value="${esc(m.title || '')}">
        <p class="field-label">시험</p>${(() => { if (m.examId === undefined) m.examId = AddFlow.card() ? AddFlow.examId() || '' : '';  // 기본 선택 없음 (학습카드 만들던 중이면 그 카드의 시험)
          const lb = m.examId === IMP_FREE ? '시험 없이 · 자유공부' : Shelf.exam(m.examId)?.name || '';
          return `<button class="input select-btn ${lb ? '' : 'ph'}" data-act="sheet-open" data-v="impExam"><span>${esc(lb || '시험을 선택하세요')}</span>${ic('down', 'tert')}</button>`; })()}
        <p class="field-label">과목 (파일에서 찾은 과목)</p><div class="chips">${[...new Set(m.ok.map(q => q.subject))].map(s => `<span class="chip on">${esc(s)} ${m.ok.filter(q => q.subject === s).length}</span>`).join('')}</div>` : ''}` : ''}`;
  },
  phoneImport() {
    const m = UI.imp && UI.imp.from !== 'drive' ? UI.imp : {};
    return { html: `${this.top('휴대폰 파일 올리기', { back: 'go-shelf', sync: false })}
      <label class="card drop"><input type="file" accept=".xlsx,.xls,.csv,.tsv,.txt,.json,text/csv,text/plain,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" data-act-change="imp-file" hidden>${ic('plus')}<b>${m.from === 'file' && m.name ? esc(m.name) : '파일 선택'}</b><span class="body-s muted">${m.busy ? '읽는 중…' : '엑셀(.xlsx) · CSV · JSON'}</span></label>
      <details class="paste" ${m.from === 'paste' ? 'open' : ''}><summary>파일 대신 붙여넣기</summary>
        <p class="body-s muted">엑셀이나 구글 시트에서 제목 줄까지 범위를 복사해 그대로 붙여 넣으세요.</p>
        <textarea class="input" id="imp-paste" rows="6" placeholder="과목	문제	보기1	보기2	보기3	보기4	정답">${m.from === 'paste' ? esc(m.raw || '') : ''}</textarea>
        <button class="btn secondary l" data-act="imp-paste" style="width:100%;margin-top:8px">붙여 넣은 내용 읽기</button></details>
      ${this.impBody(m)}
      <button class="link" data-act="imp-template" style="display:block;margin:20px auto 0">교재 양식 보기 · 복사</button>`,
      cta: `<button class="btn primary l" data-act="imp-save" ${m.ok && m.ok.length && !m.saving ? '' : 'disabled'}>${m.saving ? '저장 중…' : '책장에 추가'}</button>` };
  }
};
const IMP_FREE = 'free';   // 교재 추가 때 '시험 없이 · 자유공부' (어느 시험에도 연결 안 함)
const SHEETS = {
  // 교재 추가 화면의 시험 고르기 (아래에서 올라오는 시트: 자유공부 · 내 시험 · 시험 찾기)
  impExam() {
    const m = UI.imp || {}, o = UI.examQ || (UI.examQ = { q: '', cat: '전체' });
    return `<div class="sheet-head"><h2>시험 고르기</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div>
      <div class="sheet-body"><button class="pick-row ${m.examId === IMP_FREE ? 'on' : ''}" data-act="imp-exam" data-v="${IMP_FREE}"><span class="radio"></span><span class="grow"><b>시험 없이 · 자유공부</b><span class="caption tert">시험에 묶지 않고 교재만 책장에 넣어요</span></span></button>
      ${Shelf.data.exams.length ? `<p class="field-label">내 시험</p>${Shelf.data.exams.map(e => `<button class="pick-row ${m.examId === e.id ? 'on' : ''}" data-act="imp-exam" data-v="${e.id}"><span class="radio"></span><span class="grow"><b>${esc(e.name)}</b><span class="caption tert">교재 ${Shelf.booksOf(e.id).length}권 · ${Shelf.ddayText(e)}</span></span></button>`).join('')}` : ''}
      <p class="field-label">다른 시험 찾기</p><input class="input" id="imp-exam-q" type="search" placeholder="시험 이름으로 찾기 · 없으면 그대로 추가" value="${esc(o.q)}" autocomplete="off">
      <div class="chips scroll" style="margin-top:8px">${['전체', ...Object.keys(ObExam.CATS)].map(c => `<button class="chip ${o.cat === c ? 'on dark' : ''}" data-act="cf-exam-cat" data-v="${c}">${c}</button>`).join('')}</div>
      <div id="imp-exam-list" style="margin-top:8px">${ObExam.rows({ ...o, name: Shelf.exam(m.examId)?.name }, 'imp-exam-name')}</div></div>`;
  },
  addbook() {
    return `<div class="sheet-head"><h2>교재 추가</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div>
      <div class="sheet-body"><p class="body-s muted" style="margin-bottom:12px">어떤 방식으로 교재를 가져올까요?</p>
      <button class="opt-card" ${UI.view === 'shelf' ? 'data-act="books-tab" data-v="find"' : 'data-act="go" data-v="storeView"'}><span class="ico ygn">${ic('down')}</span><span class="grow"><b>열공노트 교재 받기</b><span class="body-s muted">열공노트가 만든 교재를 내려받아요. 학원 제휴 교재는 준비 중이에요.</span></span></button>
      <button class="opt-card" data-act="go" data-v="driveView"><span class="ico drive">${ic('layers')}</span><span class="grow"><b>구글 시트에서</b><span class="body-s muted">내 드라이브의 문제 시트를 주소로 가져와요.</span></span></button>
      <button class="opt-card" data-act="go" data-v="phoneImport"><span class="ico phone">${ic('up')}</span><span class="grow"><b>휴대폰 파일 올리기</b><span class="body-s muted">휴대폰에 저장된 엑셀·CSV·JSON 파일로 교재를 만들어요.</span></span></button>
      <button class="link" data-act="imp-template" style="display:block;margin:12px auto 4px">교재 양식 받기 (직접 만들 때)</button></div>`;
  },
  examEdit() {
    const id = UI.sheet.id, e = id ? Shelf.exam(id) : { name: '', examDate: '', subjects: [] };
    return `<div class="sheet-head"><h2>${id ? '시험 정보' : '새 시험 추가'}</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div>
      <div class="sheet-body"><p class="field-label">시험 이름</p><input class="input" id="ex-name" value="${esc(e.name)}" placeholder="예: 손해사정사 2차">
      <p class="field-label">시험일</p><input class="input" id="ex-date" type="date" value="${esc(e.examDate)}">
      <p class="field-label">과목 (쉼표로 구분)</p><input class="input" id="ex-subs" value="${esc(e.subjects.join(', '))}" placeholder="예: 보험업법, 보험계약법">
      ${id ? `<button class="link danger-t" data-act="exam-del" data-v="${id}" style="display:block;margin-top:16px">이 시험 삭제 (교재는 책장에 남아요)</button>` : ''}</div>
      <div class="sheet-foot"><button class="btn primary l" data-act="exam-save" data-v="${id || ''}">저장</button></div>`;
  },
  template() {
    return `<div class="sheet-head"><h2>교재 양식 (CSV)</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div>
      <div class="sheet-body"><p class="body-s muted" style="margin-bottom:8px">엑셀 양식에는 열 설명과 예시 문제가 들어 있어요. 첫 줄은 열 이름이에요. 둘째 줄부터 한 줄에 한 문제씩 적고 .csv로 저장해 올리면 돼요. 정답이 여러 개면 "3,4"처럼 적어요. 엑셀로 만들어도 같은 열 이름이면 돼요.<br><b>핵심이론</b>: 문제 줄의 '핵심이론' 칸은 그 문제에만, 엑셀 양식 '핵심이론' 탭(유형별)은 그 유형 문제 모두에 나와요. 이론학습에는 유형마다 하나씩 보여요. 탭은 .xlsx·구글 시트에서만 돼요.</p>
      <textarea class="input" readonly style="height:140px;padding:10px;font-size:12px;line-height:18px">${esc(UI.sheet.csv)}</textarea></div>
      <div class="sheet-foot"><button class="btn secondary l" data-act="tpl-copy">복사</button><button class="btn secondary l" data-act="tpl-file" data-v="csv">CSV 받기</button><button class="btn primary l" data-act="tpl-file" data-v="xlsx">엑셀 받기</button></div>`;
  },
  link() {
    const e = Shelf.exam(UI.sheet.id);
    return `<div class="sheet-head"><h2>교재 연결 · ${esc(e.name)}</h2><button class="icon-btn" data-act="sheet-close" aria-label="닫기">${ic('close')}</button></div>
      <div class="sheet-body">${Shelf.data.books.map(b => `<button class="pick-row ${b.examIds.includes(e.id) ? 'on' : ''}" data-act="link-toggle" data-v="${b.id}"><span class="check">${ic('check')}</span><span class="grow"><b>${esc(b.title)}</b><span class="caption tert">${b.subjects.map(esc).join(', ')}</span></span>${srcBadge(b)}</button>`).join('') || '<p class="state">책장에 교재가 없어요.</p>'}</div>
      <div class="sheet-foot"><button class="btn primary l" data-act="link-done">완료</button></div>`;
  }
};
Object.assign(V, SV);
const origSheet = V.sheet;
V.sheet = function () {
  const s = UI.sheet;
  if (SHEETS[s.type]) return `<div class="scrim" data-act="sheet-close"></div><div class="sheet" role="dialog" aria-modal="true">${SHEETS[s.type]()}</div>`;
  return origSheet.call(this);
};
// 파일 내려받기 (설치형 앱·브라우저). 막힌 곳에서는 false → 복사 안내
function saveFile(name, blobOrUrl) {
  try { const a = document.createElement('a'), url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); if (typeof blobOrUrl !== 'string') setTimeout(() => URL.revokeObjectURL(url), 5000); return true; } catch (e) { return false; }
}
// 교재 추가 화면들. 추가를 시작한 곳(UI.addFrom)을 기억해 두고, 학습카드를 만들던 중이었으면 끝난 뒤 그 카드로 돌아가요
const ADD_VIEWS = ['storeView', 'driveView', 'phoneImport'];
const AddFlow = {
  card() { const f = UI.addFrom; return UI.card && (f === 'cardEdit' || (f === 'home' && Onboard.step === 1)) ? f : null; },
  examId() { return this.card() ? UI.card.exam || Shelf.data.current : Shelf.data.current; },
  // 새 교재를 만들던 카드의 시험에 연결하고 체크한 채 카드 화면으로. 카드 중이 아니었으면 false
  done(id) {
    const f = this.card(); UI.addFrom = null; if (!f) return false;
    const d = UI.card; if (d.exam) Shelf.linkBook(id, d.exam, true); if (!d.books.includes(id)) d.books.push(id);
    ADD_VIEWS.forEach(v => UI.backOf && delete UI.backOf[v]); UI.imp = null; UI.go(f); return true;
  }
};
const examFields = () => ({ name: $('ex-name').value.trim(), examDate: $('ex-date').value, subjects: [...new Set($('ex-subs').value.split(/[,，、]/).map(s => s.trim()).filter(Boolean))] });
Object.assign(ACT, {
  go: v => { if (UI.view !== v) (UI.backOf || (UI.backOf = {}))[v] = UI.view; if (ADD_VIEWS.includes(v) && !ADD_VIEWS.includes(UI.view)) UI.addFrom = UI.view; UI.sheet = null; if ((v === 'phoneImport' || v === 'driveView') && UI.view !== v) UI.imp = null; if (v === 'storeView' && Catalog.error) Catalog.error = ''; UI.go(v); },
  'go-drive-list': () => { UI.imp = UI.imp ? { from: 'drive', url: UI.imp.url } : null; UI.render(); },
  'sheet-read': async () => {
    const url = $('sheet-url')?.value.trim() || '';
    UI.imp = { from: 'drive', url, name: '구글 시트', busy: true }; UI.render();
    try { const r = await SheetLink.read(url); Object.assign(UI.imp, r, { name: r.title, title: r.title, busy: false, error: r.ok.length ? '' : '인식된 문제가 없어요. 열 이름(과목·문제·보기1~4·정답)을 확인해 주세요.' }); if (!r.ok.length) UI.imp.ok = null; }
    catch (e) { Object.assign(UI.imp, { busy: false, ok: null, errors: [], error: e.message || String(e) }); }
    UI.render();
  },
  'imp-paste': () => {
    const raw = $('imp-paste')?.value || ''; UI.imp = { from: 'paste', name: '붙여 넣은 표', raw, title: '붙여넣기 교재' };
    try { Object.assign(UI.imp, Importer.text(raw)); if (!UI.imp.ok.length) UI.imp.error = '인식된 문제가 없어요. 제목 줄(과목·문제·보기1~4·정답)도 같이 복사해 주세요.'; }
    catch (e) { Object.assign(UI.imp, { ok: null, errors: [], error: e.message }); }
  },
  // 뒤로: 이 화면을 연 곳으로 (홈에서 연 책장 → 홈, 첫 실행 안내에서 연 교재 받기 → 안내 화면). 모르면 기본 화면
  'go-desk': () => goBack('desk'),
  'go-shelf': () => goBack('shelf'),
  'sheet-open': v => { UI.sheet = { type: v }; },
  'exam-open': v => { UI.openExam = (UI.openExam || Shelf.data.current) === v ? '-' : v; }, // 처음 펼쳐진 지금 시험도 한 번에 접히게
  'exam-edit': v => { UI.sheet = { type: 'examEdit', id: v || '' }; },
  'exam-save': v => {
    const f = examFields(); if (!f.name) { UI.toast('시험 이름을 적어 주세요'); return; }
    if (v) { Object.assign(Shelf.exam(v), f); Shelf.commit('시험 정보를 저장했어요'); }
    else { const id = Shelf.addExam(f.name); Object.assign(Shelf.exam(id), f); Shelf.data.current = id; if (UI.card) UI.card.exam = id; Shelf.commit(`${f.name} 시험을 만들었어요`); }
  },
  'exam-del': v => UI.confirm('이 시험을 삭제할까요?', '시험과 교재 연결만 지워요. 교재는 책장에 남고, 푼 기록도 남아요.', '삭제', () => {
    Shelf.data.exams = Shelf.data.exams.filter(e => e.id !== v); Shelf.data.books.forEach(b => { b.examIds = b.examIds.filter(x => x !== v); });
    if (Shelf.data.current === v) Shelf.data.current = Shelf.data.exams[0]?.id || null; Shelf.commit('시험을 삭제했어요');
  }),
  'sub-del': v => { const [eid, sub] = v.split('|'), e = Shelf.exam(eid); UI.confirm(`'${sub}' 과목을 삭제할까요?`, '이 시험에서 과목만 빠져요. 교재와 푼 기록은 남고, 이 과목만 있던 교재는 시험 연결이 풀려요.', '삭제', () => {
    e.subjects = e.subjects.filter(x => x !== sub);
    Shelf.data.books.forEach(b => { if (b.examIds.includes(eid) && !b.subjects.some(x => e.subjects.includes(x))) Shelf.linkBook(b.id, eid, false); });
    Shelf.commit(`'${sub}' 과목을 삭제했어요`); }); },
  'book-unlink': v => { const [eid, bid] = v.split('|'), b = Shelf.book(bid); UI.confirm(`'${b.title}'을(를) 이 시험에서 뺄까요?`, '교재는 책장에 그대로 남아요. 책장에서 완전히 지우려면 책장 > 편집을 쓰세요.', '빼기', () => { Shelf.linkBook(bid, eid, false); Shelf.commit('교재를 시험에서 뺐어요'); }); },
  'link-open': v => { UI.sheet = { type: 'link', id: v }; },
  'link-toggle': v => { const id = UI.sheet.id, b = Shelf.book(v); Shelf.linkBook(v, id, !b.examIds.includes(id)); },
  'link-done': () => Shelf.commit('교재 연결을 저장했어요'),
  'shelf-filter': v => { UI.shelfFilter = v; },
  'shelf-edit': () => { UI.shelfEdit = !UI.shelfEdit; },
  'cover-reset': v => {
    Covers.del(v); const c = (Catalog.list || []).find(x => x.id === v);
    if (CatCovers.get(c)) Covers.set(v, CatCovers.get(c), 'ygn');   // 열공노트 교재는 받아 둔 목록의 표지로 되돌림 (없으면 다음 업데이트 때)
    UI.toast('표지를 되돌렸어요');
  },
  'book-del': v => { const b = Shelf.book(v); UI.confirm(`'${b.title}'을(를) 책장에서 지울까요?`, '이 기기의 교재 사본과 시험 연결이 지워져요. 푼 기록은 남아서 다시 추가하면 이어져요.', '삭제', () => { Shelf.removeBook(v); Shelf.commit('교재를 지웠어요'); }); },
  'store-tab': v => { UI.storeTab = v; },
  'imp-exam': v => { if (UI.imp) UI.imp.examId = v; UI.sheet = null; },
  'imp-exam-name': v => { if (v) ACT['imp-exam'](ObExam.ensure(v)); },
  'books-tab': v => { UI.booksTab = v; UI.shelfEdit = false; UI.sheet = null; },
  'find-cat': v => { UI.findCat = v; UI.findExam = ''; UI.findN = 0; },
  'find-exam': v => { UI.findExam = v; UI.findN = 0; },
  'find-view': v => { Store.prefs.findView = v; Store.savePrefs(); },
  'find-more': () => Find.more(),
  'book-info': v => { if (UI.view !== 'bookInfo') (UI.backOf || (UI.backOf = {})).bookInfo = UI.view; UI.infoId = v; UI.go('bookInfo'); },
  'info-back': () => goBack('shelf'),
  // 새로고침: 받던 목록은 그대로 보여 주고 새 목록이 오면 바꿔요 (실패하면 이전 목록 유지)
  'store-reload': () => { if (Catalog.loading) return; const had = !!(Catalog.list && Catalog.list.length); Catalog.error = ''; Catalog.fresh = true; const p = Catalog.fetch(true); UI.render(); p.then(ok => { if (had) UI.toast(ok ? '교재 목록을 새로 받았어요.' : '교재 목록을 새로 받지 못했어요.'); UI.render(); }); },
  'store-get': async v => {
    const c = (Catalog.list || []).find(x => x.id === v); if (!c || UI.storeBusy) return;
    const upd = !!Shelf.book(c.builtin ? BUILTIN_BOOK : c.id);
    UI.storeBusy = v; UI.render();
    try { const r = await Catalog.get(c, AddFlow.examId()); UI.storeBusy = null; AddFlow.done(c.builtin ? BUILTIN_BOOK : c.id); Shelf.commit(`'${c.title}' ${upd ? '최신 버전으로 업데이트했어요' : '교재를 받아 책장에 넣었어요'} (문제 ${r.count}개)`); }
    catch (e) { UI.storeBusy = null; UI.toast(e.message || String(e)); UI.render(); }
  },
  'imp-template': () => { UI.sheet = { type: 'template', csv: Importer.template() }; },
  'tpl-file': v => {
    const ok = v === 'xlsx' ? saveFile('열공노트_교재양식.xlsx', 'templates/열공노트_교재양식.xlsx') : saveFile('열공노트_교재양식.csv', new Blob([UI.sheet.csv], { type: 'text/csv;charset=utf-8' }));
    UI.toast(ok ? '양식 파일을 내려받았어요' : '이 화면에서는 내려받기가 막혀 있어요. 복사해서 쓰세요');
  },
  'tpl-copy': () => { navigator.clipboard?.writeText(UI.sheet.csv).then(() => UI.toast('양식을 복사했어요. 메모장이나 엑셀에 붙여 넣고 .csv로 저장하세요'), () => UI.toast('복사가 막혀 있어요. 글자를 길게 눌러 복사해 주세요')); },
  'imp-save': async () => {
    const m = UI.imp; if (!m?.ok?.length || m.saving) return;
    m.title = document.querySelector('[data-imp=title]')?.value.trim() || m.title;
    if (!m.examId) { UI.toast('시험을 선택해 주세요. 시험이 없으면 "시험 없이 · 자유공부"를 고르세요'); UI.sheet = { type: 'impExam' }; UI.render(); return; }
    const exam = m.examId === IMP_FREE ? null : m.examId;
    m.saving = true; m.error = ''; UI.render();
    try { const id = await Shelf.addImported(m.title || '새 교재', m.from === 'drive' ? 'drive' : 'phone', m.ok, exam); if (exam) Shelf.data.current = exam; if (!AddFlow.done(id)) { UI.imp = null; UI.go('shelf'); } Shelf.commit(`'${m.title}' 교재를 책장에 추가했어요 (문제 ${m.ok.length}개)`); }
    catch (e) { m.saving = false; m.error = e.message; UI.render(); }
  }
});
NO_RENDER.add('go'); NO_RENDER.add('go-desk'); NO_RENDER.add('go-shelf');
CHANGE['find-sort'] = el => { Store.prefs.findSort = el.value; Store.savePrefs(); UI.findN = 0; Find.paint(); };
/* 교재 찾기 목록 도우미: 분류·정렬·나눠 보여 주기 */
/* 교재 상세 정보 (목차·전체 소개): 열 때 한 번 받아 메모리에 둬요 */
const BookInfo = {
  mem: new Map(),
  get(c) {
    const k = c.id + '@' + (c.ver || ''), hit = this.mem.get(k); if (hit) return hit;
    if (c.builtin || !LIVE) { const v = { toc: [], full: c.desc || '' }; this.mem.set(k, v); return v; }
    this.mem.set(k, { loading: true });
    Api.call('getBookInfo', c.id).then(r => this.mem.set(k, r || { toc: [] })).catch(e => { console.warn('[열공노트] 교재 정보', e); this.mem.set(k, { toc: [], full: c.desc || '' }); }).then(() => { if (UI.view === 'bookInfo') UI.render(); });
    return this.mem.get(k);
  }
};
const Find = {
  PAGE: 15,
  SORTS: { basic: '기본 순서', name: '이름순', many: '문제 많은 순', mine: '안 받은 교재 먼저' },
  cat: c => ObExam.catOf(String(c.exam || '').split(',')[0].trim(), c),
  exam: c => String(c.exam || '').split(',')[0].trim() || '기타',
  sortKey: () => Find.SORTS[Store.prefs.findSort] ? Store.prefs.findSort : 'basic',
  sort(list) {
    const k = this.sortKey(), have = c => !!Shelf.book(c.builtin ? BUILTIN_BOOK : c.id);
    if (k === 'name') return list.slice().sort((a, b) => String(a.title).localeCompare(String(b.title), 'ko', { numeric: true }));
    if (k === 'many') return list.slice().sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0));
    if (k === 'mine') return list.slice().sort((a, b) => have(a) - have(b));
    return list;
  },
  paint() { const el = document.getElementById('find-list'); if (el) el.innerHTML = V.findList(); },
  more() { UI.findN = (UI.findN || this.PAGE) + this.PAGE; this.paint(); },
  // 목록 끝의 [더 보기]가 화면에 가까워지면 다음 15권 (스크롤 이벤트는 위로 안 올라와서 capture로 받아요)
  onScroll() {
    if (this.wait) return; this.wait = true;
    requestAnimationFrame(() => { this.wait = false; const m = document.getElementById('find-more'); if (m && m.getBoundingClientRect().top < innerHeight + 300) this.more(); });
  }
};
document.addEventListener('scroll', () => Find.onScroll(), { capture: true, passive: true });
CHANGE['cover-file'] = async el => {
  const file = el.files && el.files[0], id = el.dataset.v; if (!file || !Shelf.book(id)) return;
  try { Covers.set(id, await Covers.fromFile(file), 'user'); UI.toast('표지를 바꿨어요'); }
  catch (e) { UI.toast(e.message || '표지를 바꾸지 못했어요'); }
  UI.render();
};
CHANGE['imp-file'] = async el => {
  const file = el.files && el.files[0]; if (!file) return;
  UI.imp = { from: 'file', name: file.name, busy: true, title: file.name.replace(/\.[^.]+$/, '') }; UI.render();
  try { const r = await Importer.read(file); Object.assign(UI.imp, r, { busy: false, error: r.ok.length ? '' : '인식된 문제가 없어요. 양식을 확인해 주세요.' }); }
  catch (e) { Object.assign(UI.imp, { busy: false, ok: null, errors: [], error: e.message }); }
  UI.render();
};
CHANGE['exam-date'] = el => { const e = Shelf.exam(el.dataset.v); if (e) { e.examDate = el.value; Shelf.save(); UI.render(); } };
