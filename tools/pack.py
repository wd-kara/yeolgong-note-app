"""열공노트 서버·앱 함께 만들기
server/Code.gs (서버 코드, 화면 자리는 __APP_HTML__) + server/app/ (화면 소스 → build-app.py → server/app.html)
 → dist/열공노트_문제은행_통합_Code.gs (Apps Script에 붙여 넣는 파일)
 → web/index.html (앱 화면: 설치용 태그·config.js·bridge.js 끼움)
사용: python3 tools/pack.py"""
import json, os, subprocess, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(root, *a)
subprocess.run([sys.executable, P('tools', 'build-app.py')], check=True)  # server/app/ → server/app.html
code = open(P('server', 'Code.gs'), encoding='utf-8').read()
app = open(P('server', 'app.html'), encoding='utf-8').read()
assert code.count('__APP_HTML__') == 1
os.makedirs(P('dist'), exist_ok=True)
open(P('dist', '열공노트_문제은행_통합_Code.gs'), 'w', encoding='utf-8').write(code.replace('__APP_HTML__', json.dumps(app, ensure_ascii=False)))
HEAD = '''<meta name="theme-color" content="#F6F7F9">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="열공노트">'''
html = app.replace('<base target="_top">\n', '', 1)
assert html.count('<meta charset="utf-8">') == 1 and html.count('<script>') == 1
html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + HEAD, 1)
html = html.replace('<script>', '<script src="config.js"></script>\n<script src="cloud.js"></script>\n<script src="bridge.js"></script>\n<script>', 1)
open(P('web', 'index.html'), 'w', encoding='utf-8').write(html)
print('Code.gs', len(code), '· index.html', len(html))
