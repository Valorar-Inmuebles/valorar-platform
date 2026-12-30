"""Read the existing UTA XLSX using only the standard library; no network or DB."""
import hashlib
import json
import pathlib
import sys
import xml.etree.ElementTree as ET
import zipfile

if len(sys.argv) != 3:
    raise SystemExit('Usage: python extract-uta-localities.py <existing.xlsx> <new.json>')
source, output = map(pathlib.Path, sys.argv[1:])
if not source.is_file() or output.exists():
    raise SystemExit('Source must exist and output must not already exist')
data = source.read_bytes()
digest = hashlib.sha256(data).hexdigest()
if digest != 'd8b2802121756c56e6f7f3502855e242db2e627327951b8ba4811e924b33d222':
    raise SystemExit('Unexpected UTA workbook version')
ns = {'x': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(source) as book:
    xml = ET.fromstring(book.read('xl/worksheets/sheet1.xml'))
rows = []
for row in xml.findall('.//x:sheetData/x:row', ns):
    values = {}
    for cell in row.findall('x:c', ns):
        key = ''.join(c for c in cell.attrib['r'] if c.isalpha())
        values[key] = ''.join(cell.itertext()).strip()
    if row.attrib['r'] == '1':
        continue
    rows.append({'name': values.get('A', ''), 'code2020': values.get('B', ''),
                 'code2010': values.get('C', ''), 'latitude': values.get('D', ''),
                 'longitude': values.get('E', ''), 'municipality': values.get('F', ''),
                 'department': values.get('G', ''), 'province': values.get('H', '')})
if len(rows) != 13521 or any(not r['name'] or not r['code2020'] for r in rows):
    raise SystemExit('UTA sheet coverage failed')
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps({'sourceSha256': digest, 'rows': rows}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf8')
print(f'UTA rows={len(rows)} sha256={digest} output={output}')
