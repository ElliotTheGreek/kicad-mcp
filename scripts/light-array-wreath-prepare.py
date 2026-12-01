"""Prepare the Rev B aperture and unrouted board; final placements use KiCad MCP."""
from pathlib import Path
import pcbnew as p, json, math
root=Path(__file__).resolve().parents[1]/'designs/light-array'
fn=root/'hardware/light-array.kicad_pcb';b=p.LoadBoard(str(fn));vec=lambda x,y:p.VECTOR2I(p.FromMM(x),p.FromMM(y))
assert (root/'release/Light-Array-A-2026-11-30.zip').exists(), 'Preserve the completed Rev A release first'
for t in list(b.GetTracks()):b.Delete(t)
f=b.FindFootprintByReference('H5');f.SetFPID(p.LIB_ID('LightArray','OpticalOpening_D9mm'));f.SetValue('9mm CENTER OPENING');f.SetLibDescription('9.00 mm routed unplated central opening; 0.5 mm mechanical courtyard on both faces')
for s in f.GraphicalItems():
 if isinstance(s,p.PCB_SHAPE) and s.GetShape()==p.SHAPE_T_CIRCLE:
  radius=4.5 if s.GetLayer()==p.Edge_Cuts else 5.0
  s.SetCenter(f.GetPosition());s.SetEnd(f.GetPosition()+vec(radius,0))
for z in list(b.Zones()):
 if z.GetIsRuleArea():b.Delete(z)
z=p.ZONE(b);z.SetIsRuleArea(True);z.SetZoneName('CENTRAL_APERTURE_COPPER_KEEPOUT');z.SetDoNotAllowTracks(True);z.SetDoNotAllowVias(True);z.SetDoNotAllowZoneFills(True)
ls=p.LSET()
for layer in (p.F_Cu,p.In1_Cu,p.In2_Cu,p.B_Cu):ls.AddLayer(layer)
z.SetLayerSet(ls);o=z.Outline();o.NewOutline()
for i in range(96):o.Append(p.FromMM(22.5+5.1*math.cos(i*math.tau/96)),p.FromMM(22.5+5.1*math.sin(i*math.tau/96)))
b.Add(z)
for t in b.GetDrawings():
 if isinstance(t,p.PCB_TEXT):t.SetText(t.GetText().replace('LIGHT ARRAY A','LIGHT ARRAY B'))
b.GetTitleBlock().SetRevision('B');p.SaveBoard(str(fn),b)
source=(root/'hardware/LightArray.pretty/OpticalOpening_D18mm.kicad_mod').read_text()
source=source.replace('D18mm','D9mm').replace('18.00 mm','9.00 mm').replace('18mm CENTER','9mm CENTER').replace('(end 9 0)','(end 4.5 0)').replace('(end 9.5 0)','(end 5 0)')
for directory in ['hardware/LightArray.pretty','library-source/LightArray.pretty']:(root/directory/'OpticalOpening_D9mm.kicad_mod').write_text(source)
sch=root/'hardware/light-array.kicad_sch';s=sch.read_text();s=s.replace('Light Array A','Light Array B').replace('central opening D18 mm','central opening D9 mm').replace('OpticalOpening_D18mm','OpticalOpening_D9mm').replace('18mm CENTER OPENING','9mm CENTER OPENING').replace('(rev "")','(rev "B")');sch.write_text(s)
print('Prepared Rev B: 9 mm aperture, 5.1 mm routing keepout; cleared old copper for reroute.')
