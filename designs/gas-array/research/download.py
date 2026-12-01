import pathlib, urllib.request, concurrent.futures
from pypdf import PdfReader
base=pathlib.Path('designs/gas-array/research')
urls={
'bme688':'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme688-ds000.pdf',
'bme690':'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme690-ds001.pdf',
'sgp41':'https://admin.sensirion.com/media/documents/5FE8673C/61E96F50/Sensirion_Gas_Sensors_Datasheet_SGP41.pdf',
'ens160':'https://www.sciosense.com/wp-content/uploads/2023/12/ENS160-Datasheet.pdf',
'ltc4316':'https://www.analog.com/media/en/technical-documentation/data-sheets/4316fa.pdf'}
def one(item):
 name,url=item
 p=base/(name+'.pdf')
 if not p.exists():
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=45) as r: p.write_bytes(r.read())
 reader=PdfReader(p)
 (base/(name+'.txt')).write_text('\n'.join(f'\n--- PAGE {i+1} ---\n'+page.extract_text(extraction_mode='layout') for i,page in enumerate(reader.pages)),encoding='utf-8')
 return name,len(reader.pages)
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
 for result in pool.map(one,urls.items()): print(result,flush=True)
