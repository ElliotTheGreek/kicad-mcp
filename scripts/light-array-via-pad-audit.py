"""Check all component solder lands against through-via annuli."""
from pathlib import Path
import pcbnew as p,json,math,hashlib,sys
root=Path(__file__).resolve().parents[1]/'designs/light-array';fn=root/'hardware/light-array.kicad_pcb';b=p.LoadBoard(str(fn))
thermal=b.FindFootprintByReference('U8').FindPadByNumber('33')
allowed=[(34.425,33.425),(35.575,33.425)]
if '--remove-extra-thermal' in sys.argv:
 removed=[]
 for t in list(b.GetTracks()):
  if not isinstance(t,p.PCB_VIA) or not thermal.HitTest(t.GetPosition()):continue
  xy=(p.ToMM(t.GetPosition().x),p.ToMM(t.GetPosition().y))
  if not any(math.dist(xy,a)<.001 for a in allowed):
   assert t.GetNetname()=='/GND';removed.append(xy);b.Delete(t)
 p.ZONE_FILLER(b).Fill(b.Zones());p.SaveBoard(str(fn),b)
 print('Removed extra router-added thermal vias:',removed)
hits=[];unexpected=[];min_gap=999
for t in b.GetTracks():
 if not isinstance(t,p.PCB_VIA):continue
 xy=(p.ToMM(t.GetPosition().x),p.ToMM(t.GetPosition().y));radius=p.ToMM(t.GetWidth(p.F_Cu))/2
 for f in b.GetFootprints():
  for q in f.Pads():
   if q.GetAttribute()!=p.PAD_ATTRIB_SMD or not q.GetNumber():continue
   r=q.GetBoundingBox();xmin=p.ToMM(r.GetX());ymin=p.ToMM(r.GetY());xmax=xmin+p.ToMM(r.GetWidth());ymax=ymin+p.ToMM(r.GetHeight())
   gap=math.hypot(max(xmin-xy[0],0,xy[0]-xmax),max(ymin-xy[1],0,xy[1]-ymax))-radius
   exempt=f.GetReference().startswith('TP') or (f.GetReference()=='U8' and q.GetNumber()=='33' and any(math.dist(xy,a)<.001 for a in allowed))
   if not exempt:min_gap=min(min_gap,gap)
   if gap<-.00001:
    hit={'reference':f.GetReference(),'pad':q.GetNumber(),'net':t.GetNetname(),'via_mm':xy,'bbox_annulus_gap_mm':gap,'allowed':exempt};hits.append(hit)
    if not exempt:unexpected.append(hit)
result={'status':'PASS' if not unexpected else 'FAIL','scope':'Via annulus against conservative SMD-pad bounding boxes; intentional two thermal vias and unpopulated test pads exempt','minimum_other_pad_gap_mm':min_gap,'hits':hits,'unexpected':unexpected,'pcb_sha256':hashlib.sha256(fn.read_bytes()).hexdigest()}
(root/'reports/via-pad-center-audit.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2));assert not unexpected
