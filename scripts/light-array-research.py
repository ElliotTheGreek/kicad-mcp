"""Archive primary-source datasheets and extract searchable text."""
from pathlib import Path
import urllib.request, hashlib, json, concurrent.futures
import pymupdf as fitz
ROOT=Path(__file__).resolve().parents[1]/'designs/light-array'
DOC=ROOT/'datasheets'
DOC.mkdir(parents=True,exist_ok=True)
SOURCES={
 'AS7265x':'https://cdn.sparkfun.com/assets/c/2/9/0/a/AS7265x_Datasheet.pdf',
 'AS7343':'https://look.ams-osram.com/m/5f2d27fff9a874d2/original/AS7343-DS001046.pdf',
 'LTR390':'https://akizukidenshi.com/goodsaffix/LTR390UV_V1_1.pdf',
 'VSMY1850':'https://www.vishay.com/docs/83317/vsmy1850x01.pdf',
 'VSMY1940':'https://www.vishay.com/docs/84214/vsmy1940x01.pdf',
 'VCNL4040':'https://www.vishay.com/docs/84274/vcnl4040.pdf',
 'TLC59116':'https://www.ti.com/lit/ds/symlink/tlc59116.pdf',
 'OPA2320':'https://www.ti.com/lit/ds/symlink/opa2320.pdf',
 'ADS1115':'https://www.ti.com/lit/ds/symlink/ads1115.pdf',
 'VLMU1610':'https://www.vishay.com/docs/84374/vlmu1610-365-135.pdf',
 'VLMU3100':'https://www.vishay.com/docs/82556/vlmu3100.pdf',
 'InGaAs':'https://specs.marktechopto.com/pdf/products/datasheet/MTSM1346SMF1-100.pdf',
 'LED1050':'https://specs.marktechopto.com/pdf/products/datasheet/MTSM5010-199-IR.pdf',
 'LED1200':'https://specs.marktechopto.com/pdf/products/datasheet/MTSM0012-194-IR.pdf',
 'LED1300':'https://specs.marktechopto.com/pdf/products/datasheet/MTSM0013-194-IR.pdf',
 'LED1460':'https://specs.marktechopto.com/pdf/products/datasheet/MTSM6014-194-IR.pdf',
 'LED1550':'https://specs.marktechopto.com/pdf/products/datasheet/MTSM5015-194-IR.pdf',
 'LED1650':'https://specs.marktechopto.com/pdf/products/datasheet/MTSM5116MT2-BK.pdf',
 'WhiteLED':'https://www.vishay.com/docs/82435/vlmw1300.pdf',
 'AT25SF041B':'https://www.renesas.com/en/document/dst/at25sf041b-datasheet',
 'AP2112':'https://www.diodes.com/assets/Datasheets/AP2112.pdf',
}
def download(pair):
 name,url=pair;p=DOC/(name+'.pdf')
 if not p.exists() or p.read_bytes()[:4]!=b'%PDF':
  req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'})
  with urllib.request.urlopen(req,timeout=60) as r:p.write_bytes(r.read())
 assert p.read_bytes().startswith(b'%PDF'), 'Download is not a PDF'
 with fitz.open(p) as doc:
  if len(doc)==1 and 'rejected' in doc[0].get_text():raise ValueError('Server returned an access-denied page')
  (DOC/(name+'.txt')).write_text('\n'.join(f'\n=== PDF PAGE {i+1} ===\n'+p.get_text(sort=True) for i,p in enumerate(doc)),encoding='utf-8')
  result={'name':name,'url':url,'pages':len(doc),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'retrieved':'2026-11-30'}
 print(name,result['pages'],flush=True);return result
if __name__=='__main__':
 results=[]
 with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
  jobs={pool.submit(download,p):p[0] for p in SOURCES.items()}
  for job in concurrent.futures.as_completed(jobs):
   try:results.append(job.result())
   except Exception as e:print(jobs[job],str(e),flush=True)
 (DOC/'sources.json').write_text(json.dumps(results,indent=2))
