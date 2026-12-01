import pcbnew as p
from pathlib import Path
fn=Path(__file__).resolve().parents[1]/'designs/light-array/hardware/light-array.kicad_pcb';b=p.LoadBoard(str(fn));vec=lambda x,y:p.VECTOR2I(p.FromMM(x),p.FromMM(y))
b.FindFootprintByReference('TP10').SetPosition(vec(37,24.5));old=[t for t in b.GetTracks() if t.GetNetname()=='/LED_1460nm'];net=b.FindNet('/LED_1460nm')
pts=[(35.75,31.5625),(35.75,31.1),(35.7,31.05),(35.7,30.1)]
for a,z in zip(pts,pts[1:]):
 t=p.PCB_TRACK(b);t.SetNet(net);t.SetStart(vec(*a));t.SetEnd(vec(*z));t.SetLayer(p.B_Cu);t.SetWidth(p.FromMM(.2));t.SetLocked(True);b.Add(t)
v=p.PCB_VIA(b);v.SetNet(net);v.SetPosition(vec(*pts[-1]));v.SetWidth(p.FromMM(.55));v.SetDrill(p.FromMM(.25));v.SetLayerPair(p.F_Cu,p.B_Cu);v.SetLocked(True);b.Add(v)
for t in old:b.Remove(t)
p.SaveBoard(str(fn),b)
