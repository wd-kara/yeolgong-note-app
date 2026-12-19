// 가짜 Apps Script (시험용): DriveApp · SpreadsheetApp · CacheService · UrlFetchApp 등 Code.gs가 쓰는 만큼만
const SHEET = 'application/vnd.google-apps.spreadsheet';
const DB_ID = '1TkfD_RERFytKdfoMUgkp2_j3Soei0hxVbKpHSjQAoQ0';
let clock = 1000000;
const items = {};   // id -> { id, name, mime, desc, parent, updated, rows?, folder? }
const ROWS = [['과목', '문제', '보기1', '보기2', '보기3', '보기4', '정답'], ['보험업법', '문1', '가', '나', '다', '라', '1'], ['보험업법', '문2', '가', '나', '다', '라', '2']];
const mk = (id, name, parent, o = {}) => (items[id] = { id, name, parent, desc: '', updated: clock++, mime: 'image/jpeg', ...o });
const folder = (id, name, parent, desc = '') => mk(id, name, parent, { folder: true, desc });
const sheet = (id, name, parent, info) => mk(id, name, parent, { mime: SHEET, rows: ROWS, info });
folder('root', '내 드라이브', null);
folder('fld-books', '열공노트 교재', 'root');
sheet('sh-bu', '보험업법 요약', 'fld-books', [['항목', '내용'], ['요약', '요약 설명']]); mk('img-bu', '보험업법 요약.jpg', 'fld-books');
sheet('sh-hide', '_숨김 교재', 'fld-books');
sheet('sh-min', '민법 기초', 'fld-books', [['제목', '민법 기초 (개정판)']]);
mk('img-x', '아무 사진.png', 'fld-books', { mime: 'image/png' });
folder('fld-gi', '01_기출 10문항', 'fld-books'); sheet('sh-gi', '기출문제', 'fld-gi', [['기출 모음']]); mk('img-gi', '표지.png', 'fld-gi', { mime: 'image/png' });
folder('fld-mo', '모의고사 세트', 'fld-books'); sheet('sh-1', '1회', 'fld-mo'); sheet('sh-2', '2회', 'fld-mo'); mk('img-1', '1회.jpg', 'fld-mo'); mk('img-cv', 'cover.jpg', 'fld-mo');
folder('fld-prep', '_준비중', 'fld-books'); sheet('sh-p', '비밀', 'fld-prep');
mk(DB_ID, 'DB', 'root', { mime: SHEET, rows: [['id']], tabs: { '교재목록': [['id', '제목', '설명', '시트', '공개'], ['old', '옛 탭 교재', '', 'oldtab', ''], ['hid', '숨김', '', 'oldtab', 'N']], oldtab: ROWS } });
const iter = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
const kids = id => Object.values(items).filter(x => x.parent === id);
const fileObj = x => ({ getId: () => x.id, getName: () => x.name, getMimeType: () => x.mime, getDescription: () => x.desc || null, getLastUpdated: () => new Date(x.updated), getSize: () => 500000,
  getBlob: () => blob('full:' + x.id), getThumbnail: () => blob('thumb:' + x.id) });
const folderObj = x => ({ getId: () => x.id, getName: () => x.name, getDescription: () => x.desc || null, getUrl: () => 'https://drive/' + x.id,
  getFiles: () => iter(kids(x.id).filter(k => !k.folder).map(fileObj)), getFolders: () => iter(kids(x.id).filter(k => k.folder).map(folderObj)), getFoldersByName: n => iter(kids(x.id).filter(k => k.folder && k.name === n).map(folderObj)) });
const blob = s => ({ getContentType: () => /png/.test(s) ? 'image/png' : 'image/jpeg', getBytes: () => [...Buffer.from(s)] });
const tab = (name, rows, parent) => ({ getName: () => name, getSheetId: () => 0, getParent: () => parent, getLastRow: () => rows.length, getLastColumn: () => rows[0].length,
  getRange: (r, c, n, m) => ({ getDisplayValues: () => rows.slice(r - 1, r - 1 + n).map(x => x.slice(c - 1, c - 1 + m)) }), getDataRange: () => ({ getDisplayValues: () => rows }) });
const ssObj = x => { const p = { getName: () => x.name, getSheets: () => [tab('시트1', x.rows, p), ...(x.info ? [tab('교재정보', x.info, p)] : [])], getSheetByName: n => x.tabs && x.tabs[n] ? tab(n, x.tabs[n], p) : null }; return p; };
const props = {}, cache = {};
const fetches = [];
const G = {
  MimeType: { GOOGLE_SHEETS: SHEET },
  DriveApp: { getFileById: id => { if (!items[id]) throw Error('nf'); return fileObj(items[id]); }, getFolderById: id => { if (!items[id] || !items[id].folder) throw Error('nf'); return folderObj(items[id]); }, getRootFolder: () => folderObj(items.root), createFolder: n => folderObj(folder('new' + clock, n, 'root')) },
  SpreadsheetApp: { openById: id => { const x = items[id]; if (!x || x.mime !== SHEET) throw Error('no access'); return ssObj(x); }, flush() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; } }) },
  ScriptApp: { getOAuthToken: () => 'tok' },
  UrlFetchApp: { fetch(u, o) {
    fetches.push(u); if (!/Bearer tok/.test(o.headers.Authorization)) throw Error('no auth');
    let m = u.match(/files\/([^?]+)\?fields=thumbnailLink/); if (m) return { getContentText: () => JSON.stringify({ thumbnailLink: 'https://lh3.googleusercontent.com/' + m[1] + '=s220' }) };
    m = u.match(/googleusercontent\.com\/(.+)=s(\d+)$/); if (m) return { getBlob: () => blob('thumb' + m[2] + ':' + m[1]) };
    throw Error('fetch ' + u); } },
  Utilities: { base64Encode: b => Buffer.from(b).toString('base64'), base64EncodeWebSafe: b => Buffer.from(b).toString('base64url'), computeDigest: (a, s) => [...require('crypto').createHash('md5').update(String(s)).digest()], DigestAlgorithm: { MD5: 'md5' }, Charset: { UTF_8: 'utf8' } },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, ContentService: {}, HtmlService: {}, Logger: { log() {} }
};
module.exports = {
  DB_ID, fetches,
  load(code) { return new Function(...Object.keys(G), code + '\nreturn { getCatalogV4, getCoversV4, getBookInfoV4, getBookV4, folderBooks_, setupBooksFolder };')(...Object.values(G)); },
  touch(id) { items[id].updated = clock++; },
  decode: d => Buffer.from(String(d).split(',')[1] || '', 'base64').toString()
};
