import pcbnew as p, json, math, shutil
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'designs/light-array'
boardpath=root/'hardware/light-array.kicad_pcb'
b=p.LoadBoard(str(boardpath)); fps={f.GetReference():f for f in b.GetFootprints()}
vec=lambda x,y:p.VECTOR2I(p.FromMM(x),p.FromMM(y))
for ref in ['D6','D7','D8','D9','D10']:
 f=fps[ref]; orig=f.GetOrientationDegrees();f.SetOrientationDegrees(0)
 for pad in f.Pads():
  offset=-1.75 if pad.GetNumber()=='1' else 1.75
  pad.SetPosition(f.GetPosition()+vec(offset,0));pad.SetSize(vec(1.5,1.5))
 for g in f.GraphicalItems():
  if g.GetLayer()==p.F_CrtYd:
   g.SetStart(f.GetPosition()+vec(-2.75,-1.05));g.SetEnd(f.GetPosition()+vec(2.75,1.05))
 f.SetLibDescription('Marktech 1206 recommended 1.5 mm square lands, 2 mm gap; D6 cathode mark, D7-D10 anode mark')
 f.SetOrientationDegrees(orig)
shutil.copyfile(root/'library-source/LightArray.pretty/Marktech_LED1206.kicad_mod',root/'hardware/LightArray.pretty/Marktech_LED1206.kicad_mod')
report=json.loads((root/'reports/routing-result.json').read_text())
bad={i['uuid'] for v in report['validation']['violations'] if v['type']=='copper_edge_clearance' for i in v['items'] if i['description'].startswith('Track')}
# Solid direct ground connections on these thermally starved pads; reflow assembly.
for ref,num in [('R17','2'),('U10','1'),('U11','2'),('J5','6'),('C18','2'),('U8','7'),('U8','32'),('R8','2')]:
 for pad in fps[ref].Pads():
  if pad.GetNumber()==num:pad.SetLocalZoneConnection(p.ZONE_CONNECTION_FULL)
# Explicit circular routing keepout, approximated conservatively outside the actual aperture.
# KiCad's circular Edge.Cuts was flattened too coarsely in DSN export by the autorouter.
z=p.ZONE(b);z.SetIsRuleArea(True);z.SetZoneName('CENTRAL_APERTURE_COPPER_KEEPOUT');z.SetDoNotAllowTracks(True);z.SetDoNotAllowVias(True);z.SetDoNotAllowZoneFills(True)
z.SetLayerSet(p.LSET.AllCuMask());o=z.Outline();o.NewOutline()
for i in range(96):o.Append(p.FromMM(22.5+9.6*math.cos(i*math.tau/96)),p.FromMM(22.5+9.6*math.sin(i*math.tau/96)))
b.Add(z)
for t in list(b.GetTracks()):
 if t.m_Uuid.AsString() in bad:b.Remove(t)
p.SaveBoard(str(boardpath),b)
print('Corrected five land patterns; removed',len(bad),'aperture-clearance tracks; added all-layer keepout')
