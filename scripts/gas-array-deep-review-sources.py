"""Fetch primary manufacturer references for an independent release review."""
from pathlib import Path
import concurrent.futures, hashlib, json, sys
import requests
import pymupdf

sys.stdout.reconfigure(encoding='utf-8')
root = Path(__file__).resolve().parents[1] / 'designs/gas-array-fan'
out = root / 'reports/deep-review/sources'
out.mkdir(parents=True, exist_ok=True)
sources = {
 'bme688': 'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme688-ds000.pdf',
 'bme690': 'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme690-ds001.pdf',
 'sgp41': 'https://admin.sensirion.com/media/documents/5FE8673C/61E96F50/Sensirion_Gas_Sensors_Datasheet_SGP41.pdf',
 'ens160': 'https://www.sciosense.com/wp-content/uploads/2023/12/ENS160-Datasheet.pdf',
 'ltc4316': 'https://www.analog.com/media/en/technical-documentation/data-sheets/4316fa.pdf',
 'ap2112': 'https://www.diodes.com/datasheet/download/AP2112.pdf',
 'tca9536': 'https://www.ti.com/lit/ds/symlink/tca9536.pdf',
 'tps2553': 'https://www.ti.com/lit/ds/symlink/tps2553.pdf',
 'tps61023': 'https://www.ti.com/lit/ds/symlink/tps61023.pdf',
 'xfl4020': 'https://www.coilcraft.com/getmedia/50632d43-da1b-4cdb-8ab4-3029cab51df3/xfl4020.pdf',
 'pmeg2010er': 'https://assets.nexperia.com/documents/data-sheet/PMEG2010ER.pdf',
 'jst-sh': 'https://www.jst-mfg.com/product/pdf/eng/eSH.pdf',
 'vishay-crcw': 'https://www.vishay.com/docs/20035/dcrcwe3.pdf',
 'vishay-tnpw': 'https://www.vishay.com/docs/28758/tnpw_e3.pdf',
}

def fetch(item):
 name, url = item
 p = out / (name + '.pdf')
 result = {'name': name, 'url': url}
 try:
  r = requests.get(url, timeout=30, headers={'User-Agent':'Mozilla/5.0'})
  r.raise_for_status()
  if not r.content.startswith(b'%PDF'): raise ValueError('Response is not PDF')
  p.write_bytes(r.content)
  doc = pymupdf.open(p)
  (out/(name+'.txt')).write_text('\n'.join(f'\n--- PAGE {i+1} ---\n'+page.get_text() for i,page in enumerate(doc)),encoding='utf-8')
  result.update(status='downloaded',pages=len(doc),sha256=hashlib.sha256(r.content).hexdigest())
 except Exception as e:
  result.update(status='failed',error=str(e))
 return result

with concurrent.futures.ThreadPoolExecutor(max_workers=7) as pool:
 results=list(pool.map(fetch,sources.items()))
(out/'manifest.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf-8')
for result in results: print(json.dumps(result),flush=True)
