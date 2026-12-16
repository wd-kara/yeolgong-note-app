# 열공노트 안드로이드 앱 (APK)

`main`에 올리면 GitHub가 자동으로 APK를 만들어 **Releases**에 올립니다.

## 폴더
- `web/` : 앱 화면 파일 (열공노트-app 폴더 그대로). **새 버전은 여기만 바꾸면 됩니다.**
- `native/native.js` : APK 전용 처리 (파일 저장 → 공유 창, 뒤로가기, 서비스워커 끄기)
- `tools/sync-web.mjs` : `web/` → `www/` (글꼴·엑셀 도구를 앱 안에 넣고 CDN 주소 교체)
- `android/` : 안드로이드 프로젝트 (Capacitor 9)
- `signing/yeolgong-release.jks` : 서명 열쇠. **바꾸거나 지우면 기존 앱 위에 덮어 설치가 안 됩니다** (지우고 다시 설치 → 휴대폰 기록 삭제).

## 새 버전 내는 법
1. 새 `열공노트-app` 폴더 내용을 `web/`에 덮어쓰기 (`.well-known`, `_headers`, `vercel.json`은 필요 없음)
2. `package.json`의 `version` 올리기 (예: 4.5.0)
3. `main`에 올리기 → 몇 분 뒤 Releases에 `yeolgong-note-4.5.0-bN.apk`
4. 휴대폰에서 받아 설치 (기존 앱 위에 덮어 설치, 기록 유지)

## 문제 데이터 넣기 (선택)
`web/data/questions.json`에 웹앱 `…/exec?export=questions` 결과를 넣으면 처음 설치하자마자 인터넷 없이도 문제가 보입니다. 비워 두면 앱에서 서버 연결 후 한 번 내려받습니다.
