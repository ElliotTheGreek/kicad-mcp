import pcbnew as p,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'designs/light-array';b=p.LoadBoard(str(root/'hardware/light-array.kicad_pcb'));mm=p.ToMM
layers=[p.F_Cu,p.In1_Cu,p.In2_Cu,p.B_Cu];data={'pads':[],'tracks':[],'layers':['F.Cu','In1.Cu','In2.Cu','B.Cu']}
for f in b.GetFootprints():
 for q in f.Pads():
  bb=q.GetBoundingBox();ls=q.GetLayerSet()
  data['pads'].append(dict(ref=f.GetReference(),num=q.GetNumber(),net=q.GetNetname(),x=mm(q.GetPosition().x),y=mm(q.GetPosition().y),bounds=[mm(bb.GetX()),mm(bb.GetY()),mm(bb.GetRight()),mm(bb.GetBottom())],layers=[i for i,l in enumerate(layers) if ls.Contains(l)],drill=mm(q.GetDrillSize().x),npth=q.GetAttribute()==p.PAD_ATTRIB_NPTH))
for t in b.GetTracks():
 data['tracks'].append(dict(net=t.GetNetname(),via=isinstance(t,p.PCB_VIA),layer=layers.index(t.GetLayer()) if not isinstance(t,p.PCB_VIA) else -1,start=[mm(t.GetStart().x),mm(t.GetStart().y)],end=[mm(t.GetEnd().x),mm(t.GetEnd().y)],width=mm(t.GetWidth(p.F_Cu) if isinstance(t,p.PCB_VIA) else t.GetWidth())))
(root/'reports/routing-geometry.json').write_text(json.dumps(data));print(len(data['pads']),'pads',len(data['tracks']),'copper items')
