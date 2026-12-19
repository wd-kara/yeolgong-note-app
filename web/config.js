/* ════════════════════════════════════════════════════════════
   열공노트 앱 설정
   execUrl: 비워 두는 것을 추천해요. 앱을 처음 열 때 화면 위
   "서버 연결 설정"에서 웹앱 URL(…/exec)을 넣으면 그 기기에만 저장돼요.
   (여기에 적으면 사이트 주소를 아는 누구나 볼 수 있어요.)
   ════════════════════════════════════════════════════════════ */
window.YG_CONFIG = {
  execUrl: '',
  // 공개 문제 서버(관리자 Apps Script 웹앱 …/exec). 앱(APK)은 여기서 문제·열공노트 교재를 읽기만 하고,
  // 기록은 각 사용자 구글 드라이브에 저장합니다. (Code.gs V4.5.0 이상: 쓰기는 관리자 키 필요)
  // 앱 다운로드 주소(플레이스토어 등). 넣으면 친구 초대 문구에 '앱 받기' 링크가 붙어요.
  appUrl: '',
  // PC(웹) 구글 로그인: Google Cloud [사용자 인증 정보]의 '웹 애플리케이션' OAuth 클라이언트 ID.
  // 비워 두면 PC 웹은 지금처럼 로그인 없이(또는 관리자 서버로) 동작해요. 앱(APK)은 이 값과 상관없어요.
  webClientId: '',
  publicUrl: 'https://script.google.com/macros/s/AKfycbymBJAsR6DclwqK8XhiQ_a8Rx2OXf4pDX466uWY_xqh-l3sAsYo5fGaQGnQ384NGX-B/exec',
  bundle: 'data/questions.json',  // 앱에 함께 넣는 문제 파일(선택)
  timeoutMs: 45000,               // 서버 응답 대기 시간(ms)
  batch: 100                      // 기록을 한 번에 보내는 최대 개수
};
