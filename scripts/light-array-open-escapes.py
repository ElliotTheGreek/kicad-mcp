import pcbnew as p
from pathlib import Path
fn=Path(__file__).resolve().parents[1]/'designs/light-array/hardware/light-array.kicad_pcb';b=p.LoadBoard(str(fn));vec=lambda x,y:p.VECTOR2I(p.FromMM(x),p.FromMM(y));remove=set()
# Open the QFN fanout corridor on BOTH faces. Moved capacitors remain adjacent to VCNL4040.
for ref,x,y in [('C9',33.5,28.8),('C10',39.6,27),('D7',38,28)]:
 f=b.FindFootprintByReference(ref)
 for pad in f.Pads():
  bb=pad.GetBoundingBox();net=pad.GetNetCode()
  for t in b.GetTracks():
   if t.GetNetCode()==net and (bb.Contains(t.GetStart()) or bb.Contains(t.GetEnd())):remove.add(t.m_Uuid.AsString())
 f.SetPosition(vec(x,y))
for t in b.GetTracks():
 if t.GetNetname() in ('/LED_White','/LED_1300nm','/LED_1550nm','/LED_1200nm'):remove.add(t.m_Uuid.AsString())
 if t.m_Uuid.AsString()=='d69844f4-ba05-425c-8f55-9ab4d930b0f2':remove.add(t.m_Uuid.AsString())
for name,pts in [('/LED_White',[(32.5625,33.75),(32,33.75),(31.55,33.5)]),('/LED_1300nm',[(34.25,31.5625),(34.25,31.1),(34.3,31.05),(34.3,30.1)]),('/LED_1550nm',[(36.25,31.5625),(36.25,30.65)]),('/LED_1200nm',[(33.75,31.5625),(33.75,30.65)])]:
 net=b.FindNet(name)
 for a,z in zip(pts,pts[1:]):
  t=p.PCB_TRACK(b);t.SetNet(net);t.SetStart(vec(*a));t.SetEnd(vec(*z));t.SetLayer(p.B_Cu);t.SetWidth(p.FromMM(.2));t.SetLocked(True);b.Add(t)
 v=p.PCB_VIA(b);v.SetNet(net);v.SetPosition(vec(*pts[-1]));v.SetWidth(p.FromMM(.55));v.SetDrill(p.FromMM(.25));v.SetLayerPair(p.F_Cu,p.B_Cu);v.SetLocked(True);b.Add(v)
for t in list(b.GetTracks()):
 if t.m_Uuid.AsString() in remove:b.Remove(t)
p.SaveBoard(str(fn),b);print('Moved two bypass capacitors and D7 to open driver fanouts; removed',len(remove),'obsolete copper pieces')
