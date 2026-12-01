import pcbnew as p
from pathlib import Path
fn=Path(__file__).resolve().parents[1]/'designs/light-array/hardware/light-array.kicad_pcb';b=p.LoadBoard(str(fn))
for t in list(b.GetTracks()):
 if t.GetNetname() in ('/LED_405nm','/LED_1200nm'):b.Remove(t)
vec=lambda x,y:p.VECTOR2I(p.FromMM(x),p.FromMM(y))
for name,a,z in [('/LED_405nm',(32.5625,34.25),(31.6,34.25)),('/LED_1200nm',(33.75,31.5625),(33.75,30.65))]:
 net=b.FindNet(name)
 t=p.PCB_TRACK(b);t.SetNet(net);t.SetStart(vec(*a));t.SetEnd(vec(*z));t.SetLayer(p.B_Cu);t.SetWidth(p.FromMM(.2));t.SetLocked(True);b.Add(t)
 v=p.PCB_VIA(b);v.SetNet(net);v.SetPosition(vec(*z));v.SetWidth(p.FromMM(.55));v.SetDrill(p.FromMM(.25));v.SetLayerPair(p.F_Cu,p.B_Cu);v.SetLocked(True);b.Add(v)
p.SaveBoard(str(fn),b);print('Added two clean locked LED-driver escape stubs.')
