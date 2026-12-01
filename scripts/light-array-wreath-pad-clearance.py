"""Prepare an assembly-friendly router input without changing component geometry."""
import pcbnew as p
from pathlib import Path
import shutil, json
root=Path(__file__).resolve().parents[1]/'designs/light-array'
fn=root/'hardware/light-array.kicad_pcb'
backup=root/'reports/wreath-before-via-pad-cleanup.kicad_pcb'
assert not backup.exists(), 'Do not overwrite the checkpoint'
shutil.copy2(fn,backup)
b=p.LoadBoard(str(fn)); keepouts=[]
for f in b.GetFootprints():
 for q in f.Pads():
  if q.GetAttribute()!=p.PAD_ATTRIB_SMD or not q.GetNumber() or f.GetReference().startswith('TP'):continue
  if f.GetReference()=='U8' and q.GetNumber()=='33':continue
  r=q.GetBoundingBox(); x0,x1=r.GetX()/1000,(r.GetX()+r.GetWidth())/1000
  y0,y1=-(r.GetY()+r.GetHeight())/1000,-r.GetY()/1000
  keepouts.append(f'    (via_keepout "pad_{f.GetReference()}_{q.GetNumber()}" (rect signal {x0:.3f} {y0:.3f} {x1:.3f} {y1:.3f}))')
dsn=root/'hardware/.mcp-routing/light-array.dsn'
s=dsn.read_text(); assert s.count('(structure')==1
s=s.replace('  (structure','  (structure\n    (control (via_at_smd off))\n'+'\n'.join(keepouts),1)
target=dsn.with_name('light-array-no-solder-pad-vias.dsn');target.write_text(s)
# The DSN already contains the three intentional seed vias and the short analog
# tracks. The SES import restores those alongside all newly routed connections.
for t in list(b.GetTracks()):b.Delete(t)
p.SaveBoard(str(fn),b)
print(json.dumps({'dsn':str(target),'pad_via_keepouts':len(keepouts),'backup':str(backup)}))
