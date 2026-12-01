from pathlib import Path
import re,json,math,struct
import numpy as np
root=Path(__file__).resolve().parents[1]/'designs/light-array';result={}
for name in ['light-array-bare-board.stl','light-array-assembly.stl']:
 raw=(root/'fabrication'/name).read_bytes()
 if raw[:5]==b'solid':v=np.array([[float(x) for x in m] for m in re.findall(r'vertex\s+([\deE+.\-]+)\s+([\deE+.\-]+)\s+([\deE+.\-]+)',raw.decode())])
 else:
  count=struct.unpack_from('<I',raw,80)[0];assert len(raw)==84+50*count
  v=np.array([struct.unpack_from('<12fH',raw,84+50*i)[3:12] for i in range(count)]).reshape(-1,3)
 assert len(v)>0 and len(v)%3==0
 triangles=v.reshape(-1,3,3);lo=v.min(axis=0);hi=v.max(axis=0)
 record=dict(triangles=len(triangles),minimum_mm=lo.tolist(),maximum_mm=hi.tolist(),size_mm=(hi-lo).tolist())
 if 'bare-board' in name:
  assert np.allclose(hi-lo,[45,45,1.2],atol=1e-4),record
  center=(lo[:2]+hi[:2])/2
  top=triangles[np.all(np.isclose(triangles[:,:,2],hi[2]),axis=1)][:,:,:2]
  def covered(pt):
   a,b,c=top[:,0,:],top[:,1,:],top[:,2,:]
   cross=lambda u,v:u[:,0]*v[:,1]-u[:,1]*v[:,0]
   d1=cross(b-a,pt-a);d2=cross(c-b,pt-b);d3=cross(a-c,pt-c)
   return np.any(((d1>1e-7)&(d2>1e-7)&(d3>1e-7))|((d1< -1e-7)&(d2< -1e-7)&(d3< -1e-7)))
  tested=0
  for x in np.arange(-4,4.1,.5):
   for y in np.arange(-4,4.1,.5):
    if x*x+y*y<4.4**2:assert not covered(center+[x,y]),(x,y);tested+=1
  record['central_opening_empty_test_points']=tested
  volume=abs(np.sum(np.einsum('ij,ij->i',triangles[:,0,:],np.cross(triangles[:,1,:],triangles[:,2,:])))/6)
  expected=(45*45-math.pi*4.5**2-4*math.pi*.9**2-10*math.pi*.325**2-2*math.pi*.5**2)*1.2
  assert abs(volume-expected)<1.0,(volume,expected)
  record['mesh_volume_mm3']=volume;record['analytical_volume_mm3']=expected
 result[name]=record
(root/'reports/model-audit.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2))
