"""Propose nearest feasible passive placements from native courtyard geometry.
Saved-file inspection only; proposed edits are applied by the MCP layout tool.
"""
import pcbnew as p, json, math
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'designs/light-array'
board=p.LoadBoard(str(root/'hardware/light-array.kicad_pcb'))
MM=lambda n:p.ToMM(n)
def bounds(fp):
 boxes=[s.GetBoundingBox() for s in fp.GraphicalItems() if s.GetLayer() in (p.F_CrtYd,p.B_CrtYd)]
 if not boxes: boxes=[fp.GetBoundingBox(False,False)]
 return [min(MM(b.GetX()) for b in boxes),min(MM(b.GetY()) for b in boxes),max(MM(b.GetRight()) for b in boxes),max(MM(b.GetBottom()) for b in boxes)]
def collide(a,b):return a[0]<b[2]+.08 and a[2]>b[0]-.08 and a[1]<b[3]+.08 and a[3]>b[1]-.08
fps={f.GetReference():f for f in board.GetFootprints()}
fixed={r for r in fps if not r.startswith(('C','R','TP','JP'))} | {'R10','C15'}
placed={p.F_Cu:[],p.B_Cu:[]}
for r in fixed:
 f=fps[r]; b=bounds(f); layers=(p.F_Cu,p.B_Cu) if r=='H5' or any(pad.GetAttribute()!=p.PAD_ATTRIB_SMD for pad in f.Pads()) else (f.GetLayer(),)
 for l in layers:placed[l].append((r,b))
changes=[]
# Supply bypasses first, then feedback network, other components, finally test pads.
order=sorted((r for r in fps if r not in fixed),key=lambda r: (0 if r.startswith('C') else 1 if r in ['R10','R11','R12'] else 2 if r.startswith('R') else 3,int(''.join(filter(str.isdigit,r)))))
for ref in order:
 f=fps[ref]; b=bounds(f); pos=f.GetPosition();x,y=MM(pos.x),MM(pos.y); layer=f.GetLayer()
 candidates=[]
 for dx in range(-48,49):
  for dy in range(-48,49):
   sx,sy=dx*.25,dy*.25; q=[b[0]+sx,b[1]+sy,b[2]+sx,b[3]+sy]
   if q[0]<.45 or q[1]<.45 or q[2]>44.55 or q[3]>44.55:continue
   if any(collide(q,o) for _,o in placed[layer]):continue
   candidates.append((sx*sx+sy*sy,abs(sx)+abs(sy),sx,sy,q))
 if not candidates:raise RuntimeError('No placement for '+ref)
 _,_,sx,sy,q=min(candidates)
 placed[layer].append((ref,q))
 if sx or sy:changes.append({'reference':ref,'x':round(x+sx,4),'y':round(y+sy,4)})
out=root/'reports/packed-placements.json';out.write_text(json.dumps(changes,indent=2));print('Proposed',len(changes),'passive/testpad moves')
print(json.dumps(changes))
