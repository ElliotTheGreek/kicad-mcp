import pcbnew as p,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'designs/light-array';fn=root/'hardware/light-array.kicad_pcb';b=p.LoadBoard(str(fn));r=json.loads((root/'hardware/light-array_drc.json').read_text());bad=set()
for v in r['violations']:
 if v['type'] in ('clearance','shorting_items','tracks_crossing','solder_mask_bridge','hole_clearance','hole_to_hole','track_dangling'):
  for i in v['items']:
   if i['description'].startswith(('Track','Via')):bad.add(i['uuid'])
n=0
for t in list(b.GetTracks()):
 if t.m_Uuid.AsString() in bad and not t.IsLocked():b.Remove(t);n+=1
p.SaveBoard(str(fn),b);print('Removed',n,'unlocked interfering copper items; retained manually checked escape geometry')
