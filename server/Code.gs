// 열공노트 문제은행 | Release V4.14.19 (카톡 공유 공유 창 열기 보강 · 학습카드 추가 개편: 학습 목표·출제 순서·세부 범위 분류 나무 · 교재 찾기 분류·정렬·간단히 보기·15권씩 나눠 보기 · 교재 상세(소개 전체·목차) · 저자 표시 · 소분류·세분류 · 교재 목록 빨리 불러오기 · 학습카드 세부 범위(연도·대분류·중분류·유형) 복구 · 휴대폰↔PC 동기화(항목별 합치기) · PC 웹 구글 로그인 준비 · 계정 전환 시 내 자료만 · 드라이브 백업·복원 · 카톡 공유 = 휴대폰 기본 공유 창(채팅방 바로가기·앱 목록) · 교재 찾기 한글 검색·새로고침 · 교재 추가 시트 닫힘 · 폼·박스 간격 정리 · 교재 추가 시험 고르기 시트·자유공부 · 하단 탭 간격 · 오류신고를 DB 시트 '오류신고' 탭으로 · 하단 교재 탭·교재 찾기 · 친구 초대 텍스트 복사 · 핵심이론 오류신고 · 교재 업데이트 버튼 수정 · 벼락치기 다음 회독하기 · 교재 폴더에 엑셀 파일 그대로 · 전체 초기화·카드 추가 중 교재 추가 수정 · 학습카드 개편 · 핵심정리 탭 · 테마 색상 · 교재 눌러 학습카드 만들기 · 목표 회독)
// V4.7.0: 드라이브 폴더에 교재 시트(+표지 이미지)를 넣으면 앱 '열공노트 교재 받기'에 자동으로 나와요. 설명은 아래 'V4.7.0 교재 폴더' 참고.
//         처음 한 번 편집기에서 setupBooksFolder 실행(폴더 만들기 + 드라이브 권한 승인) 후 새 버전으로 배포하세요.
// V4.6.0: Questions 시트에 option5·explanation5 열을 추가하면 5지선다를 쓸 수 있어요(열이 없어도 기존 4지선다는 그대로).
//         option1~5를 모두 비우면 주관식: answer 칸에 정답 글자를 적고, 정답이 여러 개면 | 로 구분해요.
// 기존 Code.gs 교체용. BANK_SPREADSHEET_ID, Questions, StudyHistoryV3 유지.
const BANK_HEADERS = ['id','subject','year','exam','number','topic','question','option1','option2','option3','option4','answer','explanation1','explanation2','explanation3','explanation4','reference','source','explanationText','keywords','highlights','categoryLarge','categoryMiddle'];
const HISTORY_HEADERS = ['eventId','timestamp','questionId','subject','action'];
// V4.2.0: 주소 뒤에 ?export=questions 를 붙여 열면 앱에 넣을 문제 데이터 파일(JSON)을 내려받을 수 있어요. 그 외에는 기존과 같습니다.
// V4.5.0 보안: 이 주소는 앱 안에 들어가 누구나 알 수 있어요. 그래서
//  - 문제·열공노트 교재 읽기만 누구나 가능 (getQuestionsPublic·getCatalogV4·getBookV4, ?export=questions)
//  - 기록 쓰기·내 기록 보기·웹 화면은 관리자 키가 있어야 해요. 웹 화면 주소: …/exec?key=관리자키
// 관리자 키를 바꾸려면 아래 값을 바꾸고 새 버전으로 배포하세요.
const OWNER_KEY_ = '8W1U-PR4p_HArqw3';
function ownerOk_(k){return String(k||'')===OWNER_KEY_;}
function doGet(e){const p=(e&&e.parameter)||{};if(p.export==='questions')return ContentService.createTextOutput(APP_API_.getQuestionsApp()).setMimeType(ContentService.MimeType.JSON);if(!ownerOk_(p.key))return HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width, initial-scale=1"><div style="font:16px/1.6 sans-serif;padding:32px;text-align:center"><h2>열공노트</h2><p>열공노트 앱에서 이용해 주세요.</p></div>').setTitle('열공노트');return HtmlService.createHtmlOutput(APP_HTML_).setTitle('열공노트 문제은행').addMetaTag('viewport','width=device-width, initial-scale=1');}
function fields_(q){return {id:q.id,subject:q.subject,year:q.year,exam:q.exam,number:q.number,topic:q.topic,categoryLarge:q.categoryLarge||'',categoryMiddle:q.categoryMiddle||'',question:q.question,option1:q.options[0],option2:q.options[1],option3:q.options[2],option4:q.options[3],option5:q.options[4]||'',answer:q.answer,explanation1:q.explanations[0],explanation2:q.explanations[1],explanation3:q.explanations[2],explanation4:q.explanations[3],explanation5:q.explanations[4]||'',reference:q.reference,source:q.source,explanationText:q.explanationText,keywords:JSON.stringify(q.keywords||[]),highlights:JSON.stringify(q.highlights||{})};}
function lock_(fn){const l=LockService.getScriptLock();l.waitLock(30000);try{return fn();}finally{l.releaseLock();}}
// V4.1.2: 스크립트 속성이 비어 있어도 운영 DB를 바로 엽니다. 속성이 있으면 속성 값을 우선합니다.
const DEFAULT_BANK_SPREADSHEET_ID_='1TkfD_RERFytKdfoMUgkp2_j3Soei0hxVbKpHSjQAoQ0';
function database_(){const id=String(PropertiesService.getScriptProperties().getProperty('BANK_SPREADSHEET_ID')||DEFAULT_BANK_SPREADSHEET_ID_).trim();try{return SpreadsheetApp.openById(id);}catch(e){throw Error('문제 DB 시트를 열 수 없어요 (ID '+id+'). 웹앱 실행 계정에 이 시트 접근 권한이 있는지 확인하세요. '+(e&&e.message||e));}}
function historySheet_(ss){let sh=ss.getSheetByName('StudyHistoryV3');if(!sh){sh=ss.insertSheet('StudyHistoryV3');sh.appendRow(HISTORY_HEADERS);sh.setFrozenRows(1);sh.getRange(1,1,1,HISTORY_HEADERS.length).setFontWeight('bold').setBackground('#173f36').setFontColor('white');sh.setColumnWidths(1,5,180);}return sh;}
function setupQuestionBank(){return lock_(()=>{const p=PropertiesService.getScriptProperties();let ss;if(p.getProperty('BANK_SPREADSHEET_ID')){ss=database_();}else{ss=SpreadsheetApp.create('손해사정사 1차 문제은행 DB');const sh=ss.getSheets()[0];sh.setName('Questions');const rows=seedQuestions_().map(q=>{const f=fields_(q);return BANK_HEADERS.map(k=>f[k]);});sh.getRange(1,1,rows.length+1,BANK_HEADERS.length).setValues([BANK_HEADERS,...rows]);sh.setFrozenRows(1);sh.getRange(1,1,1,BANK_HEADERS.length).setBackground('#173f36').setFontColor('white').setFontWeight('bold');sh.setColumnWidths(1,BANK_HEADERS.length,145);sh.setColumnWidth(7,440);sh.setColumnWidths(8,4,320);sh.setColumnWidth(19,650);sh.getDataRange().setWrap(true);p.setProperty('BANK_SPREADSHEET_ID',ss.getId());}migrate_(ss);historySheet_(ss);Logger.log(ss.getUrl());return ss.getUrl();});}
// 기존 ID와 다른 문항은 유지. 기존 셀은 비어 있을 때만 복원.
function migrate_(ss){const sh=ss.getSheetByName('Questions');if(!sh)throw Error('Questions 시트 없음');const values=sh.getDataRange().getValues(), headers=values[0].map(v=>String(v).trim());if(BANK_HEADERS.slice(0,18).some(k=>!headers.includes(k)))throw Error('기존 Questions 헤더를 확인하세요.');const oldLen=headers.length;BANK_HEADERS.forEach(k=>{if(!headers.includes(k))headers.push(k);});if(headers.length>oldLen)sh.getRange(1,oldLen+1,1,headers.length-oldLen).setValues([headers.slice(oldLen)]);const ix=Object.fromEntries(headers.map((k,i)=>[k,i])), seeds=new Map(seedQuestions_().map(q=>[q.id,q]));values.slice(1).forEach((r,i)=>{const q=seeds.get(String(r[ix.id]));if(!q)return;const f=fields_(q);for(const k of ['topic','explanation1','explanation2','explanation3','explanation4','reference','keywords','highlights','categoryLarge','categoryMiddle'])if(!String(r[ix[k]]??'').trim())sh.getRange(i+2,ix[k]+1).setValue(f[k]);if(!String(r[ix.explanationText]??'').trim()){for(const k of ['question','option1','option2','option3','option4','answer','explanationText','source'])sh.getRange(i+2,ix[k]+1).setValue(f[k]);}});}
function updateOriginalQuestions(){return setupQuestionBank();}
// V4.6.0 관리자용: 편집기에서 한 번 실행하면 Questions 시트에 option5·explanation5 열을 추가해요(이미 있으면 그대로).
function setupFiveChoice(){return lock_(()=>{const sh=database_().getSheetByName('Questions'),h=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(x=>String(x).trim());const add=['option5','explanation5'].filter(k=>!h.includes(k));if(add.length)sh.getRange(1,h.length+1,1,add.length).setValues([add]);return add.length?'추가: '+add.join(', '):'이미 있어요';});}
function acceptedAnswers_(raw,n){n=n||4;const parts=String(raw).trim().replace(/[①②③④⑤]/g,m=>'①②③④⑤'.indexOf(m)+1).split(/[,，、]/).map(x=>x.trim());if(!parts.length||parts.some(x=>!/^\d$/.test(x)||Number(x)<1||Number(x)>n))throw Error('정답 형식 오류: '+raw);return [...new Set(parts.map(Number))];}
// V4.6.0 문제 형태 (앱 QShape.build와 같은 규칙): 보기 2~5개 객관식, 보기가 모두 비면 주관식(기록은 1=맞음·0=틀림)
function shapeQuestion_(id,opts,raw,exps){opts=opts.map(x=>String(x??'').trim());while(opts.length&&!opts[opts.length-1])opts.pop();
  if(!opts.length){const texts=String(raw??'').split(/\s*(?:\||\n)\s*/).map(x=>x.trim()).filter(Boolean);if(!texts.length)throw Error('주관식 정답 없음: '+id);return {type:'subjective',options:[],answer:1,acceptedAnswers:[1],answerTexts:texts,explanations:[]};}
  if(opts.length<2||opts.some(x=>!x))throw Error('보기 오류(빈칸 없이 2~5개): '+id);const acc=acceptedAnswers_(raw,opts.length);return {options:opts,answer:acc[0],acceptedAnswers:acc,explanations:opts.map((_,i)=>String(exps[i]??''))};}
function getQuestions(){const ss=database_();return applyNotes_(getQuestionsRaw_(ss),notesRows_(ss));}
function getQuestionsRaw_(ss){const sh=ss.getSheetByName('Questions');const [h,...rows]=sh.getDataRange().getValues(),ix=Object.fromEntries(h.map((k,i)=>[String(k).trim(),i]));const seeds=new Map(seedQuestions_().map(q=>[q.id,q])),seen=new Set();return rows.filter(r=>r[ix.id]!=='').map(r=>{const s=k=>String(r[ix[k]]??''),seed=seeds.get(s('id'));function parsed(k,fallback){const v=s(k);if(!v)return fallback;try{return JSON.parse(v);}catch(e){throw Error('JSON 형식 오류: '+s('id')+' / '+k);}}const q={id:s('id'),subject:s('subject'),year:Number(s('year')),exam:Number(s('exam')),number:Number(s('number')),topic:s('topic')||seed?.topic||'',categoryLarge:s('categoryLarge')||seed?.categoryLarge||'미분류',categoryMiddle:s('categoryMiddle')||seed?.categoryMiddle||'미분류',question:s('question'),...shapeQuestion_(s('id'),[1,2,3,4,5].map(n=>s('option'+n)),s('answer'),[1,2,3,4,5].map(n=>s('explanation'+n)||seed?.explanations?.[n-1]||'')),reference:s('reference')||seed?.reference||'',source:s('source'),explanationText:s('explanationText')||seed?.explanationText||'',summary:String((ix.summary!=null?r[ix.summary]:ix['핵심이론']!=null?r[ix['핵심이론']]:ix['핵심정리']!=null?r[ix['핵심정리']]:'')??'').trim()||seed?.summary||'',keywords:parsed('keywords',seed?.keywords||[]),highlights:parsed('highlights',seed?.highlights||{})};if(seen.has(q.id)||!q.subject||!q.question)throw Error('문항 ID/데이터 오류: '+q.id);seen.add(q.id);return q;});}
function empty_(){return {read:0,correct:0,wrong:0,unanswered:0,streak:0,bookmark:false,legacy:false};}
function summarize_(rows){const history=Object.create(null),seen=new Set();for(const r of rows){const [eid,ts,id,subject,action]=r;if(!eid||seen.has(String(eid)))continue;seen.add(String(eid));if(action==='reset'){for(const k of Object.keys(history))if(subject==='*'||history[k].subject===subject){const h=history[k];if(h.bookmark)history[k]={...empty_(),subject:h.subject,bookmark:true};else delete history[k];}continue;}const h=history[id]||(history[id]={...empty_(),subject});if(action==='read')h.read++;else if(action==='correct'){h.correct++;h.streak++;}else if(action==='wrong'||action==='unanswered'){h.wrong++;h.streak=0;if(action==='unanswered')h.unanswered++;}else if(action==='bookmark_on')h.bookmark=true;else if(action==='bookmark_off')h.bookmark=false;else if(action==='legacy')h.legacy=true;}return history;}
function getStudyData(legacyIds){return lock_(()=>{const ss=database_(),sh=historySheet_(ss),questions=getQuestions(),map=new Map(questions.map(q=>[q.id,q])),rows=sh.getDataRange().getValues().slice(1),seen=new Set(rows.map(r=>String(r[0])));for(const id of Array.isArray(legacyIds)?legacyIds:[]){const q=map.get(String(id)),eid='legacy-v1:'+id;if(q&&!seen.has(eid)){const r=[eid,new Date(),q.id,q.subject,'legacy'];sh.appendRow(r);rows.push(r);seen.add(eid);}}return {questions,history:summarize_(rows),plan:loadStudyPlan_()};});}
// 한 번 제출한 이벤트는 재시도해도 중복 기록되지 않음. 정오답은 서버에서 판정.
function recordStudy(event){return lock_(()=>{if(!event||!/^[-a-zA-Z0-9_]{12,100}$/.test(String(event.eventId)))throw Error('잘못된 기록 ID');const sh=historySheet_(database_()),rows=sh.getDataRange().getValues().slice(1);if(!rows.some(r=>String(r[0])===event.eventId)){const questions=getQuestions();let r;if(event.action==='reset'){if(event.subject!=='*'&&!questions.some(q=>q.subject===event.subject))throw Error('과목 오류');r=[event.eventId,new Date(),'',event.subject,'reset'];}else{const q=questions.find(x=>x.id===event.questionId);if(!q)throw Error('문항 없음');if(!['read','answer','bookmark_on','bookmark_off'].includes(event.action)||(event.action==='answer'&&!(q.type==='subjective'?[0,1]:q.options.map((_,i)=>i+1)).includes(event.selected)&&!(event.selected===null&&event.skip===true)))throw Error('학습 기록 오류');r=[event.eventId,new Date(),q.id,q.subject,event.action==='answer'?(event.selected===null?'unanswered':q.acceptedAnswers.includes(event.selected)?'correct':'wrong'):event.action];}sh.appendRow(r);rows.push(r);}return summarize_(rows);});}

function seedQuestions_() {
  return [
  {
    "id": "2014-37-LAW-01",
    "subject": "보험업법",
    "year": 2014,
    "exam": 37,
    "number": 1,
    "topic": "모집 위탁과 손해배상",
    "question": "보험업법상 보험대리점에게 모집을 위탁한 보험회사의 손해배상책임에 관한 설명으로 옳지 않은 것은?",
    "options": [
      "보험회사는 보험대리점이 모집을 하면서 보험계약자에게 입힌 손해를 배상할 책임이 있으며 이에 따라 발생한 청구권의 소멸시효에 관하여는 민법 제766조를 준용한다.",
      "보험회사가 모집을 위탁하면서 상당한 주의를 하였고 이들이 모집을 하면서 보험계약자에게 손해를 입히는 것을 막기 위하여 노력한 경우에는 손해배상책임이 없다.",
      "타인을 위한 생명보험계약에서 보험료를 낸 보험수익자는 보험대리점의 보험료 횡령으로 보험계약이 해지된 경우 보험금 상당액을 보험회사에게 손해배상청구 할 수 있다.",
      "보험회사가 손해를 배상한 때에는 해당 보험대리점에게 구상권을 행사할 수 있도록 명시되어 있다."
    ],
    "answer": 3,
    "explanations": [
      "교재 해설에 따르면 소멸시효는 손해 및 가해자를 안 날부터 3년, 행위일부터 10년이다.",
      "모집 위탁에 상당한 주의를 하고 손해 방지를 위해 노력했다면 배상책임이 없다.",
      "보험수익자는 특별한 사정이 없는 한 보험계약자가 아니므로 불법행위에 따른 손해배상을 청구할 수 없다. 보험료 수령권이 있는 대리점에 납입했다면 대리점이 횡령해도 보험계약은 유지된다. 교재는 보험수익자가 보험료를 냈다는 지문 자체에도 오류가 있다고 지적한다.",
      "보험회사가 배상하면 해당 임직원·보험설계사·보험대리점에 구상권을 행사할 수 있다."
    ],
    "reference": "민법 제766조, 대법원 2015.10.15. 선고 2014다204178 판결. 교재 주석: 종전 보험업법 제102조 제1항은 금융소비자보호법 제정에 따라 2020.3.24. 삭제됨.",
    "source": "기출문제 p.4 · 해설집 p.2",
    "explanationText": "① 보험회사는 보험대리점이 모집을 하면서 보험계약자에게 입힌 손해를 배상할 책임이 있으며 이에 따라 발생한 청구권의 소멸시효는 민법 제766조를 준용한다. 따라서 손해 및 가해자를 안 날로부터 3년, 행위를 한 날로부터 10년의 소멸시효를 적용받는다.\n② 보험회사가 모집을 위탁하면서 상당한 주의를 하였고 이들이 모집을 하면서 보험계약자에게 손해를 입히는 것을 막기 위하여 노력한 경우에는 손해배상책임이 없다.¹⁾\n③ 대법원 판례에 따르면, 타인을 위한 생명보험계약은 보험계약자와 보험수익자가 다른 제3자를 위한 계약의 일종인데, 보험수익자는 보험계약자가 아니므로 특별한 사정이 없는 한 보험회사를 상대로 손해에 관하여 불법행위를 원인으로 손해배상을 청구할 수 없다.²⁾ 또한 상법상 보험대리상(보험대리점)에게는 보험료 수령권한이 인정되므로 설령 보험대리점이 납입된 보험료를 횡령하였다고 하더라도, 이는 정당한 보험료 납입에 해당하며 보험계약은 유지된다. 즉 보험계약이 해지되지 않는다.³⁾\n④ 보험회사가 배상책임을 진 경우에 보험회사는 해당 임직원, 보험설계사 또는 보험대리점에 대하여 구상권(求償權)을 행사할 수 있다.⁴⁾\n\n1) 참고로 본 규정은 보험업법 제102조 제1항에 있었으나, ‘금융소비자 보호에 관한 법률’ 제정에 따라 2020년 3월 24일자로 보험업법에서는 삭제되었다.\n2) 대법원 2015.10.15. 선고 2014다204178 판결\n3) 저자주: 문제에서 “보험료를 낸 보험수익자’라고 하여 오류가 있는 지문이다. 보험료 납입의무를 부담하는 사람은 보험계약자이며, 보험수익자는 특별한 사정이 없는한 보험료 납입의무를 부담하지 않는다.\n4) 참고로 본 규정은 보험업법 제102조 제1항에 있었으나, ‘금융소비자 보호에 관한 법률’ 제정에 따라 2020년 3월 24일자로 보험업법에서는 삭제되었다.",
    "keywords": [
      "3년 · 10년",
      "상당한 주의 및 손해방지",
      "보험수익자 청구 제한",
      "대리점 횡령에도 계약 유지",
      "구상권"
    ],
    "highlights": {
      "options": [
        [
          {
            "text": "민법 제766조를 준용한다",
            "kind": "good"
          }
        ],
        [
          {
            "text": "상당한 주의",
            "kind": "good"
          },
          {
            "text": "손해배상책임이 없다",
            "kind": "good"
          }
        ],
        [
          {
            "text": "보험료를 낸 보험수익자",
            "kind": "bad"
          },
          {
            "text": "보험계약이 해지된",
            "kind": "bad"
          },
          {
            "text": "손해배상청구 할 수 있다",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "구상권을 행사",
            "kind": "good"
          }
        ]
      ],
      "original": [
        "손해 및 가해자를 안 날로부터 3년",
        "행위를 한 날로부터 10년",
        "손해배상책임이 없다",
        "손해배상을 청구할 수 없다",
        "보험계약은 유지된다",
        "보험계약이 해지되지 않는다",
        "보험료 납입의무를 부담하는 사람은 보험계약자",
        "구상권(求償權)을 행사할 수 있다"
      ],
      "gpt": [
        "3년",
        "10년",
        "배상책임이 없다",
        "손해배상을 청구할 수 없다",
        "보험계약은 유지된다",
        "구상권을 행사할 수 있다"
      ]
    },
    "categoryLarge": "보험 모집 및 계약자 보호",
    "categoryMiddle": "모집 종사자 및 책임"
  },
  {
    "id": "2014-37-LAW-02",
    "subject": "보험업법",
    "year": 2014,
    "exam": 37,
    "number": 2,
    "topic": "금융기관 보험대리점",
    "question": "보험대리점으로 등록할 수 없는 금융기관은?",
    "options": [
      "은행법에 따라 설립된 은행",
      "상호저축은행법에 따른 상호저축은행",
      "자본시장과 금융투자업에 관한 법률에 따른 투자매매업자",
      "여신전문금융업법에 따라 허가를 받은 신용카드업자 중 겸영여신업자"
    ],
    "answer": 4,
    "explanations": [
      "은행은 등록 가능한 금융기관이다.",
      "상호저축은행은 등록 가능하다.",
      "투자매매업자와 투자중개업자는 등록 가능하다.",
      "허가받은 신용카드업자 중 겸영여신업자는 등록 대상에서 제외된다."
    ],
    "reference": "보험업법 제91조 제1항, 시행령 제40조 제1항",
    "source": "기출문제 p.4 · 해설집 p.2",
    "explanationText": "보험대리점 또는 보험중개사로 등록할 수 있는 금융기관은 다음과 같다(보험업법 제91조 제1항 및 보험업법 시행령 제40조 제1항). 여신전문금융업법에 따라 허가를 받은 신용카드업자 중 겸영여신업자는 금융기관 보험대리점으로 등록할 수 있는 자에 해당하지 않는다.\n\n1. 「은행법」에 따라 설립된 은행\n2. 「자본시장과 금융투자업에 관한 법률」에 따른 투자매매업자 또는 투자중개업자\n3. 「상호저축은행법」에 따른 상호저축은행\n4. 그 밖에 다른 법률에 따라 금융업무를 하는 기관으로서 대통령령으로 정하는 기관\n4-1. 「한국산업은행법」에 따라 설립된 한국산업은행\n4-2. 「중소기업은행법」에 따라 설립된 중소기업은행\n4-3. 「여신전문금융업법」에 따라 허가를 받은 신용카드업자(겸영여신업자는 제외한다.)\n4-4. 「농업협동조합법」에 따라 설립된 조합 및 농협은행",
    "keywords": [
      "은행·저축은행·투자매매/중개업자",
      "겸영여신업자 제외"
    ],
    "highlights": {
      "options": [
        [
          {
            "text": "은행법에 따라 설립된 은행",
            "kind": "good"
          }
        ],
        [
          {
            "text": "상호저축은행",
            "kind": "good"
          }
        ],
        [
          {
            "text": "투자매매업자",
            "kind": "good"
          }
        ],
        [
          {
            "text": "겸영여신업자",
            "kind": "bad"
          }
        ]
      ],
      "original": [
        "등록할 수 있는 자에 해당하지 않는다",
        "겸영여신업자는 제외한다",
        "투자매매업자 또는 투자중개업자",
        "상호저축은행",
        "설립된 은행"
      ],
      "gpt": [
        "등록 가능한",
        "등록 가능",
        "등록 대상에서 제외된다"
      ]
    },
    "categoryLarge": "보험 모집 및 계약자 보호",
    "categoryMiddle": "모집 종사자 및 책임"
  },
  {
    "id": "2014-37-LAW-03",
    "subject": "보험업법",
    "year": 2014,
    "exam": 37,
    "number": 3,
    "topic": "보험안내자료",
    "question": "‘보험안내자료’에 적을 수 없는 것은?",
    "options": [
      "해약환급금에 관한 사항",
      "다른 보험회사 상품과 비교한 사항",
      "보험약관으로 정하는 보장에 관한 사항",
      "보험금이 금리에 연동되는 보험상품의 경우 적용금리 및 보험금 변동에 관한 사항"
    ],
    "answer": 2,
    "explanations": [
      "해약환급금은 기재사항이다.",
      "다른 보험회사 상품과 비교한 사항은 교재 해설상 기재 금지사항이다.",
      "약관으로 정하는 보장은 기재사항이다.",
      "금리 연동형 상품의 적용금리와 보험금 변동 사항은 기재사항이다."
    ],
    "reference": "보험업법 제95조 제1항, 시행령 제42조 제2항 제3호 및 제3항",
    "source": "기출문제 p.4 · 해설집 p.2~3",
    "explanationText": "다른 보험회사 상품과 비교한 사항은 보험안내자료의 기재사항이 아니며, 오히려 보험업법 시행령 제42조 제2항 제3호에서 기재가 금지된 사항이다. 보험안내자료에 기재되는 사항은 다음과 같다(보험업법 제95조 제1항 및 보험업법 시행령 제42조 제3항).\n\n1. 보험회사의 상호나 명칭 또는 보험설계사 · 보험대리점 또는 보험중개사의 이름 · 상호나 명칭\n2. 보험 가입에 따른 권리 · 의무에 관한 주요 사항\n3. 보험약관으로 정하는 보장에 관한 사항\n3의2. 보험금 지급제한 조건에 관한 사항\n4. 해약환급금에 관한 사항\n5. 「예금자보호법」에 따른 예금자보호와 관련된 사항\n6. 그 밖에 보험계약자를 보호하기 위하여 대통령령으로 정하는 사항\n6-1. 보험금이 금리에 연동되는 보험상품의 경우 적용금리 및 보험금 변동에 관한 사항\n6-2. 보험금 지급제한 조건의 예시\n6-3. 보험안내자료의 제작자 · 제작일, 보험안내자료에 대한 보험회사의 심사 또는 관리번호\n6-4. 보험 상담 및 분쟁의 해결에 관한 사항",
    "keywords": [
      "보험안내자료 기재사항",
      "다른 회사 상품 비교 금지",
      "해약환급금·보장·금리 변동"
    ],
    "highlights": {
      "options": [
        [
          {
            "text": "해약환급금",
            "kind": "good"
          }
        ],
        [
          {
            "text": "다른 보험회사 상품과 비교한 사항",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "보험약관으로 정하는 보장",
            "kind": "good"
          }
        ],
        [
          {
            "text": "적용금리 및 보험금 변동",
            "kind": "good"
          }
        ]
      ],
      "original": [
        "기재가 금지된 사항",
        "해약환급금",
        "보험약관으로 정하는 보장",
        "적용금리 및 보험금 변동"
      ],
      "gpt": [
        "기재사항",
        "기재 금지사항"
      ]
    },
    "categoryLarge": "보험 모집 및 계약자 보호",
    "categoryMiddle": "모집자료 및 약관"
  },
  {
    "id": "2014-37-LAW-04",
    "subject": "보험업법",
    "year": 2014,
    "exam": 37,
    "number": 4,
    "topic": "보험회사 자산운용",
    "question": "보험회사의 자산운용에 관한 설명으로 옳은 것은?",
    "options": [
      "보험회사는 선량한 관리자의 주의로써 그 자산을 운용하여야 하며 안정성 · 유동성 및 수익성이 확보되도록 하여야 하나 공익성을 갖출 필요는 없다.",
      "특별계정에 속하는 이익은 그 계정상의 보험계약자에게 분배할 수 없으며 잘못 분배된 이익은 즉시 상환청구 하여야 한다.",
      "해당 보험회사의 주식을 사도록 하기 위한 대출은 형식적으로 보험회사와 최종 자금수요자가 아닌 제3자간에 이루어진 대출의 경우에 한하여 자산운용 방법이 될 수 있다.",
      "동일한 개인 또는 법인에 대한 신용공여는 일반계정의 경우 총자산의 100분의 3, 특별계정의 경우 각 특별계정 자산의 100분의 5를 초과할 수 없다."
    ],
    "answer": 4,
    "explanations": [
      "안정성·유동성·수익성뿐 아니라 공익성도 확보해야 한다.",
      "특별계정의 이익은 그 계정의 보험계약자에게 분배할 수 있다.",
      "자사 주식 매입을 위한 대출은 직접·간접을 불문하고 금지된다.",
      "교재 해설상 동일 개인·법인 신용공여 한도는 일반계정 3%, 각 특별계정 5%이다."
    ],
    "reference": "보험업법 제104조, 제108조 제3항, 제105조, 제106조 제1항",
    "source": "기출문제 p.5 · 해설집 p.3",
    "explanationText": "① 보험회사는 그 자산을 운용할 때 안정성 · 유동성 · 수익성 및 공익성이 확보되도록 하여야 하며, 선량한 관리자의 주의로써 그 자산을 운용하여야 한다(보험업법 제104조).\n② 보험회사는 특별계정에 속하는 이익을 그 계정상의 보험계약자에게 분배할 수 있다(보험업법 제108조 제3항).\n③ 보험회사는 그 자산을 직접 · 간접을 불문하고 해당 보험회사의 주식을 사도록 하기 위한 대출로 운용하여서는 아니 된다(보험업법 제105조).\n④ 보험회사는 일반계정에 속하는 자산과 특별계정에 속하는 자산을 운용할 때 동일한 개인 또는 법인에 대한 신용공여에서 다음의 비율을 초과할 수 없다(보험업법 제106조 제1항).\n가. 일반계정 : 총자산의 100분의 3\n나. 특별계정 : 각 특별계정 자산의 100분의 5",
    "keywords": [
      "안정성·유동성·수익성·공익성",
      "특별계정 이익 분배 가능",
      "자사주 매입 대출 금지",
      "일반 3% / 특별 5%"
    ],
    "highlights": {
      "options": [
        [
          {
            "text": "공익성을 갖출 필요는 없다",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "분배할 수 없으며",
            "kind": "bad"
          },
          {
            "text": "즉시 상환청구",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "제3자간에 이루어진 대출의 경우에 한하여",
            "kind": "bad"
          },
          {
            "text": "자산운용 방법이 될 수 있다",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "100분의 3",
            "kind": "good"
          },
          {
            "text": "100분의 5",
            "kind": "good"
          }
        ]
      ],
      "original": [
        "안정성 · 유동성 · 수익성 및 공익성",
        "분배할 수 있다",
        "직접 · 간접을 불문하고",
        "운용하여서는 아니 된다",
        "100분의 3",
        "100분의 5"
      ],
      "gpt": [
        "공익성도 확보",
        "분배할 수 있다",
        "직접·간접을 불문하고 금지",
        "일반계정 3%",
        "특별계정 5%"
      ]
    },
    "categoryLarge": "보험회사 경영",
    "categoryMiddle": "자산운용 및 자회사"
  },
  {
    "id": "2014-37-LAW-05",
    "subject": "보험업법",
    "year": 2014,
    "exam": 37,
    "number": 5,
    "topic": "보험회사 자회사",
    "question": "보험회사의 자회사에 관한 설명으로 옳지 않은 것은?",
    "options": [
      "자회사는 민법 또는 특별법에 따른 조합을 포함한다.",
      "보험회사는 자회사와 자회사가 다른 회사에 출자하는 것을 지원하기 위한 신용공여 행위를 할 수 없다.",
      "보험회사는 자회사를 소유하게 된 날부터 15일 이내에 자회사가 발행주식 총수의 100분의 10을 초과하여 소유하고 있는 회사의 현황 등을 금융위원회에 제출하여야 한다.",
      "자회사란 보험회사가 다른 회사의 의결권 있는 발행주식 또는 출자지분 총수의 100분의 50을 초과하여 소유하는 경우의 그 다른 회사를 말한다."
    ],
    "answer": 4,
    "explanations": [
      "민법 또는 특별법에 따른 조합도 자회사 정의에 포함된다.",
      "자회사의 다른 회사 출자를 지원하기 위한 신용공여는 금지된다.",
      "소유일부터 15일 이내 제출하며 자회사가 발행주식 총수의 10%를 초과 소유하는 회사의 현황도 제출 서류에 포함된다.",
      "교재 해설의 자회사 기준은 의결권 있는 발행주식(출자지분 포함) 총수의 15% 초과이다. 50%가 아니다."
    ],
    "reference": "보험업법 제2조, 제116조, 제117조 제1항, 시행령 제60조 제1항",
    "source": "기출문제 p.5 · 해설집 p.3",
    "explanationText": "①④ 보험업법 상의 자회사란 보험회사가 다른 회사(「민법」 또는 특별법에 따른 조합을 포함한다)의 의결권 있는 발행주식(출자지분을 포함한다) 총수의 100분의 15를 초과하여 소유하는 경우의 그 다른 회사를 말한다(보험업법 제2조).\n② 보험회사는 자회사와 다음의 행위를 하여서는 아니 된다(보험업법 제116조).\n1. 자산을 대통령령으로 정하는 바에 따라 무상으로 양도하거나 일반적인 거래 조건에 비추어 해당 보험회사에 뚜렷하게 불리한 조건으로 매매 · 교환 · 신용공여 또는 재보험계약을 하는 행위\n2. 자회사가 소유하는 주식을 담보로 하는 신용공여 및 자회사가 다른 회사에 출자하는 것을 지원하기 위한 신용공여\n3. 자회사 임직원에 대한 대출(보험약관에 따른 대출과 금융위원회가 정하는 소액대출은 제외한다)\n\n③ 보험회사는 자회사를 소유하게 된 날부터 15일 이내에 그 자회사의 정관과 대통령령으로 정하는 서류를 금융위원회에 제출하여야 한다(보험업법 제117조 제1항). 이 때 대통령령으로 정하는 서류란 다음 각 호의 서류를 말한다(보험업법 시행령 제60조 제1항).\n1. 정관\n2. 업무의 종류 및 방법을 적은 서류\n3. 주주현황\n4. 재무상태표 및 포괄손익계산서 등의 재무제표와 영업보고서\n5. 자회사가 발행주식 총수의 100분의 10을 초과하여 소유하고 있는 회사의 현황",
    "keywords": [
      "자회사 의결권 15% 초과",
      "출자 지원 신용공여 금지",
      "15일 이내 제출",
      "10% 초과 소유 회사 현황"
    ],
    "highlights": {
      "options": [
        [
          {
            "text": "민법 또는 특별법에 따른 조합",
            "kind": "good"
          }
        ],
        [
          {
            "text": "출자하는 것을 지원하기 위한 신용공여 행위를 할 수 없다",
            "kind": "good"
          }
        ],
        [
          {
            "text": "15일 이내",
            "kind": "good"
          },
          {
            "text": "100분의 10",
            "kind": "good"
          }
        ],
        [
          {
            "text": "100분의 50",
            "kind": "bad"
          }
        ]
      ],
      "original": [
        "특별법에 따른 조합을 포함한다",
        "100분의 15",
        "출자하는 것을 지원하기 위한 신용공여",
        "15일 이내",
        "100분의 10"
      ],
      "gpt": [
        "조합도 자회사 정의에 포함",
        "신용공여는 금지",
        "15일 이내",
        "10%",
        "15% 초과"
      ]
    },
    "categoryLarge": "보험회사 경영",
    "categoryMiddle": "자산운용 및 자회사"
  },
  {
    "id": "2014-37-LAW-06",
    "subject": "보험업법",
    "year": 2014,
    "exam": 37,
    "number": 6,
    "topic": "보험약관 이해도 평가",
    "question": "보험약관 이해도 평가의 공시에 관한 설명으로 옳지 않은 것은?",
    "options": [
      "공시주체 : 금융위원회",
      "공시주기 : 연 1회 이상",
      "공시방법 : 평가대행기관의 홈페이지에 공시",
      "공시대상 : 보험약관의 이해도 평가기준 및 해당기준에 따른 평가결과"
    ],
    "answer": 2,
    "explanations": [
      "공시주체는 금융위원회이다.",
      "공시주기는 연 2회 이상이다.",
      "평가대행기관의 홈페이지에 공시한다.",
      "이해도 평가기준과 해당 기준에 따른 평가결과가 공시대상이다."
    ],
    "reference": "보험업법 제128조의4, 시행령 제71조의6 제3항",
    "source": "기출문제 p.5 · 해설집 p.3",
    "explanationText": "① 금융위원회는 보험소비자와 보험의 모집에 종사하는 자 등 대통령령으로 정하는 자(보험소비자등)를 대상으로 이해도를 평가하고 그 결과를 대통령령으로 정하는 바에 따라 공시할 수 있다(보험업법 제128조의4). 따라서 공시주체는 금융위원회이다.\n②③④ 보험약관 이해도 평가결과에 대한 공시기준은 다음 각 호와 같다(보험업법 시행령 제71조의6 제3항).\n• 공시대상 : 보험약관의 이해도 평가 기준 및 해당 기준에 따른 평가 결과\n• 공시방법 : 평가대행기관의 홈페이지에 공시\n• 공시주기 : 연 2회 이상",
    "keywords": [
      "금융위원회",
      "연 2회 이상",
      "평가대행기관 홈페이지",
      "평가기준·평가결과"
    ],
    "highlights": {
      "options": [
        [
          {
            "text": "금융위원회",
            "kind": "good"
          }
        ],
        [
          {
            "text": "연 1회 이상",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "평가대행기관의 홈페이지",
            "kind": "good"
          }
        ],
        [
          {
            "text": "보험약관의 이해도 평가기준 및 해당기준에 따른 평가결과",
            "kind": "good"
          }
        ]
      ],
      "original": [
        "공시주체는 금융위원회",
        "연 2회 이상",
        "평가대행기관의 홈페이지",
        "보험약관의 이해도 평가 기준 및 해당 기준에 따른 평가 결과"
      ],
      "gpt": [
        "금융위원회",
        "연 2회 이상",
        "평가대행기관의 홈페이지",
        "평가결과"
      ]
    },
    "categoryLarge": "보험 모집 및 계약자 보호",
    "categoryMiddle": "모집자료 및 약관"
  },
  {
    "id": "2014-37-LAW-07",
    "subject": "보험업법",
    "year": 2014,
    "exam": 37,
    "number": 7,
    "topic": "보험회사 해산",
    "question": "주식회사인 보험회사의 해산사유로 옳지 않은 것은?",
    "options": [
      "회사의 파산",
      "주주총회의 결의",
      "보험계약 전부의 이전",
      "주주가 1인으로 된 때"
    ],
    "answer": 4,
    "explanations": [
      "파산은 해산사유이다.",
      "주주총회의 결의는 해산사유이다.",
      "보험계약 전부의 이전은 해산사유이다.",
      "주주가 1인으로 되는 것은 교재의 해산사유 목록에 없다. 그 밖의 사유는 존립기간 만료 등 정관 사유, 합병, 보험업 허가취소, 해산을 명하는 재판이다."
    ],
    "reference": "보험업법 제137조 제1항",
    "source": "기출문제 p.5 · 해설집 p.3",
    "explanationText": "보험회사는 다음 각 호의 사유로 해산한다(보험업법 제137조 제1항).\n\n1. 존립기간의 만료, 그 밖에 정관으로 정하는 사유의 발생\n2. 주주총회 또는 사원총회의 결의\n3. 회사의 합병\n4. 보험계약 전부의 이전\n5. 회사의 파산\n6. 보험업의 허가취소\n7. 해산을 명하는 재판",
    "keywords": [
      "보험회사 해산사유 7가지",
      "1인 주주는 해산사유 아님"
    ],
    "highlights": {
      "options": [
        [
          {
            "text": "회사의 파산",
            "kind": "good"
          }
        ],
        [
          {
            "text": "주주총회의 결의",
            "kind": "good"
          }
        ],
        [
          {
            "text": "보험계약 전부의 이전",
            "kind": "good"
          }
        ],
        [
          {
            "text": "주주가 1인으로 된 때",
            "kind": "bad"
          }
        ]
      ],
      "original": [
        "존립기간의 만료",
        "주주총회 또는 사원총회의 결의",
        "회사의 합병",
        "보험계약 전부의 이전",
        "회사의 파산",
        "보험업의 허가취소",
        "해산을 명하는 재판"
      ],
      "gpt": [
        "해산사유이다",
        "해산사유 목록에 없다"
      ]
    },
    "categoryLarge": "보험회사 경영",
    "categoryMiddle": "해산 및 계약 이전"
  },
  {
    "id": "2014-37-LAW-08",
    "subject": "보험업법",
    "year": 2014,
    "exam": 37,
    "number": 8,
    "topic": "보험계약 이전",
    "question": "주식회사인 보험회사의 보험계약의 이전에 관한 설명으로 옳은 것은?",
    "options": [
      "보험회사가 계약의 방법으로 책임준비금 산출의 기초가 같은 보험계약의 전부를 포괄하여 다른 금융회사에 이전함에는 금융위원회의 허가를 받아야 한다.",
      "보험회사는 보험계약의 전부를 이전하는 경우에 이전할 보험계약에 관하여 이전계약의 내용으로 보험금액의 증액은 정할 수 있으나 삭감은 정할 수 없다.",
      "보험계약의 이전에 관한 결의는 주주총회의 보통결의에 의하여야 하나 긴급을 요하는 경우에는 이사회 결의만으로 할 수 있다.",
      "1개월 이상의 정해진 기간에 이의를 제기한 보험계약자가 이전될 보험계약자 총수의 10분의 1을 초과하는 경우에는 보험계약을 이전하지 못한다."
    ],
    "answer": 4,
    "explanations": [
      "포괄 이전 상대방은 다른 보험회사이며 금융위원회의 인가를 받아야 한다.",
      "계산 기초의 변경, 보험금액 삭감과 장래 보험료 감액, 계약조항 변경을 정할 수 있다.",
      "보험업법 제39조 제1항 또는 상법 제434조에 따른 결의를 해야 하며 긴급한 경우의 별도 규정은 없다.",
      "결의일부터 2주 이내 공고하며 이의제출 기간은 1개월 이상이다. 이의제기 계약자 수 또는 보험금액이 이전될 총수 또는 총액의 1/10을 초과하면 이전하지 못한다."
    ],
    "reference": "보험업법 제138~140조, 제143조, 상법 제434조",
    "source": "기출문제 p.6 · 해설집 p.3",
    "explanationText": "① 보험회사가 계약의 방법으로 책임준비금 산출의 기초가 같은 보험계약의 전부를 포괄하여 다른 보험회사에 이전할 수 있으며, 이때에는 금융위원회의 인가를 받아야 한다(보험업법 제139조 및 제140조).\n② 보험회사는 보험계약의 전부를 이전하는 경우에 이전할 보험계약에 관하여 이전계약의 내용으로 1) 계산의 기초의 변경, 2) 보험금액의 삭감과 장래 보험료의 감액, 3) 계약조항의 변경을 정할 수 있다(보험업법 제143조).\n③ 보험계약의 이전에 관한 결의는 보험업법 제39조 제1항 또는 「상법」 제434조에 따라 하여야 한다(보험업법 제138조). 긴급을 요하는 경우에 대한 규정은 없다.\n④ 보험계약을 이전하려는 보험회사는 결의를 한 날부터 2주 이내에 계약 이전의 요지와 각 보험회사의 재무상태표를 공고하고, 그 공고에는 이전될 보험계약의 보험계약자로서 이의가 있는 자는 일정한 기간 동안 이의를 제출할 수 있다는 뜻을 덧붙여야 한다. 다만, 그 기간은 1개월 이상으로 하여야 한다. 만약 이의를 제기한 보험계약자가 이전될 보험계약자 총수의 10분의 1을 초과하거나 그 보험금액이 이전될 보험금 총액의 10분의 1을 초과하는 경우에는 보험계약을 이전하지 못한다.",
    "keywords": [
      "다른 보험회사·금융위 인가",
      "보험금액 삭감 가능",
      "특별결의",
      "공고 2주·이의 1개월 이상·1/10 초과"
    ],
    "highlights": {
      "options": [
        [
          {
            "text": "다른 금융회사",
            "kind": "bad"
          },
          {
            "text": "금융위원회의 허가",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "보험금액의 증액",
            "kind": "bad"
          },
          {
            "text": "삭감은 정할 수 없다",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "보통결의",
            "kind": "bad"
          },
          {
            "text": "이사회 결의만으로 할 수 있다",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "1개월 이상",
            "kind": "good"
          },
          {
            "text": "10분의 1을 초과",
            "kind": "good"
          },
          {
            "text": "이전하지 못한다",
            "kind": "good"
          }
        ]
      ],
      "original": [
        "다른 보험회사",
        "금융위원회의 인가",
        "보험금액의 삭감과 장래 보험료의 감액",
        "「상법」 제434조",
        "긴급을 요하는 경우에 대한 규정은 없다",
        "2주 이내",
        "1개월 이상",
        "10분의 1을 초과",
        "이전하지 못한다"
      ],
      "gpt": [
        "다른 보험회사",
        "금융위원회의 인가",
        "보험금액 삭감",
        "제434조",
        "별도 규정은 없다",
        "2주 이내",
        "1개월 이상",
        "1/10을 초과"
      ]
    },
    "categoryLarge": "보험회사 경영",
    "categoryMiddle": "해산 및 계약 이전"
  },
  {
    "id": "2014-37-LAW-09",
    "subject": "보험업법",
    "year": 2014,
    "exam": 37,
    "number": 9,
    "topic": "보험계리사",
    "question": "보험계리사에 관한 설명으로 옳지 않은 것은?",
    "options": [
      "보험회사는 선임계리사를 선임하여야 한다.",
      "보험계리업을 하려는 법인은 2명 이상의 상근 보험계리사를 두어야 한다.",
      "선임계리사는 보험회사의 기초서류에 법령을 위반하는 내용이 있다고 판단하는 경우에는 그 조사결과를 감사 또는 감사위원회에 보고하여야 한다.",
      "선임계리사는 그 업무 수행과 관련하여 보험회사 이사회에 참석할 권한이 있다."
    ],
    "answer": 3,
    "explanations": [
      "보험계리 업무를 총괄하는 선임계리사를 선임해야 한다.",
      "보험계리업 법인은 상근 보험계리사 2명 이상을 두어야 한다.",
      "기초서류관리기준 위반 조사결과는 이사회에, 기초서류에 법령 위반 내용이 있다고 판단하면 금융위원회에 보고해야 한다.",
      "업무 수행과 관련하여 이사회 및 해당 이사회 내 위원회에 참석할 수 있다."
    ],
    "reference": "보험업법 제181조 제2항, 제184조 제2항, 제184조의3 제2항, 시행령 제93조 제1항",
    "source": "기출문제 p.6 · 해설집 p.4",
    "explanationText": "① 보험회사는 보험계리에 관한 업무 전반을 관리하고 이를 검증 및 확인하는 등 보험계리 관련 업무를 총괄하는 보험계리사(선임계리사)를 선임하여야 한다(보험업법 제181조 제2항).\n② 보험계리를 업(業)으로 하려는 법인은 2명 이상의 상근 보험계리사를 두어야 한다(보험업법 시행령 제93조 제1항).\n③ 선임계리사는 보험회사가 기초서류관리기준을 지키는지를 점검하고 이를 위반하는 경우에는 조사하여 그 결과를 이사회에 보고하여야 하며, 기초서류에 법령을 위반한 내용이 있다고 판단하는 경우에는 금융위원회에 보고하여야 한다(보험업법 제184조 제2항).\n④ 선임계리사는 그 업무 수행과 관련하여 이사회(「상법」 제393조의2에 따른 이사회 내 위원회를 포함한다)에 참석할 수 있다(보험업법 제184조의3 제2항).",
    "keywords": [
      "선임계리사 선임",
      "법인 상근 2명 이상",
      "관리기준 위반→이사회",
      "법령 위반→금융위원회"
    ],
    "highlights": {
      "options": [
        [
          {
            "text": "선임계리사를 선임",
            "kind": "good"
          }
        ],
        [
          {
            "text": "2명 이상의 상근 보험계리사",
            "kind": "good"
          }
        ],
        [
          {
            "text": "감사 또는 감사위원회",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "이사회에 참석할 권한",
            "kind": "good"
          }
        ]
      ],
      "original": [
        "선임계리사",
        "2명 이상의 상근 보험계리사",
        "이사회에 보고",
        "금융위원회에 보고",
        "참석할 수 있다"
      ],
      "gpt": [
        "선임계리사",
        "2명 이상",
        "이사회에",
        "금융위원회에 보고",
        "참석할 수 있다"
      ]
    },
    "categoryLarge": "보험전문인",
    "categoryMiddle": "보험전문인 제도"
  },
  {
    "id": "2014-37-LAW-10",
    "subject": "보험업법",
    "year": 2014,
    "exam": 37,
    "number": 10,
    "topic": "손해사정사",
    "question": "손해사정사에 관한 설명으로 옳은 것은?",
    "options": [
      "1년의 실무수습기간을 거쳐야 한다.",
      "제3보험상품을 판매하는 보험회사도 고용(선임)의무를 진다.",
      "보험사고가 외국에서 발생한 경우에도 고용(선임)의무를 진다.",
      "본인과 생계를 같이 하는 친족의 보험사고에 대한 손해사정 행위도 할 수 있다."
    ],
    "answer": 2,
    "explanations": [
      "교재 해설의 실무수습 기간은 6개월이다.",
      "보증보험계약을 제외한 손해보험상품 판매 보험회사와 제3보험상품 판매 보험회사가 대상이다.",
      "보험사고가 외국에서 발생하거나 계약자 등이 기준에 따라 따로 선임한 손해사정사에 보험회사가 동의한 경우에는 고용·선임 의무의 예외이다.",
      "본인과 생계를 같이하는 친족은 이해관계가 있는 자에 해당하여 손해사정 행위가 금지된다."
    ],
    "reference": "보험업법 제185조 제1항, 시행령 제96조의3 제1항, 시행규칙 제54조 제2항 및 제57조 제1항",
    "source": "기출문제 p.6 · 해설집 p.4",
    "explanationText": "① 손해사정사의 실무수습의 기간은 6개월로 한다(보험업법 시행규칙 제54조 제2항).\n② 대통령령으로 정하는 보험회사는 보험사고에 따른 손해액 및 보험금의 사정(손해사정)에 관한 업무를 직접 수행하거나 손해사정사 또는 손해사정을 업으로 하는 자(손해사정업자)를 선임하여 그 업무를 위탁하여야 한다(보험업법 제185조 제1항). 여기에서 대통령령으로 정하는 보험회사란 다음 각 호의 어느 하나에 해당하는 보험회사를 말한다(보험업법 시행령 제96조의3 제1항).\n1. 손해보험상품(보증보험계약은 제외한다)을 판매하는 보험회사\n2. 제3보험상품을 판매하는 보험회사\n\n③ 다음 각 호의 어느 하나에 해당하는 경우에는 고용(선임)의무를 부담하지 않는다(보험업법 제185조 제1항).\n1. 보험사고가 외국에서 발생한 경우\n2. 보험계약자 등이 금융위원회가 정하는 기준에 따라 손해사정사를 따로 선임한 경우로서 보험회사가 이에 동의한 경우\n\n④ 다음 각 호의 어느 하나에 해당하는 경우에는 이해관계를 가진 자에 해당하며 손해사정 행위가 금지된다(보험업법 시행규칙 제57조 제1항).\n1. 개인인 손해사정사의 경우\n   가. 본인의 배우자 및 본인과 생계를 같이하는 친족\n   나. 본인을 고용하고 있는 개인 또는 본인이 상근 임원으로 있는 법인 또는 단체\n   다. 본인이 고용하고 있는 개인 또는 본인이 대표자로 있는 법인 또는 단체\n   라. 본인과 생계를 같이하는 2촌 이내의 친족, 본인의 배우자 또는 배우자의 2촌 이내의 친족이 상근 임원으로 있는 법인 또는 단체\n2. 법인인 손해사정업자의 경우\n   가. 해당 법인의 임직원을 고용하고 있는 개인 또는 법인\n   나. 해당 법인에 대한 출자금액이 전체 출자금액의 100분의 30을 초과하는 자",
    "keywords": [
      "실무수습 6개월",
      "제3보험 포함",
      "외국 사고 예외",
      "이해관계자 손해사정 금지"
    ],
    "highlights": {
      "options": [
        [
          {
            "text": "1년",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "제3보험상품",
            "kind": "good"
          },
          {
            "text": "고용(선임)의무",
            "kind": "good"
          }
        ],
        [
          {
            "text": "외국에서 발생한 경우에도",
            "kind": "bad"
          }
        ],
        [
          {
            "text": "생계를 같이 하는 친족",
            "kind": "bad"
          },
          {
            "text": "할 수 있다",
            "kind": "bad"
          }
        ]
      ],
      "original": [
        "6개월",
        "제3보험상품을 판매하는 보험회사",
        "고용(선임)의무를 부담하지 않는다",
        "보험사고가 외국에서 발생한 경우",
        "손해사정 행위가 금지된다",
        "본인의 배우자 및 본인과 생계를 같이하는 친족"
      ],
      "gpt": [
        "6개월",
        "제3보험상품 판매 보험회사",
        "고용·선임 의무의 예외",
        "손해사정 행위가 금지된다"
      ]
    },
    "categoryLarge": "보험전문인",
    "categoryMiddle": "보험전문인 제도"
  }
];
}


// 배포를 새 버전으로 업데이트한 뒤 한 번 실행. 기존 학습 기록과 문항은 유지합니다.
function activatePendingQuestion39(){return lock_(()=>{const ss=database_(),src=ss.getSheetByName('검수대기'),dst=ss.getSheetByName('Questions');if(!src||!dst)throw Error('검수대기 또는 Questions 시트 없음');const h=dst.getRange(1,1,1,BANK_HEADERS.length).getValues()[0];const sh=src.getRange(1,1,1,BANK_HEADERS.length).getValues()[0];if(JSON.stringify(h)!==JSON.stringify(BANK_HEADERS)||JSON.stringify(sh)!==JSON.stringify(BANK_HEADERS))throw Error('헤더 확인 필요');const row=src.getRange(2,1,1,BANK_HEADERS.length).getValues()[0];if(row[0]!=='2014-37-LAW-39'||acceptedAnswers_(row[11]).join(',')!=='3,4')throw Error('대기 문항 확인 필요');const last=dst.getLastRow();if(last>1&&dst.getRange(2,1,last-1,1).getValues().some(r=>r[0]===row[0]))return '이미 등록됨';const range=dst.getRange(last+1,1,1,BANK_HEADERS.length);range.setValues([row]);range.setWrap(true).setVerticalAlignment('top');return '39번 등록 완료';});}


// 개인 학습 진행 위치만 저장. StudyHistoryV3에는 기록하지 않습니다.
const STUDY_PLAN_PREFIX_='YEOLGONG_PLAN_V2_';
function loadStudyPlan_(){try{const props=PropertiesService.getUserProperties(),meta=JSON.parse(props.getProperty(STUDY_PLAN_PREFIX_+'META')||'null');if(!meta||!['A','B'].includes(meta.slot)||!Number.isInteger(meta.count)||meta.count<1||meta.count>28)return null;let encoded='';for(let i=0;i<meta.count;i++){const part=props.getProperty(STUDY_PLAN_PREFIX_+meta.slot+'_'+i);if(!part)return null;encoded+=part;}const bytes=Utilities.base64Decode(encoded);return JSON.parse(Utilities.ungzip(Utilities.newBlob(bytes)).getDataAsString('UTF-8'));}catch(e){return null;}}
function saveStudyPlan(plan){return lock_(()=>{if(!plan||plan.version!==2||!Number.isFinite(plan.savedAt)||!Array.isArray(plan.pool)||!plan.sessions?.[plan.study])throw Error('학습 위치 형식 오류');const props=PropertiesService.getUserProperties(),meta=JSON.parse(props.getProperty(STUDY_PLAN_PREFIX_+'META')||'null');if(meta&&meta.savedAt>plan.savedAt)return {savedAt:meta.savedAt};const encoded=Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(plan),'application/json')).getBytes());const parts=encoded.match(/.{1,8000}/g)||[];if(!parts.length||parts.length>28)throw Error('학습 위치 저장 용량 초과');const slot=meta?.slot==='A'?'B':'A',values={};parts.forEach((x,i)=>values[STUDY_PLAN_PREFIX_+slot+'_'+i]=x);props.setProperties(values);props.setProperty(STUDY_PLAN_PREFIX_+'META',JSON.stringify({slot,count:parts.length,savedAt:plan.savedAt}));if(meta&&meta.slot!==slot)for(let i=0;i<meta.count;i++)props.deleteProperty(STUDY_PLAN_PREFIX_+meta.slot+'_'+i);return {savedAt:plan.savedAt};});}



// 개인용 목표학습 동기화. 동일한 DB를 사용하는 개인용 배포 전용입니다.
// 기존 Questions / StudyHistoryV3 / UserProperties는 변경하지 않습니다.
// 다섯 시트에 JSON을 분할 저장하고 GoalSettings의 커밋 셀만 마지막에 갱신합니다.
const GOAL_SYNC_NAMES_=['GoalSettings','GoalSchedule','GoalHistory','ReviewSchedule','GoalProgress'];
const GOAL_SYNC_SCHEMA_=1;
function goalSheets_(ss,create){
  return GOAL_SYNC_NAMES_.map(name=>{
    let sh=ss.getSheetByName(name); const header=['YEOLGONG_GOAL_SYNC_V1','slot_A','slot_B'];
    if(!sh&&create){sh=ss.insertSheet(name);sh.getRange(1,1,1,3).setValues([header]);sh.setFrozenRows(1);sh.getRange(1,1,1,3).setFontWeight('bold');}
    if(sh&&JSON.stringify(sh.getRange(1,1,1,3).getValues()[0])!==JSON.stringify(header))throw Error(name+' 시트의 기존 데이터와 충돌합니다. 관리자 확인 필요');
    return sh;
  });
}
function goalManifest_(sh){if(!sh)return null;const v=sh.getRange(2,1).getValue();if(!v)return null;const m=JSON.parse(String(v));if(m.schema!==GOAL_SYNC_SCHEMA_||!Number.isSafeInteger(m.rev)||m.rev<1||!Array.isArray(m.slots)||m.slots.length!==5||m.slots.some(x=>x!==2&&x!==3))throw Error('목표학습 저장 인덱스 오류');return m;}
function goalReadSlot_(sh,col){if(!sh)throw Error('목표학습 저장 시트 없음');const n=Number(sh.getRange(3,col).getValue());if(!Number.isInteger(n)||n<1||n>300)throw Error('목표학습 저장 조각 오류');return sh.getRange(4,col,n,1).getValues().map(r=>{const s=String(r[0]);if(!s.startsWith('J:'))throw Error('목표학습 데이터 손상');return s.slice(2);}).join('');}
function goalWriteSlot_(sh,col,s){const chunks=[];for(let i=0;i<s.length;){let end=Math.min(s.length,i+30000);if(end<s.length&&/[\uD800-\uDBFF]/.test(s[end-1]))end--;chunks.push(['J:'+s.slice(i,end)]);i=end;}if(!chunks.length||chunks.length>300)throw Error('목표학습 데이터 용량 초과');const need=3+chunks.length;if(sh.getMaxRows()<need)sh.insertRowsAfter(sh.getMaxRows(),need-sh.getMaxRows());sh.getRange(3,col,chunks.length+1,1).setValues([[chunks.length],...chunks]);}
function goalObject_(v){return v&&typeof v==='object'&&!Array.isArray(v);}
function goalParts_(s){
  if(!goalObject_(s)||!['free','goal'].includes(s.mode)||!goalObject_(s.records)||!goalObject_(s.completed)||!goalObject_(s.flags)||!goalObject_(s.dayModes))throw Error('목표학습 데이터 형식 오류');
  if(s.plan!==null&&(!goalObject_(s.plan)||!goalObject_(s.plan.config)||!Array.isArray(s.plan.ids)||!Array.isArray(s.plan.days)||s.plan.ids.length>20000||s.plan.days.length>3651))throw Error('목표학습 계획 형식 오류');
  if(s.session!==null&&(!goalObject_(s.session)||!Array.isArray(s.session.tasks)||!goalObject_(s.session.answers)))throw Error('목표학습 진행 위치 형식 오류');
  const history={},review={};for(const [id,r] of Object.entries(s.records)){if(!goalObject_(r))throw Error('문항 기록 형식 오류');const {stage,due,lastWrong,last,...counts}=r;history[id]=counts;review[id]={stage,due,lastWrong,last};}
  return [JSON.stringify({mode:s.mode,config:s.plan?.config||null}),JSON.stringify({ids:s.plan?.ids||[],days:s.plan?.days||[],completed:s.completed}),JSON.stringify(history),JSON.stringify({review,flags:s.flags}),JSON.stringify({session:s.session,chosen:s.chosen||null,chosenOn:s.chosenOn||null,dayModes:s.dayModes})];
}
function goalJoin_(parts){const [a,b,c,d,e]=parts.map(x=>JSON.parse(x));const records={};for(const id of new Set([...Object.keys(c),...Object.keys(d.review)]))records[id]={...c[id],...d.review[id]};return {mode:a.mode,plan:a.config?{config:a.config,ids:b.ids,days:b.days}:null,completed:b.completed,records,flags:d.flags,session:e.session,chosen:e.chosen,chosenOn:e.chosenOn,dayModes:e.dayModes};}
function goalRead_(sheets,m){return m?goalJoin_(sheets.map((sh,i)=>goalReadSlot_(sh,m.slots[i]))):null;}
function getGoalSync(){return lock_(()=>{const sheets=goalSheets_(database_(),false),m=goalManifest_(sheets[0]);return {rev:m?.rev||0,op:m?.op||null,updatedAt:m?.updatedAt||null,state:goalRead_(sheets,m)};});}
function saveGoalSync(req){return lock_(()=>{
  if(!req||!Number.isSafeInteger(req.baseRev)||req.baseRev<0||!/^[-a-zA-Z0-9_]{12,100}$/.test(String(req.op)))throw Error('동기화 요청 오류');
  let sheets=goalSheets_(database_(),false),m=goalManifest_(sheets[0]);const rev=m?.rev||0;
  if(m?.op===req.op)return {ok:true,rev,op:m.op,updatedAt:m.updatedAt};
  if(req.baseRev!==rev)return {ok:false,conflict:true,rev,op:m?.op||null,updatedAt:m?.updatedAt||null};
  const parts=goalParts_(req.state);if(parts.reduce((n,x)=>n+x.length,0)>8000000)throw Error('목표학습 데이터 용량 초과');
  sheets=goalSheets_(database_(),true);const slots=[];
  for(let i=0;i<5;i++){const prev=m?.slots[i];if(prev&&goalReadSlot_(sheets[i],prev)===parts[i]){slots.push(prev);continue;}const next=prev===2?3:2;goalWriteSlot_(sheets[i],next,parts[i]);slots.push(next);}
  SpreadsheetApp.flush();const next={schema:GOAL_SYNC_SCHEMA_,rev:rev+1,op:req.op,updatedAt:Date.now(),slots};
  sheets[0].getRange(2,1).setValue(JSON.stringify(next));SpreadsheetApp.flush();return {ok:true,rev:next.rev,op:next.op,updatedAt:next.updatedAt};
});}
// 필요할 경우 관리자가 편집기에서 직접 실행. 기존 시트는 삭제하거나 초기화하지 않습니다.
function setupGoalSync(){return lock_(()=>{const ss=database_();goalSheets_(ss,true);return ss.getUrl();});}

// V4.1.3: 화면은 아래 함수로 데이터를 JSON 문자열로 받습니다 (google.script.run이 null을 돌려주는 문제 방지). 기존 함수는 그대로 둡니다.
function getStudyDataV4(legacyIds){return JSON.stringify(getStudyData(legacyIds));}
function recordStudyV4(event){return JSON.stringify(recordStudy(event));}
function getGoalSyncV4(){return JSON.stringify(getGoalSync());}
// ═══ V4.2.0 설치형 앱(PWA·APK) 연결 API ═══════════════════════════════════
// 앱은 문제를 기기에 저장해 오프라인으로 풀고, 인터넷이 될 때 아래 doPost로 기록을 보냅니다.
// 기존 함수(getStudyData·recordStudy·saveStudyPlan·getGoalSync·saveGoalSync)는 그대로 재사용합니다.
// 웹앱 배포의 액세스 권한이 '모든 사용자'여야 앱에서 연결됩니다.
// ═══ V4.4.0 책장 · 교재 API ═══════════════════════════════════════════════
// (V4.7.0부터는 아래 '교재 폴더' 방식을 쓰세요. 이 탭 방식은 예전 교재를 위해 남겨 둡니다.)
// 열공노트 제공 교재: 문제 DB 시트의 '교재목록' 탭에 한 줄씩 등록합니다.
//   id     : 교재 고유 이름(영문·숫자·-_, 바꾸면 다른 교재로 봐요)   제목 · 설명 : 앱에 보이는 글
//   시트   : 같은 DB 파일의 탭 이름, 또는 다른 구글 시트 주소(특정 탭이면 그 탭을 연 주소)
//   공개   : N이면 앱 목록에서 숨김
// 교재 탭 양식 = 앱의 '교재 양식'(과목·문제·보기1~5·정답·해설·해설1~5(선지별)·연도·회차·번호·대분류·중분류·유형, 영문 열 이름도 가능).
// 교재 탭을 고치면 앱에서 '업데이트' 버튼이 뜹니다 (내용으로 버전을 계산).
// 기본 교재(Questions 시트)는 지금처럼 getStudyData로 내려가고 기록도 StudyHistoryV3에 쌓입니다.
// 다른 교재의 학습 기록은 앱 기기에 저장됩니다 (구글 로그인 단계에서 사용자 드라이브로 옮길 예정).
const CATALOG_SHEET_ = '교재목록';
const BUILTIN_BOOK_ = { id: 'ygn-bank', builtin: true, title: '손해사정사 1차 기출문제집', desc: '기출 문제 · 해설 · 유형 분류' };
// 옛 방식(V4.4.0): '교재목록' 탭이 있으면 그 줄도 계속 읽습니다. 탭이 없으면 만들지 않아요.
function catalogRows_() {
  const sh = database_().getSheetByName(CATALOG_SHEET_); if (!sh) return [];
  const v = sh.getDataRange().getDisplayValues();
  const h = v[0].map(x => String(x).trim()), ix = k => h.indexOf(k);
  return v.slice(1).map(r => ({ id: String(r[ix('id')] || '').trim(), title: String(r[ix('제목')] || '').trim(), desc: String(r[ix('설명')] || '').trim(), sheet: String(r[ix('시트')] || '').trim(), open: String(r[ix('공개')] || '').trim().toUpperCase() !== 'N' }))
    .filter(b => /^[\w-]{1,40}$/.test(b.id) && b.sheet && b.open);
}
// 'https://docs.google.com/spreadsheets/d/ID/edit#gid=123' → 시트 탭. 탭 이름만 있으면 DB 파일의 탭.
function openTab_(ref, ss) {
  const m = String(ref).match(/\/d\/([\w-]{20,})/) || String(ref).trim().match(/^([\w-]{25,})$/);
  if (!m) { const t = (ss || database_()).getSheetByName(String(ref).trim()); if (!t) throw Error('시트 탭을 찾을 수 없어요: ' + ref); return t; }
  let file;
  try { file = SpreadsheetApp.openById(m[1]); } catch (e) { throw Error('이 시트를 열 수 없어요. 내 드라이브의 시트이거나 "링크가 있는 모든 사용자"로 공유된 시트인지 확인해 주세요.'); }
  const gid = (String(ref).match(/[#&?]gid=(\d+)/) || [])[1];
  return (gid && file.getSheets().find(s => String(s.getSheetId()) === gid)) || file.getSheets()[0];
}
function tabRows_(sh) {
  const n = sh.getLastRow(), c = sh.getLastColumn();
  if (n < 2 || !c) throw Error('시트에 문제가 없어요: ' + sh.getName());
  if (n > 5001) throw Error('한 번에 5,000문제까지 가져올 수 있어요. 시트를 나눠 주세요.');
  return sh.getRange(1, 1, n, c).getDisplayValues().filter((r, i) => i === 0 || r.some(x => String(x).trim()));
}
function rowsVersion_(rows) { return questionsVersion_(rows); }

// ═══ V4.7.0 교재 폴더 ═══════════════════════════════════════════════════
// 드라이브의 '열공노트 교재' 폴더에 교재(구글 시트, 교재 양식)를 넣으면 앱의 '열공노트 교재 받기'에 자동으로 나와요.
//   ① 폴더로 묶기:   열공노트 교재/보험업법 요약/ (시트 + 표지 이미지)   → 교재 이름 = 폴더 이름
//      폴더 안 표지: 시트와 같은 이름의 이미지 > '표지'·'cover' 이름 이미지 > 이미지가 하나뿐이면 그것
//      폴더 안에 시트가 여러 개면 시트마다 교재 하나 (이름 = 시트 이름)
//   ② 안 묶기:       열공노트 교재/보험업법 요약 (시트) + 보험업법 요약.jpg   → 같은 이름 이미지가 표지
//   이름이 '_'로 시작하는 시트·폴더는 숨김.  이름 앞 '01_', '2. ' 같은 번호는 순서용 (앱에는 안 보임).
//   요약: 교재 시트의 두 번째 탭('교재정보')에 적어요.  A열 '요약' | B열 내용  (A열 '제목' 행이 있으면 앱에 보일 이름도 바꿀 수 있어요)
//         두 번째 탭에 항목 이름 없이 글만 적어도 그 글을 요약으로 써요.  첫 번째 탭 = 문제.
//   표지가 없으면 앱이 제목으로 표지를 만들어요.
// 폴더 위치: 스크립트 속성 BOOKS_FOLDER_ID (없으면 내 드라이브의 '열공노트 교재' 폴더). setupBooksFolder()를 한 번 실행하면 만들어 줘요.
// 시트나 표지를 바꾸면(수정 시각이 바뀌면) 앱에 '업데이트' 버튼이 떠요.
const BOOKS_FOLDER_NAME_ = '열공노트 교재';
const COVER_WORDS_ = ['표지', 'cover'];
function booksFolder_() {
  const id = String(PropertiesService.getScriptProperties().getProperty('BOOKS_FOLDER_ID') || '').trim();
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { throw Error('교재 폴더를 열 수 없어요 (BOOKS_FOLDER_ID ' + id + ')'); } }
  const it = DriveApp.getRootFolder().getFoldersByName(BOOKS_FOLDER_NAME_);
  return it.hasNext() ? it.next() : null;
}
// 편집기에서 한 번 실행: 교재 폴더를 만들고(이미 있으면 그대로) 주소를 로그에 보여 줍니다. 드라이브 권한 승인도 이때 해요.
function setupBooksFolder() {
  let f = booksFolder_();
  if (!f) f = DriveApp.createFolder(BOOKS_FOLDER_NAME_);
  PropertiesService.getScriptProperties().setProperty('BOOKS_FOLDER_ID', f.getId());
  console.log('교재 폴더: ' + f.getUrl());
  return f.getUrl();
}
const bookBase_ = n => String(n).replace(/\.[a-z0-9]{2,5}$/i, '').trim().toLowerCase();
const bookTitle_ = n => String(n).replace(/^\d{1,3}\s*[._)\]-]\s*/, '').trim() || String(n);
const hiddenName_ = n => /^_/.test(String(n).trim());
// ── V4.14.4 엑셀(.xlsx) 교재: 구글 시트로 바꾸지 않아도 교재 폴더에 그대로 넣으면 읽어요 ──
// 엑셀 파일을 풀어(xlsx = zip) 탭 이름·칸 글자만 읽고, 구글 시트와 같은 모양(getSheets/getRange…)으로 돌려줘요.
const XLSX_MIME_ = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const isXlsx_ = f => f.getMimeType() === XLSX_MIME_ || /\.xlsx$/i.test(f.getName());
function openBook_(file) { return isXlsx_(file) ? xlsxBook_(file.getBlob()) : SpreadsheetApp.openById(file.getId()); }
const XML_ENT_ = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const xmlText_ = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (e in XML_ENT_ ? XML_ENT_[e] : m));
const xmlAttr_ = (tag, name) => { const m = new RegExp('\\s' + name + '="([^"]*)"').exec(tag); return m ? xmlText_(m[1]) : ''; };
// <t> 글자만 이어 붙여요 (읽는 법 표시 rPh는 빼고)
const xmlTs_ = x => { let o = ''; String(x || '').replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, (m, t) => { o += xmlText_(t); return m; }); return o; };
const colIndex_ = ref => { let n = 0; for (const ch of String(ref).replace(/\d+$/, '').toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const cellText_ = (type, v) => {
  if (type === 'b') return v === '1' ? 'TRUE' : 'FALSE';
  if (type === 'str' || type === 'e' || type === 's') return v;
  if (v === '' || isNaN(Number(v))) return v;
  const n = Number(v); return Number.isInteger(n) ? String(n) : String(Number(n.toPrecision(12)));
};
function xlsxBook_(blob) {
  const files = {};
  Utilities.unzip(blob.setContentType('application/zip')).forEach(b => { files[String(b.getName()).replace(/^\//, '')] = b; });
  const text = name => files[name] ? files[name].getDataAsString('UTF-8') : '';
  if (!files['xl/workbook.xml']) throw Error('엑셀(.xlsx) 파일을 읽을 수 없어요');
  const shared = []; text('xl/sharedStrings.xml').replace(/<si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/si>)/g, (m, x) => { shared.push(xmlTs_(x)); return m; });
  const rels = {}; text('xl/_rels/workbook.xml.rels').replace(/<Relationship\b[^>]*>/g, m => { const t = xmlAttr_(m, 'Target').replace(/^\//, ''); rels[xmlAttr_(m, 'Id')] = /^xl\//.test(t) ? t : 'xl/' + t; return m; });
  const tabs = []; text('xl/workbook.xml').replace(/<sheet\b[^>]*>/g, m => { tabs.push({ name: xmlAttr_(m, 'name'), path: rels[xmlAttr_(m, 'r:id')] }); return m; });
  return { getSheets: () => tabs.map(t => xlsxTab_(t.name, text(t.path), shared)) };
}
function xlsxTab_(name, xml, shared) {
  const grid = []; let width = 0, rowNo = 0;
  xml.replace(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g, (m, attrs, inner) => {
    rowNo = Number(xmlAttr_(' ' + attrs, 'r')) || rowNo + 1;
    const row = []; let col = -1;
    String(inner || '').replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (m2, a, body) => {
      const ref = xmlAttr_(' ' + a, 'r'); col = ref ? colIndex_(ref) : col + 1;
      const type = xmlAttr_(' ' + a, 't'), vm = /<v>([\s\S]*?)<\/v>/.exec(body || ''), v = vm ? xmlText_(vm[1]) : '';
      const val = type === 'inlineStr' ? xmlTs_(body) : type === 's' ? (shared[Number(v)] || '') : cellText_(type, v);
      if (val !== '') { row[col] = val; width = Math.max(width, col + 1); }
      return m2;
    });
    if (row.length) grid[rowNo - 1] = row;
    return m;
  });
  const last = grid.length;
  return {
    getName: () => name, getLastRow: () => last, getLastColumn: () => last ? width : 0,
    getRange: (r, c, nr, nc) => ({ getDisplayValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const row = grid[r - 1 + i]; const x = row && row[c - 1 + j]; return x === undefined ? '' : String(x); })) })
  };
}
function folderItems_(folder) {
  const sheets = [], images = [], folders = [];
  for (const it = folder.getFiles(); it.hasNext();) {
    const f = it.next(); if (hiddenName_(f.getName())) continue;
    const t = f.getMimeType();
    if (t === MimeType.GOOGLE_SHEETS || isXlsx_(f)) sheets.push(f); else if (/^image\//.test(t)) images.push(f);
  }
  // 같은 이름의 구글 시트와 엑셀 파일이 같이 있으면 구글 시트만 (변환해 둔 경우 두 번 안 나오게)
  const gs = new Set(sheets.filter(f => !isXlsx_(f)).map(f => bookBase_(f.getName())));
  for (let i = sheets.length - 1; i >= 0; i--) if (isXlsx_(sheets[i]) && gs.has(bookBase_(sheets[i].getName()))) sheets.splice(i, 1);
  for (const it = folder.getFolders(); it.hasNext();) { const d = it.next(); if (!hiddenName_(d.getName())) folders.push(d); }
  const byName = (a, b) => a.getName().localeCompare(b.getName(), 'ko', { numeric: true });
  return { sheets: sheets.sort(byName), images, folders: folders.sort(byName) };
}
// 교재 폴더를 훑어 교재 목록을 만듭니다: [{ id, file, title, desc, cover, order }]
function folderBooks_() {
  const root = booksFolder_(); if (!root) return [];
  const out = [], same = (imgs, f) => imgs.find(x => bookBase_(x.getName()) === bookBase_(f.getName()));
  const top = folderItems_(root);
  const add = (file, name, cover, order) => out.push({ id: 'ygn-f-' + file.getId(), file, title: bookTitle_(name), cover: cover || null, order });
  top.sheets.forEach(f => add(f, f.getName(), same(top.images, f), f.getName()));
  for (const d of top.folders) {
    const s = folderItems_(d);
    const named = s.images.find(x => COVER_WORDS_.includes(bookBase_(x.getName()))) || s.images.find(x => bookBase_(x.getName()) === bookBase_(d.getName()));
    const shared = named || (s.images.length === 1 ? s.images[0] : null);
    if (s.sheets.length === 1) add(s.sheets[0], d.getName(), same(s.images, s.sheets[0]) || shared, d.getName());
    else s.sheets.forEach(f => add(f, f.getName(), same(s.images, f) || shared, d.getName() + '/' + f.getName()));
  }
  return out.sort((a, b) => a.order.localeCompare(b.order, 'ko', { numeric: true }));
}
// 수정 시각으로 버전을 만듭니다 (시트를 열지 않아 빠름). 표지가 바뀌어도 업데이트로 봐요.
function folderBookVer_(b) { return b.file.getLastUpdated().getTime().toString(36) + (b.cover ? '.' + b.cover.getId().slice(-6) + b.cover.getLastUpdated().getTime().toString(36) : ''); }
function cached_(key, make) {
  const c = CacheService.getScriptCache(), hit = c.get(key); if (hit !== null) return hit;
  const v = make(); if (v !== null && v !== undefined && String(v).length < 95000) try { c.put(key, String(v), 21600); } catch (e) {}
  return v;
}
// 표지 이미지 → 작은 이미지(data URL). 사용자는 드라이브 권한 없이 서버가 보내 주는 이미지를 받아요.
function coverData_(file) {
  if (!file) return '';
  return cached_('cv:' + file.getId() + ':' + file.getLastUpdated().getTime(), () => {
    let blob = null;
    try {   // 드라이브 썸네일을 400px로 받기
      const tok = ScriptApp.getOAuthToken();
      const meta = JSON.parse(UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + file.getId() + '?fields=thumbnailLink', { headers: { Authorization: 'Bearer ' + tok } }).getContentText());
      if (meta.thumbnailLink) blob = UrlFetchApp.fetch(meta.thumbnailLink.replace(/=s\d+$/, '=s400'), { headers: { Authorization: 'Bearer ' + tok } }).getBlob();
    } catch (e) { console.warn('표지 썸네일: ' + (e && e.message || e)); }
    if (!blob) blob = file.getSize() <= 70000 ? file.getBlob() : file.getThumbnail();
    if (!blob) return '';
    const type = String(blob.getContentType() || 'image/jpeg');
    return 'data:' + (/^image\//.test(type) ? type : 'image/jpeg') + ';base64,' + Utilities.base64Encode(blob.getBytes());
  }) || '';
}
// V4.14 핵심정리 탭: 이름이 '핵심정리'인 탭에 유형별 정리를 적어요. 열: 순서 | 대분류 | 중분류 | 유형 | 핵심정리 (순서·대·중분류는 선택)
//   한 유형에 여러 줄을 적어도 되고, 이론학습에는 '순서' 번호 순(없으면 적힌 줄 순서)으로 나와요. 문제는 '유형' 이름으로 찾아요.
//   교재 파일(문제 탭 · 핵심정리 탭 · 교재정보 탭)과 문제은행 DB 시트(Questions 옆에 '핵심정리' 탭) 모두 같아요.
function notesTab_(ss) { return ss.getSheets().find(t => ['핵심이론', '핵심정리'].includes(String(t.getName()).trim())) || null; }  // 12/18 이름을 핵심이론으로 (예전 이름도 읽어요)
function notesRows_(ss) {
  const t = notesTab_(ss); if (!t || t.getLastRow() < 2 || !t.getLastColumn()) return [];
  return t.getRange(1, 1, Math.min(t.getLastRow(), 3001), t.getLastColumn()).getDisplayValues().filter((r, i) => i === 0 || r.some(x => String(x).trim()));
}
// 표 → [{large, middle, topic, text}] (앱의 Importer.notes와 같은 규칙)
function notesList_(rows) {
  if (!rows || rows.length < 2) return [];
  const h = rows[0].map(x => String(x).trim().toLowerCase()), f = names => h.findIndex(x => names.includes(x));
  const L = f(['대분류', 'categorylarge']), M = f(['중분류', 'categorymiddle']), T = f(['유형', '세부유형', 'topic']), X = f(['핵심이론', '핵심정리', '내용', 'summary', '정리']), O = f(['순서', '번호', 'order', 'no']);
  if (T < 0 || X < 0) return [];
  // '순서' 열(선택): 숫자 순서대로, 비어 있으면 숫자 있는 줄 뒤에 적힌 순서대로
  const num = r => { const v = parseFloat(String(O < 0 ? '' : r[O]).replace(/[^\d.]/g, '')); return isNaN(v) ? Infinity : v; };
  return rows.slice(1).map((r, i) => ({ large: L < 0 ? '' : String(r[L]).trim(), middle: M < 0 ? '' : String(r[M]).trim(), topic: String(r[T]).trim(), text: String(r[X]).trim(), o: num(r), i }))
    .filter(n => n.topic && n.text).sort((a, b) => (a.o - b.o) || (a.i - b.i));
}
function applyNotes_(qs, rows) {
  const notes = notesList_(rows); if (!notes.length) return qs;
  for (const q of qs) {
    const same = notes.map((n, i) => [n, i]).filter(([n]) => n.topic === String(q.topic || '').trim());
    // 대·중분류까지 맞는 줄을 먼저, 없으면 유형 이름만 같은 줄 (한 유형이 여러 중분류에 걸쳐 있어도 핵심정리가 다 붙게)
    const exact = same.filter(([n]) => (!n.middle || n.middle === q.categoryMiddle) && (!n.large || n.large === q.categoryLarge)), hit = exact.length ? exact : same;
    if (hit.length) { const n0 = hit[0][0]; q.typeNote = hit.map(([n]) => n.text).join('\n\n'); q.noteOrder = hit[0][1]; q.typeLarge = n0.large || q.categoryLarge; q.typeMiddle = n0.middle || q.categoryMiddle; }  // 핵심이론 탭 = 유형 목록 (탭 줄의 대·중분류로 묶어요, 12/18 결정)
  }
  return qs;
}
// 교재정보 탭: 이름이 '교재정보'인 탭 (없으면 두 번째 탭, 단 핵심정리 탭은 제외)
function infoTab_(ss) { const all = ss.getSheets(); return all.find(t => String(t.getName()).trim() === '교재정보') || (all[1] && all[1] !== notesTab_(ss) ? all[1] : null); }
// 두 번째 탭(교재정보) 읽기: { 요약, 제목 }. A열 항목 이름이 없으면 적힌 글 전체가 요약.
const INFO_KEYS_ = { 저자: 'author', 제작자: 'author', 지은이: 'author', 만든이: 'author', author: 'author', 요약: 'desc', 설명: 'desc', 소개: 'desc', summary: 'desc', 제목: 'title', title: 'title', 시험: 'exam', 시험명: 'exam', exam: 'exam', 분류: 'category', category: 'category' }; // 시험: 앱 첫 화면 '어떤 시험?'에서 이 시험을 고르면 이 교재가 자동으로 추가돼요 (여러 개는 쉼표로)
function bookInfo_(ss) {
  const tab = infoTab_(ss); if (!tab || tab.getLastRow() < 1) return {};
  const v = tab.getRange(1, 1, Math.min(tab.getLastRow(), 30), Math.min(Math.max(tab.getLastColumn(), 1), 2)).getDisplayValues(), info = {};
  for (const r of v) { const k = INFO_KEYS_[String(r[0]).trim().toLowerCase()] || INFO_KEYS_[String(r[0]).trim()]; if (k && String(r[1] || '').trim()) info[k] = String(r[1]).trim(); }
  if (!Object.keys(info).length) { const t = v.map(r => String(r[0]).trim()).filter(Boolean).filter(x => x !== '항목').join('\n'); if (t) info.desc = t; }
  if (info.desc) { info.full = info.desc.slice(0, 5000); info.desc = info.desc.slice(0, 500); }
  return info;
}
// 문제 수 + 교재정보 (시트를 열어야 해서 느려요) → 스크립트 속성에 파일 수정 시각과 함께 계속 저장 (V4.14.16: 6시간 캐시가 지나면 교재 수만큼 다시 열어 목록이 멈추던 문제)
function folderBookMeta_(b, peek) {
  const props = PropertiesService.getScriptProperties(), key = 'bm2:' + b.file.getId(), t = b.file.getLastUpdated().getTime();
  try { const v = JSON.parse(props.getProperty(key) || 'null'); if (v && v.t === t) return v.m; } catch (e) {}
  if (peek) return null;   // 시간이 모자라면 열지 않고 '준비 중'으로
  const ss = openBook_(b.file), { full, ...info } = bookInfo_(ss), m = { count: tabRows_(ss.getSheets()[0]).length - 1, ...info };
  try { props.setProperty(key, JSON.stringify({ t, m })); } catch (e) { console.warn('교재 정보 저장: ' + (e && e.message || e)); }
  return m;
}
const COVER_VER_ = b => b.cover ? b.cover.getId().slice(-6) + b.cover.getLastUpdated().getTime().toString(36) : '';
// opt.lite: 표지 이미지는 빼고 표지 버전(cv)만 (앱은 getCoversV4로 필요한 표지만 따로 받아요). 예전 앱은 opt 없이 불러 예전처럼 표지까지 받아요.
function getCatalogV4(opt) {
  opt = opt || {};
  const lite = !!opt.lite, CK = 'catalog:v3:' + (lite ? 'lite' : 'full');
  if (!opt.fresh) { const hit = CacheService.getScriptCache().get(CK); if (hit) return hit; }
  const ss = database_(), books = [BUILTIN_BOOK_], start = Date.now();
  let folder = [], pending = 0;
  try { folder = folderBooks_(); } catch (e) { console.warn('교재 폴더: ' + (e && e.message || e)); }
  for (const b of folder) {
    try {
      const m = folderBookMeta_(b, Date.now() - start > 20000);   // 20초 넘으면 남은 새 교재는 다음 요청에서
      if (!m) { pending++; books.push({ id: b.id, title: b.title, desc: '', exam: '', category: '', author: '', count: null, pending: true, ver: '', cv: COVER_VER_(b) }); continue; }
      const it = { id: b.id, title: m.title || b.title, desc: m.desc || '', exam: m.exam || '', category: m.category || '', author: m.author || '', count: m.count, ver: folderBookVer_(b) };
      if (lite) it.cv = COVER_VER_(b); else it.cover = coverData_(b.cover);
      books.push(it);
    } catch (e) { console.warn('교재 ' + b.title + ': ' + (e && e.message || e)); }
  }
  for (const b of catalogRows_()) {
    try { const rows = tabRows_(openTab_(b.sheet, ss)); books.push({ id: 'ygn-' + b.id, title: b.title || b.id, desc: b.desc, count: rows.length - 1, ver: rowsVersion_(rows) }); }
    catch (e) { console.warn('교재목록 ' + b.id + ': ' + (e && e.message || e)); }
  }
  try { const map = {}; for (const b of folder) if (b.cover) map[b.id] = b.cover.getId(); CacheService.getScriptCache().put('coverids:v1', JSON.stringify(map), 600); } catch (e) {}
  const out = JSON.stringify({ books, pending });
  if (!pending && out.length < 95000) try { CacheService.getScriptCache().put(CK, out, 600); } catch (e) {}   // 10분 동안은 폴더를 다시 훑지 않아요
  return out;
}
// 표지만 따로: ids(최대 8개) → { id: dataURL }. 한 번 만든 표지는 6시간 캐시.
function getCoversV4(ids) {
  const want = new Set((Array.isArray(ids) ? ids : []).slice(0, 8).map(String)), out = {};
  if (!want.size) return JSON.stringify(out);
  // 교재 id → 표지 파일 id 표를 10분 저장 (표지마다 폴더 전체를 다시 훑지 않게)
  const C = CacheService.getScriptCache();
  let map = JSON.parse(C.get('coverids:v1') || 'null');
  if (!map) { map = {}; for (const b of folderBooks_()) if (b.cover) map[b.id] = b.cover.getId(); try { C.put('coverids:v1', JSON.stringify(map), 600); } catch (e) {} }
  for (const id of want) {
    if (!map[id]) { out[id] = { cv: '', src: '' }; continue; }
    try { const f = DriveApp.getFileById(map[id]); out[id] = { cv: COVER_VER_({ cover: f }), src: coverData_(f) }; } catch (e) { console.warn('표지 ' + id + ': ' + (e && e.message || e)); }
  }
  return JSON.stringify(out);
}
// 교재 상세 (V4.14.17): 교재정보 전체 + 목차(대분류 › 중분류 문제 수, 유형 수). 문제 내용은 보내지 않아요 (나중에 유료 교재 미리보기용).
function getBookInfoV4(id) {
  id = String(id);
  const b = id.startsWith('ygn-f-') && folderBooks_().find(x => x.id === id);
  if (!b) return JSON.stringify({ id, toc: [], full: '' });
  return cached_('bi:' + b.file.getId() + ':' + b.file.getLastUpdated().getTime(), () => {
    const ss = openBook_(b.file), info = bookInfo_(ss), rows = tabRows_(ss.getSheets()[0]);
    const h = rows[0].map(x => String(x).trim().toLowerCase()), col = names => h.findIndex(x => names.includes(x));
    // 목차 = 대분류 › 중분류 › 소분류 › 세분류 (있는 열만, 교재마다 깊이가 달라도 돼요). 각 칸에 문제 수·유형 수
    const S = col(['과목', 'subject']), T = col(['유형', '세부유형', 'topic']);
    const lv = [['대분류', 'categorylarge'], ['중분류', 'categorymiddle'], ['소분류', 'categorysmall'], ['세분류', 'categorydetail']].map(col).filter(i => i >= 0);
    const root = { kids: new Map() }, node = (p, name) => { let n = p.kids.get(name); if (!n) { n = { name, n: 0, types: new Set(), kids: new Map() }; p.kids.set(name, n); } return n; };
    for (const r of rows.slice(1)) {
      const path = lv.map(i => String(r[i] || '').trim()); if (!path[0]) path[0] = String(S >= 0 ? r[S] : '').trim() || '기타';
      const tp = String(T >= 0 ? r[T] : '').trim(); let p = root;
      for (const name of path) { if (!name) break; p = node(p, name); p.n++; if (tp) p.types.add(tp); }
    }
    let budget = 600;   // 너무 큰 목차는 앞부분만
    const out = m => [...m.values()].filter(() => budget-- > 0).map(n => ({ name: n.name, n: n.n, types: n.types.size, kids: out(n.kids) }));
    const toc = out(root.kids);
    return JSON.stringify({ id, title: info.title || b.title, author: info.author || '', exam: info.exam || '', full: info.full || '', count: rows.length - 1, toc });
  });
}
function getBookV4(id) {
  id = String(id);
  if (id.startsWith('ygn-f-')) {   // 교재 폴더 안의 시트만 내려 줍니다 (다른 파일 id로는 못 읽어요)
    const b = folderBooks_().find(x => x.id === id);
    if (!b) throw Error('교재를 찾을 수 없어요. 교재 폴더에서 옮겨졌거나 숨겨졌을 수 있어요.');
    const ss = openBook_(b.file), info = bookInfo_(ss);
    return JSON.stringify({ id, title: info.title || b.title, desc: info.desc || '', author: info.author || '', ver: folderBookVer_(b), cover: coverData_(b.cover), rows: tabRows_(ss.getSheets()[0]), notes: notesRows_(ss) });
  }
  const b = catalogRows_().find(x => 'ygn-' + x.id === id);
  if (!b) throw Error('교재를 찾을 수 없어요: ' + id);
  const sh = openTab_(b.sheet), rows = tabRows_(sh);
  return JSON.stringify({ id: 'ygn-' + b.id, title: b.title || b.id, ver: rowsVersion_(rows), rows, notes: sh.getParent().getId() === database_().getId() ? [] : notesRows_(sh.getParent()) });
}
// 앱의 '구글 시트에서 가져오기': 서버 실행 계정이 열 수 있는 시트만 읽습니다.
function importSheetV4(url) {
  if (!/\/d\/[\w-]{20,}/.test(String(url))) throw Error('구글 시트 주소를 확인해 주세요.');
  const sh = openTab_(url), file = sh.getParent(), many = file.getSheets().length > 1;
  return JSON.stringify({ title: file.getName() + (many ? ' · ' + sh.getName() : ''), rows: tabRows_(sh), notes: notesRows_(file) });
}

/* V4.14.9 오류신고: 앱의 문제·핵심이론 오류신고를 DB 시트 '오류신고' 탭에 모아요.
   교재 → 최신순으로 정렬돼서 교재별로 보기 쉬워요. 처리상태·보상일수·처리메모 칸은 관리자가 적어요.
   신고자는 로그인 계정(이메일)만 저장하고, 로그인 안 한 사용자는 기기ID(앱이 만든 임의 값)만 남아요. */
const REPORT_TAB_ = '오류신고';
const REPORT_HEAD_ = ['접수일시', '교재', '대상', '문제ID·유형', '문제·핵심이론 앞부분', '오류 종류', '신고 내용', '신고자 계정', '기기ID', '앱 버전', '처리상태', '보상일수', '처리메모', '신고ID', '보상 지급'];
const REPORT_COL_ = n => REPORT_HEAD_.indexOf(n) + 1;
// 관리자 칸: 처리상태(접수/유효/무효/수정 완료) · 보상일수(1~7) 고르기 목록. '유효' + 보상일수를 고르면 신고자 앱이 다음에 열릴 때 쿠폰함에 이용권이 들어가요
function reportSheet_() {
  const ss = database_(); let sh = ss.getSheetByName(REPORT_TAB_);
  if (!sh) { sh = ss.insertSheet(REPORT_TAB_); sh.appendRow(REPORT_HEAD_); sh.setFrozenRows(1); sh.getRange(1, 1, 1, REPORT_HEAD_.length).setFontWeight('bold').setBackground('#E8F5EE'); }
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  if (head.length < REPORT_HEAD_.length) sh.getRange(1, 1, 1, REPORT_HEAD_.length).setValues([REPORT_HEAD_]);
  const rows = Math.max(sh.getMaxRows() - 1, 1);
  sh.getRange(2, REPORT_COL_('처리상태'), rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['접수', '유효', '무효', '수정 완료'], true).build());
  sh.getRange(2, REPORT_COL_('보상일수'), rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['1', '2', '3', '4', '5', '6', '7'], true).build());
  return sh;
}
// 신고자 앱이 부름: 내 기기ID(또는 계정)의 '유효' 신고 중 보상일수가 있고 아직 안 준 것 → 지급 표시하고 돌려줌
function claimReportRewardsV4(device, account) {
  device = String(device || '').slice(0, 40); account = String(account || '').slice(0, 100);
  if (!device && !account) return JSON.stringify({ rewards: [] });
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = database_().getSheetByName(REPORT_TAB_); if (!sh || sh.getLastRow() < 2) return JSON.stringify({ rewards: [] });
    const v = sh.getRange(2, 1, sh.getLastRow() - 1, REPORT_HEAD_.length).getValues(), c = n => REPORT_COL_(n) - 1, out = [];
    v.forEach((r, i) => {
      const days = Math.min(7, Math.max(0, Math.floor(Number(r[c('보상일수')]) || 0)));
      const mine = (device && String(r[c('기기ID')]).replace(/^'/, '') === device) || (account && String(r[c('신고자 계정')]).replace(/^'/, '') === account);
      if (!mine || String(r[c('처리상태')]).trim() !== '유효' || !days || String(r[c('보상 지급')]).trim()) return;
      sh.getRange(i + 2, REPORT_COL_('보상 지급')).setValue(new Date());
      out.push({ id: String(r[c('신고ID')]), days, book: String(r[c('교재')]), kind: String(r[c('오류 종류')]) });
    });
    return JSON.stringify({ rewards: out });
  } finally { lock.releaseLock(); }
}
function reportErrorV4(r) {
  r = r || {};
  const s = (v, n) => { const t = String(v == null ? '' : v).slice(0, n); return /^[=+\-@]/.test(t) ? "'" + t : t; };  // 수식으로 읽히지 않게
  const text = String(r.text || '').trim(); if (!text) throw Error('신고 내용을 적어 주세요.');
  const dev = String(r.device || '').slice(0, 40), cache = CacheService.getScriptCache(), ck = 'rep_' + (dev || 'anon'), n = Number(cache.get(ck) || 0);
  if (n >= 30) throw Error('신고가 너무 많아요. 한 시간 뒤에 다시 보내 주세요.');
  cache.put(ck, String(n + 1), 3600);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = reportSheet_();
    const id = String(r.id || '').slice(0, 40) || 'R' + Date.now();
    const ids = sh.getLastRow() > 1 ? sh.getRange(2, REPORT_COL_('신고ID'), sh.getLastRow() - 1, 1).getValues().map(x => String(x[0])) : [];
    if (ids.includes(id)) return JSON.stringify({ ok: true, id, dup: true });   // 다시 보내기로 같은 신고가 두 번 쌓이지 않게
    sh.appendRow([new Date(), s(r.book, 100) || '(교재 모름)', r.target === 'note' ? '핵심이론' : '문제', s(r.ref, 200), s(r.snippet, 200), s(r.kind, 30), s(text, 2000), s(r.account, 100) || '(로그인 안 함)', s(dev, 40), s(r.app, 20), '접수', '', '', id, '']);
    const last = sh.getLastRow(); if (last > 2) sh.getRange(2, 1, last - 1, REPORT_HEAD_.length).sort([{ column: 2, ascending: true }, { column: 1, ascending: false }]);
    return JSON.stringify({ ok: true, id });
  } finally { lock.releaseLock(); }
}

const APP_API_ = {
  // 문제 버전(qver)이 같으면 문제 목록은 빼고 보냅니다(데이터 절약).
  getStudyDataApp(legacyIds, qver) {
    const d = getStudyData(legacyIds), ver = questionsVersion_(d.questions);
    return JSON.stringify({ qver: ver, questions: ver === qver ? null : d.questions, history: d.history, plan: d.plan });
  },
  // 오프라인 동안 쌓인 기록을 한 번에 저장. 같은 eventId는 시트에 한 번만 기록됩니다.
  recordStudyBatch(events) {
    if (!Array.isArray(events) || events.length > 200) throw Error('기록 묶음 형식 오류');
    const rejected = [];
    for (const ev of events) { try { recordStudy(ev); } catch (e) { rejected.push({ eventId: ev && ev.eventId, error: String(e && e.message || e) }); } }
    return JSON.stringify({ history: summarize_(historySheet_(database_()).getDataRange().getValues().slice(1)), rejected });
  },
  getQuestionsApp() { const q = getQuestions(); return JSON.stringify({ qver: questionsVersion_(q), questions: q }); },
  // V4.5.0 공개: 문제만 (qver가 같으면 문제 목록은 빼고 보냄). 기록은 각 사용자 드라이브에 저장돼요.
  getQuestionsPublic(qver) { const q = getQuestions(), ver = questionsVersion_(q); return JSON.stringify({ qver: ver, questions: ver === qver ? null : q }); },
  saveStudyPlan(plan) { return saveStudyPlan(plan); },
  getGoalSyncV4() { return getGoalSyncV4(); },
  saveGoalSync(req) { return saveGoalSync(req); },
  getCatalogV4(opt) { return getCatalogV4(opt); },
  getCoversV4(ids) { return getCoversV4(ids); },
  getBookInfoV4(id) { return getBookInfoV4(id); },
  getBookV4(id) { return getBookV4(id); },
  importSheetV4(url) { return importSheetV4(url); },
  reportErrorV4(r) { return reportErrorV4(r); },
  claimReportRewardsV4(device, account) { return claimReportRewardsV4(device, account); }
};
function questionsVersion_(q) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(q), Utilities.Charset.UTF_8)).replace(/=+$/, ''); }
const APP_PUBLIC_ = ['getQuestionsPublic', 'getCatalogV4', 'getCoversV4', 'getBookInfoV4', 'getBookV4', 'reportErrorV4', 'claimReportRewardsV4'];   // 관리자 키 없이 누구나 부를 수 있는 읽기 전용 함수
function appJson_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!Object.prototype.hasOwnProperty.call(APP_API_, req.fn)) throw Error('알 수 없는 요청: ' + req.fn);
    if (!APP_PUBLIC_.includes(req.fn) && !ownerOk_(req.key)) throw Error('관리자 키가 맞지 않아요. 앱의 서버 연결 설정에서 관리자 키를 확인해 주세요.');
    return appJson_({ ok: true, result: APP_API_[req.fn](...(Array.isArray(req.args) ? req.args : [])) });
  } catch (err) { return appJson_({ ok: false, error: String(err && err.message || err) }); }
}
const APP_HTML_ = __APP_HTML__;
