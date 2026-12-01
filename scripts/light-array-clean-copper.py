import pcbnew as p,json,re
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'designs/light-array';fn=root/'hardware/light-array.kicad_pcb'
b=p.LoadBoard(str(fn));r=json.loads((root/'hardware/light-array_drc.json').read_text());nets=set()
for v in r['violations']:
 if v['type'] in ('items_not_allowed','shorting_items','hole_clearance','solder_mask_bridge','track_dangling','via_dangling'):
  for i in v['items']:
   m=re.search(r'\[(/[^\]]+)\]',i['description'])
   if m:nets.add(m[1])
layers=p.LSET()
for layer in (p.F_Cu,p.In1_Cu,p.In2_Cu,p.B_Cu):layers.AddLayer(layer)
for z in b.Zones():
 if z.GetIsRuleArea():z.SetLayerSet(layers)
n=0
for t in list(b.GetTracks()):
 if t.GetNetname() in nets:b.Remove(t);n+=1
p.SaveBoard(str(fn),b);print('Cleared',n,'segments/vias on',sorted(nets))
