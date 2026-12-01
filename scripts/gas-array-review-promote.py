"""Promote only the four reviewed hardware files, retaining the Rev B baseline."""
from pathlib import Path
import hashlib,json,shutil
import pcbnew as k
root=Path(__file__).resolve().parents[1]/'designs/gas-array-fan'
review=root/'reports/deep-review';candidate=review/'revised/hardware'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
baseline=json.loads((review/'baseline-sha256.json').read_text())
for n,h in baseline.items():assert sha(root/'hardware'/n)==h,('Live source changed during review',n)
p=candidate/'gas-array.kicad_pcb';b=k.LoadBoard(str(p));b.GetTitleBlock().SetRevision('C');b.GetTitleBlock().SetTitle('Gas Array - I2C gas sensors and 5V fan');assert k.SaveBoard(str(p),b,True)
names=['gas-array.kicad_pcb','gas-array.kicad_sch','gas-array.kicad_pro','MCP_gas-array.kicad_sym']
manifest={n:{'before':sha(root/'hardware'/n),'after':sha(candidate/n)} for n in names}
for n in names:shutil.copy2(candidate/n,root/'hardware'/n)
components=json.loads((root/'components.json').read_text())
for c in components:
 ref=c['reference']
 if ref in ['C9','C10']:c.update(value='4.7uF',footprint='Capacitor_SMD:C_0603_1608Metric')
 if ref in ['C20','C21']:c['value']='22uF'
 if ref=='R2':c['value']='100k 1%'
 if ref=='R3':c['value']='39.2k 1%'
 if ref in ['D1','L1','J3']:c['symbol']={'D1':'D_Schottky_Fan','L1':'L_XFL4020','J3':'Fan_Wire_2P'}[ref]
(root/'components.json').write_text(json.dumps(components,indent=2)+'\n')
(review/'promotion-sha256.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps(manifest,indent=2))
