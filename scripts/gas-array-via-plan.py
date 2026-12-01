"""Plan local via escapes from solderable component pads using conservative geometry.

No CAD is edited here. KiCad DRC remains authoritative after applying the plan.
"""
import json,math,heapq
from pathlib import Path
from shapely.geometry import Point,LineString,box
from shapely.affinity import rotate,translate
from shapely.ops import unary_union

root=Path(__file__).resolve().parents[1]/'designs/gas-array-fan'
out=root/'reports/deep-review'
b=json.loads((out/'actual-board.json').read_text())
d=json.loads((out/'physical-details.json').read_text())
layers=['F.Cu','In1.Cu','In2.Cu','B.Cu']
def xy(t,key='start'):return (t[key]['x'],t[key]['y'])
pads=[]
for p in d['pad_details']:
 if not any(l in p['layers'] for l in layers):continue
 w,h=p['size_mm'];x,y=p['xy_mm']
 shape=translate(rotate(box(-w/2,-h/2,w/2,h/2),-p['rotation']),x,y)
 if p['ref'].startswith('H'):shape=Point(x,y).buffer(.9+.9-.15)
 pads.append((p,shape))
def copper(t):
 return Point(xy(t)).buffer(t['width']/2) if t['type']=='via' else LineString([xy(t),xy(t,'end')]).buffer(t['width']/2)
trackshapes={t['uuid']:copper(t) for t in b['tracks']}
plan=[];failed=[]
for v in [t for t in b['tracks'] if t['type']=='via']:
 origin=xy(v);hole=Point(origin).buffer(v['drill']/2)
 affected=[p['ref']+'.'+p['pad'] for p,s in pads if not p['ref'].startswith(('TP','H','J3')) and hole.distance(s)<.15]
 if not affected:continue
 used=set()
 for t in b['tracks']:
  if t['type']=='track' and t['net']==v['net'] and trackshapes[t['uuid']].distance(Point(origin))<.001:used.add(t['layer'])
 for p,s in pads:
  if p['net']==v['net'] and s.distance(Point(origin))<v['width']/2:
   used.update(set(p['layers'])&set(layers))
 # Clearance excludes filled zones, which KiCad refills after each change.
 obstacles={l:unary_union([s for p,s in pads if l in p['layers'] and p['net']!=v['net']]+[trackshapes[t['uuid']] for t in b['tracks'] if t['uuid']!=v['uuid'] and t['net']!=v['net'] and (t['type']=='via' or t['layer']==l)]) for l in layers}
 via_obstacle=unary_union(list(obstacles.values())).buffer(.15+v['width']/2+.003)
 solder_obstacle=unary_union([s for p,s in pads if not p['ref'].startswith(('TP','H','J3'))]).buffer(.15+v['drill']/2+.003)
 candidates=[]
 for a in range(-35,36):
  for c in range(-35,36):
   p=(round(origin[0]+a*.1,4),round(origin[1]+c*.1,4))
   if a==c==0 or not(.61<p[0]<39.39 and .61<p[1]<13.39):continue
   candidates.append(p)
 candidates.sort(key=lambda p:math.dist(p,origin))
 selected=None;paths=None
 for p in candidates:
  pt=Point(p)
  if via_obstacle.intersects(pt) or solder_obstacle.intersects(pt):continue
  line=LineString([origin,p]).buffer(.1)
  if any(line.distance(obstacles[l])<.1501 for l in used):continue
  selected=p;paths={l:[origin,p] for l in used};break
 if selected is None:
  # Local doglegs can escape pads without pulling existing, correct routing.
  grids={};parents={};distances={}
  for l in used:
   obstruction=obstacles[l].buffer(.2501)
   valid=set()
   for a in range(-35,36):
    for c in range(-35,36):
     p=(round(origin[0]+a*.1,4),round(origin[1]+c*.1,4))
     if .41<p[0]<39.59 and .41<p[1]<13.59 and not obstruction.intersects(Point(p)):valid.add((a,c))
   dist={(0,0):0};parent={};q=[(0,(0,0))]
   while q:
    score,n=heapq.heappop(q)
    if score>dist[n]:continue
    for da,dc in [(1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)]:
     nxt=(n[0]+da,n[1]+dc)
     if nxt not in valid:continue
     cost=score+math.hypot(da,dc)
     if cost>=dist.get(nxt,1e10):continue
     a=(origin[0]+n[0]*.1,origin[1]+n[1]*.1);c=(origin[0]+nxt[0]*.1,origin[1]+nxt[1]*.1)
     if obstruction.intersects(LineString([a,c])):continue
     dist[nxt]=cost;parent[nxt]=n;heapq.heappush(q,(cost,nxt))
   grids[l]=valid;parents[l]=parent;distances[l]=dist
  reachable=set.intersection(*(set(x) for x in distances.values()))
  reachable.discard((0,0))
  for n in sorted(reachable,key=lambda n:sum(distances[l][n] for l in used)):
   p=(round(origin[0]+n[0]*.1,4),round(origin[1]+n[1]*.1,4));pt=Point(p)
   if not(.61<p[0]<39.39 and .61<p[1]<13.39) or via_obstacle.intersects(pt) or solder_obstacle.intersects(pt):continue
   selected=p;paths={}
   for l in used:
    chain=[n];cur=n
    while cur!=(0,0):cur=parents[l][cur];chain.append(cur)
    chain.reverse();simple=[chain[0]]
    for i in range(1,len(chain)-1):
     a,c,e=chain[i-1:i+2]
     if (c[0]-a[0],c[1]-a[1])!=(e[0]-c[0],e[1]-c[1]):simple.append(c)
    simple.append(chain[-1]);paths[l]=[(round(origin[0]+a*.1,4),round(origin[1]+c*.1,4)) for a,c in simple]
   break
 if selected is None:
  failed.append({'uuid':v['uuid'],'origin':origin,'net':v['net'],'pads':affected,'layers':sorted(used)})
 else:
  new={'uuid':v['uuid'],'net':v['net'],'origin':origin,'target':selected,'width':v['width'],'drill':v['drill'],'layers':sorted(used),'paths':paths,'pads':affected}
  plan.append(new)
  v['start']={'x':selected[0],'y':selected[1]};v['end']=v['start'];trackshapes[v['uuid']]=copper(v)
  for l,pts in paths.items():
   for a,c in zip(pts,pts[1:]):
    t={'uuid':'planned-'+str(len(b['tracks'])),'type':'track','net':v['net'],'layer':l,'start':{'x':a[0],'y':a[1]},'end':{'x':c[0],'y':c[1]},'width':.2}
    b['tracks'].append(t);trackshapes[t['uuid']]=copper(t)
result={'moves':plan,'unresolved':failed}
(out/'via-escape-plan.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result,indent=2))
