from pathlib import Path
import pymupdf as fitz,json,hashlib
root=Path(__file__).resolve().parents[1]/'designs/light-array';out=root/'review-2026-11-30';(out/'datasheet-text').mkdir(parents=True,exist_ok=True)
records=[]
for pdf in sorted((root/'datasheets').glob('*.pdf')):
 d=fitz.open(pdf);pages=[]
 for i,p in enumerate(d):pages.append(f'\n=== {pdf.stem} PDF PAGE {i+1} ===\n'+p.get_text(sort=True))
 (out/'datasheet-text'/(pdf.stem+'.txt')).write_text(''.join(pages),encoding='utf-8')
 records.append({'name':pdf.name,'pages':len(d),'sha256':hashlib.sha256(pdf.read_bytes()).hexdigest()})
(out/'source-inventory.json').write_text(json.dumps(records,indent=2))
print('Extracted',len(records),'datasheets:',sum(r['pages'] for r in records),'pages')
