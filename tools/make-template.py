"""교재 양식(엑셀·CSV) 만들기: python3 tools/make-template.py  → web/templates/
앱의 Importer.template()과 같은 내용 (4지선다·5지선다·주관식 예시)"""
import csv, os, openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
head = ['과목', '문제', '보기1', '보기2', '보기3', '보기4', '보기5', '정답', '해설', '해설1', '해설2', '해설3', '해설4', '해설5', '연도', '회차', '번호', '대분류', '중분류', '유형', 'id']
rows = [
 ['보험업법', '보험업법상 보험회사에 관한 설명으로 옳은 것은? (4지선다: 보기5·해설5는 비워 두기)', '첫 번째 보기', '두 번째 보기', '세 번째 보기', '네 번째 보기', '', '3', '문제 전체 해설: 정답이 ③인 이유를 적어 주세요', '①이 틀린 이유', '②가 틀린 이유', '③이 맞는 이유', '④가 틀린 이유', '', 2024, 47, 1, '보험업', '보험회사', '자본금', 'A001'],
 ['보험업법', '5지선다 예시: 옳지 않은 것은?', '보기 1', '보기 2', '보기 3', '보기 4', '보기 5', '5', '', '보기1 해설', '보기2 해설', '보기3 해설', '보기4 해설', '보기5 해설', 2024, 47, 2, '보험업', '보험회사', '', 'A002'],
 ['보험업법', '주관식 예시: 보험업법상 보험회사의 최저 자본금은? (보기 칸을 모두 비우면 주관식, 정답이 여러 개면 | 로 구분)', '', '', '', '', '', '300억원|300억', '주관식은 해설 칸만 써요', '', '', '', '', '', 2024, 47, 3, '보험업', '보험회사', '', 'A003']]
out = os.path.join(root, 'web', 'templates')
wb = openpyxl.Workbook(); ws = wb.active; ws.title = '교재'
ws.append(head)
for r in rows: ws.append(r)
for c in ws[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='2F5BEA')
for col, w in zip('ABCDEFGHIJKLMNOPQRSTU', [12, 60, 22, 22, 22, 22, 22, 14, 40, 30, 30, 30, 30, 30, 8, 8, 8, 12, 12, 12, 10]): ws.column_dimensions[col].width = w
# 선지별 해설 칸(해설1~5)은 머리글 색을 달리해 구분
for c in ws[1][9:14]: c.fill = PatternFill('solid', fgColor='1E9E62')
for row in ws.iter_rows(min_row=2):
    for c in row: c.alignment = Alignment(wrap_text=True, vertical='top')
ws.freeze_panes = 'A2'
# 두 번째 탭: 교재정보 (열공노트 교재 폴더에 올릴 때 앱에 보일 요약·제목)
wi = wb.create_sheet('교재정보')
for r in [['항목', '내용'], ['요약', '이 교재를 한두 줄로 소개해 주세요. 앱의 열공노트 교재 목록에 보여요.'], ['제목', '(선택) 비워 두면 파일·폴더 이름을 써요']]: wi.append(r)
for c in wi[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='2F5BEA')
wi.column_dimensions['A'].width = 10; wi.column_dimensions['B'].width = 70
wb.save(os.path.join(out, '열공노트_교재양식.xlsx'))
with open(os.path.join(out, '열공노트_교재양식.csv'), 'w', encoding='utf-8-sig', newline='') as f:
    csv.writer(f).writerows([head] + rows)
print('ok')
