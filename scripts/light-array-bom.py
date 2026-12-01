import csv,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'designs/light-array';out=root/'fabrication';out.mkdir(exist_ok=True)
parts=json.loads((root/'components.json').read_text());leds=json.loads((root/'leds.json').read_text())
boardfile=root/'reports/final-board.json';fps={c['reference']:c for c in json.loads(boardfile.read_text())['components']} if boardfile.exists() else {}
special={
 'U1':('ams OSRAM','AS72651-BLGT',9.15),'U2':('ams OSRAM','AS72652-BLGT',9.15),'U3':('ams OSRAM','AS72653-BLGT',9.15),
 'U4':('ams OSRAM','AS7343-DLGM',11),'U5':('Lite-On','LTR-390UV-01',3),'U6':('Vishay','VCNL4040M3OE',4),
 'U7':('Microchip','SST25PF040C-40I/SN',1.02),'U8':('Texas Instruments','TLC59116IRHBR',3.50),
 'U9':('Texas Instruments','OPA2320AIDGKR',4.50),'U10':('Texas Instruments','ADS1115IDGSR',6),
 'U11':('Diodes Inc.','AP2112K-1.8TRG1',.80),'PD1':('Marktech','MTSM1346SMF1-100',36.99),
 'U12':('Texas Instruments','PCA9306DCTR',1.50),
 'J1':('JST','SM04B-SRSS-TB(LF)(SN)',1),'J2':('JST','SM04B-SRSS-TB(LF)(SN)',1),
 'J3':('Samtec','TSW-102-07-G-S',1),'J4':('Samtec','FTS-102-01-L-S',1.50),'J5':('Samtec','FTS-104-01-L-D',2.50),
}
for l,price in zip(leds,[3,1.5,.50,1,1,15,13.62,13.82,13.62,13.62,22.50]):
 special[l['reference']]=('Marktech' if l['reference'] in ['D6','D7','D8','D9','D10','D11'] else 'Vishay',l['mpn'],price)
caps={'100nF':('GRM155R71E104KE14D','X7R 25V 10%',.08),'1uF':('C1608X7R1C105K080AC','X7R 16V 10%',.15),
 '4.7uF':('GRM185R61C475KE11D','X5R 16V 10%; effective capacitance at operating bias >=1uF for C23/C24',.26),'10uF':('GRM21BR61C106KE15L','X5R 16V 10%',.25),
 '22uF':('GRM21BR61A226ME44L','X5R 10V 20%',.35),'10nF':('GRM155R71H103KA88D','X7R 50V 10%',.08),
 '100pF C0G':('GRM1555C1H101JA01D','C0G 50V 5%',.15)}
res={'4.7k':'4K70','10k':'10K0','10':'10R0','100':'100R','100k 1%':'100K','1.5k 1%':'1K50','1.69k 1%':'1K69','200k':'200K'}
rows=[]
for p in parts:
 r=p['reference']
 if r.startswith(('#','TP','H','JP')):continue
 note='';price_state='engineering allowance, obtain quote'
 if r in special:m,mpn,cost=special[r]
 elif r.startswith('C'):
  mpn,note,cost=caps[p['value']];m='TDK' if p['value']=='1uF' else 'Murata'
 elif r.startswith('R'):
  m='Vishay';cost=.05;note='0402 1%, >=0.063W'
  if '0.1%' in p['value']:mpn='TNPW0402'+('100K' if '100k' in p['value'] else '10K0')+'BEED';cost=.25;note='0402 thin film 0.1%, <=25ppm/C'
  else:mpn='CRCW0402'+res[p['value']]+'FKED'
 else:raise ValueError(r)
 if r in ('U1','U2','U3','PD1','D7','D8','D9','D10'):price_state='distributor listing observed 2026-11-30; re-quote'
 if r=='U7':note='Program supplied Generation-2 AS7265_complete.bin; verify boot with both slaves'
 if r=='U5':note='PROCUREMENT HOLD: obsolete; verify traceable stock before fabrication. Do not substitute another UV sensor without redesign.'
 if r=='U12':note='TI DCT/SSOP8 package only; do not substitute DCU or DQE package. VREF2 and EN joined via R26 200k to 3V3.'
 if r=='R27':note+=' Required regulator minimum load and PCA9306 bias-current bleed; do not omit.'
 if r=='D2':note='Manufacturer pin numbering:1=A,2=K. Use custom footprint and assembly A/K labels.'
 if r=='D6':note='Physical mark is CATHODE. Buy single units from Mouser; DigiKey MOQ500 listing unsuitable.'
 if r in ('D7','D8','D9','D10'):note='Physical mark is ANODE. Pad1=K, pad2=A.'
 if r=='D8':note+=' Mouser qty1; DigiKey reel-only listing unsuitable.'
 if r=='D11':note='Mouser cut tape qty1; DigiKey MOQ200 listing unsuitable. Pad1=K; physical chamfer is ANODE side.'
 if r=='R8':note+=' Rev C sets external LED peak current to approximately11.1mA; do not substitute lower resistance. Prototype local ambient 5-40C.'
 rows.append(dict(Reference=r,Quantity=1,Value=p['value'],Manufacturer=m,MPN=mpn,Footprint=fps.get(r,{}).get('footprint',p.get('footprint','')),Assembly='POPULATE',Notes=note,Estimated_USD=cost,Price_basis=price_state))
assert len(rows)==84,len(rows)
with (out/'BOM.csv').open('w',newline='',encoding='utf-8-sig') as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
grouped={}
for row in rows:
 key=row['MPN'];g=grouped.setdefault(key,{**row,'Reference':[],'Quantity':0});g['Reference'].append(row['Reference']);g['Quantity']+=1
for g in grouped.values():g['Reference']=' '.join(g['Reference']);g['Estimated_USD']=round(g['Estimated_USD']*g['Quantity'],2)
with (out/'BOM-grouped.csv').open('w',newline='',encoding='utf-8-sig') as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(grouped.values())
total=round(sum(r['Estimated_USD'] for r in rows),2)
(root/'reports/budget.json').write_text(json.dumps(dict(parts_estimate_USD=total,budget_USD=250,excludes=['PCB','assembly','shipping','tax','enclosure','host','optics','programming'],quote_required=True),indent=2))
print('84 components,',len(grouped),'purchasing lines, estimated parts USD',total)
