"""Replace KiCad's substrate-only body with a nominal full-thickness PCB envelope.
Component placement and all XY geometry are preserved. Electrical CAD is untouched.
"""
from pathlib import Path
import shutil,json,hashlib
from OCP.STEPControl import STEPControl_Reader,STEPControl_Writer,STEPControl_AsIs
from OCP.IFSelect import IFSelect_RetDone
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_SOLID
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
from OCP.BRepBuilderAPI import BRepBuilderAPI_GTransform
from OCP.BRepTools import BRepTools_ReShape
from OCP.gp import gp_GTrsf
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.StlAPI import StlAPI_Writer
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepPrimAPI import BRepPrimAPI_MakeCylinder
from OCP.BRepAlgoAPI import BRepAlgoAPI_Common
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.gp import gp_Ax2,gp_Pnt,gp_Dir
root=Path(__file__).resolve().parents[1]/'designs/light-array';out=root/'fabrication';source=root/'reports/native-assembly.step'
if not source.exists():shutil.copyfile(out/'light-array-assembly.step',source)
r=STEPControl_Reader();assert r.ReadFile(str(source))==IFSelect_RetDone;r.TransferRoots();assembly=r.OneShape();ex=TopExp_Explorer(assembly,TopAbs_SOLID);boards=[]
while ex.More():
 shape=ex.Current();bb=Bnd_Box();BRepBndLib.Add_s(shape,bb);a=bb.CornerMin();z=bb.CornerMax()
 if abs(z.X()-a.X()-45)<.001 and abs(z.Y()-a.Y()-45)<.001:boards.append((shape,a.Z(),z.Z()))
 ex.Next()
assert len(boards)==1,len(boards)
board,zmin,zmax=boards[0];old_thickness=zmax-zmin
# Ignore bounding-box numerical tolerance when selecting exact substrate dimensions.
zmin=round(zmin,6);zmax=round(zmax,6);center=(zmax+zmin)/2;scale=1.2/(zmax-zmin)
tr=gp_GTrsf();tr.SetValue(3,3,scale);tr.SetValue(3,4,center*(1-scale))
envelope=BRepBuilderAPI_GTransform(board,tr,True).Shape();repl=BRepTools_ReShape();repl.Replace(board,envelope);final=repl.Apply(assembly)
assert BRepCheck_Analyzer(final).IsValid(), 'Assembly STEP must contain valid geometry'
# Independently check that neither the substrate nor any component enters the
# usable central bore, through the entire assembly height (not just its top face).
bore=BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(22.5,-22.5,-20),gp_Dir(0,0,1)),4.49,50).Shape()
intersection=BRepAlgoAPI_Common(final,bore).Shape();props=GProp_GProps();BRepGProp.VolumeProperties_s(intersection,props)
assert abs(props.Mass())<1e-6, ('Component/board blocks the central bore',props.Mass())
(root/'reports/mechanical-solid-audit.json').write_text(json.dumps({'status':'PASS','all_step_geometry_valid':True,'tested_clear_bore_diameter_mm':8.98,'tested_bore_Z_mm':[-20,30],'solid_intersection_volume_mm3':props.Mass(),'pcb_sha256':hashlib.sha256((root/'hardware/light-array.kicad_pcb').read_bytes()).hexdigest()},indent=2))
w=STEPControl_Writer();w.Transfer(final,STEPControl_AsIs);assert w.Write(str(out/'light-array-assembly.step'))==IFSelect_RetDone
for shape,name in [(final,'light-array-assembly.stl'),(envelope,'light-array-bare-board.stl')]:
 BRepMesh_IncrementalMesh(shape,.01,False,.25,True).Perform();writer=StlAPI_Writer();assert writer.Write(shape,str(out/name))
(root/'reports/mechanical-envelope-method.json').write_text(json.dumps(dict(method='Nominal full PCB envelope replacing KiCad substrate body; component positions unchanged',native_substrate_bounds_Z_mm=[zmin,zmax],nominal_pcb_thickness_mm=1.2,nominal_pcb_bounds_Z_mm=[center-.6,center+.6],tolerance_note='Nominal envelope only; allow fabrication, solder and component tolerances plus0.5mm enclosure clearance.'),indent=2))
print('Wrote enclosure assembly and bare-board nominal envelope, thickness1.2mm; components unchanged.')
