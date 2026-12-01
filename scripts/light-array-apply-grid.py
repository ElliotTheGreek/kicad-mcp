import pcbnew as p,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'designs/light-array';fn=root/'hardware/light-array.kicad_pcb';b=p.LoadBoard(str(fn));d=json.loads((root/'reports/grid-route.json').read_text());net=b.FindNet(d['net']);old=[t for t in b.GetTracks() if t.GetNetname()==d['net']];vec=lambda xy:p.VECTOR2I(p.FromMM(xy[0]),p.FromMM(xy[1]))
for s in d['segments']:
 if s['start']==s['end']:continue
 t=p.PCB_TRACK(b);t.SetNet(net);t.SetStart(vec(s['start']));t.SetEnd(vec(s['end']));t.SetLayer(b.GetLayerID(s['layer']));t.SetWidth(p.FromMM(.2));b.Add(t)
for xy in d['vias']:
 v=p.PCB_VIA(b);v.SetNet(net);v.SetPosition(vec(xy));v.SetWidth(p.FromMM(.55));v.SetDrill(p.FromMM(.25));v.SetLayerPair(p.F_Cu,p.B_Cu);b.Add(v)
for t in old:b.Remove(t)
p.SaveBoard(str(fn),b)
