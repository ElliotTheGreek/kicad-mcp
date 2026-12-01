from pathlib import Path
import json,hashlib,re,trimesh,numpy as np
from OCP.STEPControl import STEPControl_Reader
from OCP.IFSelect import IFSelect_RetDone
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
from OCP.BRepCheck import BRepCheck_Analyzer
r=Path(__file__).resolve().parents[1]/'designs/gas-array-fan'
stl=r/'fabrication/gas-array-assembly.stl';step=r/'fabrication/gas-array.step'
source=(r/'hardware/gas-array.kicad_pcb').read_text()
sgp=re.search(r'\(model\s+"[^\"]*SGP4x\.step".*?\(rotate\s+\(xyz\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)',source,re.S)
assert sgp and tuple(map(float,sgp.groups()))==(-90,0,0),'SGP model must face up with pin1 top-left'
m=trimesh.load_mesh(stl)
assert np.isfinite(m.vertices).all() and len(m.faces)>1000
assert np.allclose(m.extents[:2],[40,14],atol=.02)
s=STEPControl_Reader();assert s.ReadFile(str(step))==IFSelect_RetDone
s.TransferRoots();shape=s.OneShape();box=Bnd_Box();BRepBndLib.Add_s(shape,box)
lo,hi=box.CornerMin(),box.CornerMax()
valid=BRepCheck_Analyzer(shape).IsValid();assert valid
report={'stl':{'triangles':len(m.faces),'bounds_mm':m.bounds.tolist(),'extents_mm':m.extents.tolist(),'finite':True,'consistent_winding':bool(m.is_winding_consistent),'watertight':bool(m.is_watertight)},'step':{'valid_shape':valid,'bounds_mm':[lo.X(),lo.Y(),lo.Z(),hi.X(),hi.Y(),hi.Z()]},'intended_use':'Assembly visualization and mechanical planning; STL contains separate touching/overlapping solids, not a single printable enclosure. STEP is preferred for CAD. ENS160 and L1 use simplified nominal envelopes. No cables, screws or fan included.','source_pcb_sha256':hashlib.sha256((r/'hardware/gas-array.kicad_pcb').read_bytes()).hexdigest(),'files_sha256':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in [stl,step]}}
report['sgp_model_orientation_verified']=True
report['sgp_model_note']='Shared manufacturer SGP4x envelope has cosmetic SGP40 lettering; BOM device remains SGP41-D-R4.'
(r/'reports/assembly-envelope.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
