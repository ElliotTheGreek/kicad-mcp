import pcbnew as p,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'designs/light-array';fn=root/'hardware/light-array.kicad_pcb';b=p.LoadBoard(str(fn))
for ref,num in [('U6','1'),('U10','3'),('U3','16'),('C19','2'),('C5','2'),('C1','2')]:
 pad=next(q for q in b.FindFootprintByReference(ref).Pads() if q.GetNumber()==num)
 assert pad.GetNetname()=='/GND';pad.SetLocalZoneConnection(p.ZONE_CONNECTION_FULL)
fill=p.ZONE_FILLER(b);fill.Fill(b.Zones());p.SaveBoard(str(fn),b)
hits=[]
for t in b.GetTracks():
 if not isinstance(t,p.PCB_VIA):continue
 for f in b.GetFootprints():
  for q in f.Pads():
   if q.GetAttribute()==p.PAD_ATTRIB_SMD and q.GetNumber() and q.HitTest(t.GetPosition()):
    hits.append({'reference':f.GetReference(),'pad':q.GetNumber(),'net':t.GetNetname(),'via_mm':[p.ToMM(t.GetPosition().x),p.ToMM(t.GetPosition().y)]})
(root/'reports/via-pad-center-audit.json').write_text(json.dumps({'scope':'Via centers contained in SMD copper pads; inspect any non-thermal via-in-pad placements','hits':hits},indent=2))
print('Filled and saved zones with six direct ground-pad connections. Via-center pad hits:',json.dumps(hits))
