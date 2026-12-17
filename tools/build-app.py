"""화면 소스(server/app/) → server/app.html 한 파일로 합치기
- server/app/shell.html : 바깥 HTML (/*@CSS@*/, /*@JS@*/ 자리에 끼워 넣어요)
- server/app/css/*.css  : 이름 순서대로
- server/app/js/*.js    : 이름 순서대로 (앞 번호 = 불러오는 순서). 모두 한 함수 안에서 돌아서 서로 이름으로 불러요
사용: python3 tools/build-app.py  (pack.py가 먼저 불러요)"""
import os, glob
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = lambda *a: os.path.join(root, 'server', 'app', *a)
read = lambda p: open(p, encoding='utf-8').read()
shell = read(A('shell.html'))
css = ''.join(read(p) for p in sorted(glob.glob(A('css', '*.css'))))
js = "'use strict';\n" + '\n'.join(f'/* ━━ {os.path.basename(p)} ━━ */\n' + read(p) for p in sorted(glob.glob(A('js', '*.js'))))
assert shell.count('/*@CSS@*/') == 1 and shell.count('/*@JS@*/') == 1
out = shell.replace('/*@CSS@*/\n', css).replace('/*@JS@*/\n', js)
open(os.path.join(root, 'server', 'app.html'), 'w', encoding='utf-8').write(out)
print('app.html', len(out))
