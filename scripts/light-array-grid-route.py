import json,heapq,math,time
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from shapely.geometry import Point,LineString,box
root=Path(__file__).resolve().parents[1]/'designs/light-array';d=json.loads((root/'reports/routing-geometry.json').read_text());net='/LED_850nm'
step=.025;N=1801;trace=.2;via=.55;clear=.15;offset=.0125
ims=[Image.new('1',(N,N),0) for _ in range(5)];draw=[ImageDraw.Draw(im) for im in ims]
def paint(geom,indices):
 if geom.is_empty:return
 if geom.geom_type=='MultiPolygon':
  for g in geom.geoms:paint(g,indices)
  return
 pts=[((x-offset)/step,(y-offset)/step) for x,y in geom.exterior.coords]
 for i in indices:draw[i].polygon(pts,fill=1)
# Conservative boundary and all-layer aperture.
for i in range(5):
 margin=.3+(via/2 if i==4 else trace/2)
 draw[i].rectangle((0,0,N-1,N-1),outline=1,width=math.ceil(margin/step)+1)
paint(Point(22.5,22.5).buffer(9.6+trace/2+.01),range(4));paint(Point(22.5,22.5).buffer(9.6+via/2+.01),[4])
for q in d['pads']:
 if q['npth']:
  shape=Point(q['x'],q['y']).buffer(q['drill']/2)
  paint(shape.buffer(.25+trace/2+.005),range(4));paint(shape.buffer(.25+via/2+.005),[4]);continue
 shape=box(*q['bounds'])
 if q['net']!=net:paint(shape.buffer(clear+trace/2+.002),q['layers'])
 paint(shape.buffer((clear if q['net']!=net else .05)+via/2+.002),[4])
for t in d['tracks']:
 if t['net']==net:continue
 shape=Point(*t['start']) if t['via'] else LineString([t['start'],t['end']])
 paint(shape.buffer(t['width']/2+clear+trace/2+.002),range(4) if t['via'] else [t['layer']])
 paint(shape.buffer(t['width']/2+clear+via/2+.002),[4])
obs=np.array([np.asarray(im) for im in ims]);print('Obstacle grid built',flush=True)
def cell(x,y):return round((x-offset)/step),round((y-offset)/step)
def point(x,y):return [round(offset+x*step,5),round(offset+y*step,5)]
source=next(q for q in d['pads'] if q['ref']=='U8' and q['num']=='6');target=next(q for q in d['pads'] if q['ref']=='D4' and q['num']=='1')
sx,sy=cell(source['x'],source['y']);tx,ty=cell(target['x'],target['y']);start=(sx,sy,3);end=(tx,ty,0)
assert not obs[3,sy,sx] and not obs[0,ty,tx],('endpoint blocked',obs[3,sy,sx],obs[0,ty,tx])
def h(x,y,l):return math.hypot(tx-x,ty-y)+(0 if l==0 else 24)
heap=[(h(*start),0,start)];best={start:0};parent={};visited=0;t0=time.monotonic();found=False
dirs=[(1,0,1),(-1,0,1),(0,1,1),(0,-1,1),(1,1,2**.5),(1,-1,2**.5),(-1,1,2**.5),(-1,-1,2**.5)]
while heap:
 _,g,s=heapq.heappop(heap)
 if g!=best.get(s):continue
 visited+=1
 if s==end:found=True;break
 x,y,l=s
 for dx,dy,c in dirs:
  nx,ny=x+dx,y+dy
  if not(0<=nx<N and 0<=ny<N) or obs[l,ny,nx]:continue
  if dx and dy and (obs[l,y,nx] or obs[l,ny,x]):continue
  ns=(nx,ny,l);ng=g+c
  if ng<best.get(ns,math.inf):best[ns]=ng;parent[ns]=s;heapq.heappush(heap,(ng+h(*ns),ng,ns))
 if not obs[4,y,x]:
  for nl in range(4):
   if nl==l:continue
   ns=(x,y,nl);ng=g+80
   if ng<best.get(ns,math.inf):best[ns]=ng;parent[ns]=s;heapq.heappush(heap,(ng+h(*ns),ng,ns))
 if visited%200000==0:print('Expanded',visited,'elapsed',round(time.monotonic()-t0),flush=True)
 if visited>4000000:break
assert found,('No route found',visited)
path=[end]
while path[-1]!=start:path.append(parent[path[-1]])
path.reverse();segments=[];vias=[];last=path[0];direction=None;anchor=last
for cur in path[1:]:
 delta=(cur[0]-last[0],cur[1]-last[1],cur[2]-last[2])
 if delta[2]:
  if anchor!=last:segments.append(dict(start=point(*anchor[:2]),end=point(*last[:2]),layer=d['layers'][last[2]]))
  vias.append(point(*last[:2]));anchor=cur;direction=None
 elif direction is not None and delta!=direction:
  segments.append(dict(start=point(*anchor[:2]),end=point(*last[:2]),layer=d['layers'][last[2]]));anchor=last
 direction=None if delta[2] else delta;last=cur
if anchor!=last:segments.append(dict(start=point(*anchor[:2]),end=point(*last[:2]),layer=d['layers'][last[2]]))
segments.insert(0,dict(start=[source['x'],source['y']],end=point(sx,sy),layer='B.Cu'));segments.append(dict(start=point(tx,ty),end=[target['x'],target['y']],layer='F.Cu'))
(root/'reports/grid-route.json').write_text(json.dumps(dict(net=net,segments=segments,vias=vias,expanded=visited),indent=2));print('Found route:',len(segments),'segments',len(vias),'vias',visited,'nodes',round(time.monotonic()-t0,2),'seconds')
