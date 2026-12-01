from pathlib import Path
import re,struct
import numpy as np
root=Path(__file__).resolve().parents[1]/'designs/light-array/fabrication'
for name in ['light-array-assembly.stl','light-array-bare-board.stl']:
 f=root/name;raw=f.read_bytes()
 if raw[:5]!=b'solid':continue
 v=np.array([[float(x) for x in m] for m in re.findall(r'vertex\s+([\deE+.\-]+)\s+([\deE+.\-]+)\s+([\deE+.\-]+)',raw.decode())]).reshape(-1,3,3)
 n=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]);length=np.linalg.norm(n,axis=1);n[length>0]/=length[length>0,None]
 result=bytearray(b'Light Array C; units mm; nominal PCB envelope'.ljust(80,b' ')+struct.pack('<I',len(v)))
 for normal,tri in zip(n,v):result.extend(struct.pack('<12fH',*normal,*tri.flatten(),0))
 f.write_bytes(result);print(name,len(result),'bytes')
