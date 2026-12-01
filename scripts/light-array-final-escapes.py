import pcbnew as p
from pathlib import Path
fn=Path(__file__).resolve().parents[1]/'designs/light-array/hardware/light-array.kicad_pcb';b=p.LoadBoard(str(fn));vec=lambda x,y:p.VECTOR2I(p.FromMM(x),p.FromMM(y))
for ref,num in [('U10','7'),('U8','18')]:
 for pad in b.FindFootprintByReference(ref).Pads():
  if pad.GetNumber()==num:pad.SetLocalZoneConnection(p.ZONE_CONNECTION_FULL)
for name,pts,layer in [('/SCL',[(18.925,11.2),(19.2,11.2),(19.7,11.7)],p.F_Cu),('/LED_White',[(32.5625,33.75),(31.95,33.75),(31.25,33.05)],p.B_Cu),('/LED_1300nm',[(34.25,31.5625),(34.4,31.4125),(34.4,30.4)],p.B_Cu),('/LED_1550nm',[(36.25,31.5625),(36.25,30.65)],p.B_Cu)]:
 net=b.FindNet(name)
 for a,z in zip(pts,pts[1:]):
  t=p.PCB_TRACK(b);t.SetNet(net);t.SetStart(vec(*a));t.SetEnd(vec(*z));t.SetLayer(layer);t.SetWidth(p.FromMM(.2));t.SetLocked(True);b.Add(t)
 v=p.PCB_VIA(b);v.SetNet(net);v.SetPosition(vec(*pts[-1]));v.SetWidth(p.FromMM(.55));v.SetDrill(p.FromMM(.25));v.SetLayerPair(p.F_Cu,p.B_Cu);v.SetLocked(True);b.Add(v)
for t in list(b.GetTracks()):
 if t.m_Uuid.AsString()=='f8403e87-67b1-41fa-acbb-f6a41674251b':b.Remove(t)
p.SaveBoard(str(fn),b)
