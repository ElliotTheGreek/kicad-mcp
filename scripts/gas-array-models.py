from pathlib import Path
from OCP.STEPControl import STEPControl_Reader, STEPControl_Writer, STEPControl_AsIs
from OCP.IFSelect import IFSelect_RetDone
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_SOLID
from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox, BRepPrimAPI_MakeCylinder
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
from OCP.BRep import BRep_Builder
from OCP.TopoDS import TopoDS_Compound
from OCP.gp import gp_Pnt,gp_Ax2,gp_Dir
p=Path('designs/gas-array/hardware/GasArray.3dshapes')
r=STEPControl_Reader();assert r.ReadFile(str(p/'SGP4x.step'))==IFSelect_RetDone;r.TransferRoots();sgp=r.OneShape()
b=Bnd_Box();BRepBndLib.Add_s(sgp,b);print('SGP4x bounds',(b.CornerMin().X(), b.CornerMin().Y(), b.CornerMin().Z(), b.CornerMax().X(), b.CornerMax().Y(), b.CornerMax().Z()))
e=TopExp_Explorer(sgp,TopAbs_SOLID)
while e.More():
 b=Bnd_Box();BRepBndLib.Add_s(e.Current(),b);print('solid',(b.CornerMin().X(), b.CornerMin().Y(), b.CornerMin().Z(), b.CornerMax().X(), b.CornerMax().Y(), b.CornerMax().Z()));e.Next()
# ENS160 dimensions from datasheet v1.3 pp39-40. Simplified package envelope, not a manufacturer model.
body=BRepPrimAPI_MakeBox(gp_Pnt(-1.5,-1.5,.05),3,3,.85).Shape()
vent=BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(-.7,.7,.7),gp_Dir(0,0,1)),.15,.3).Shape()
body=BRepAlgoAPI_Cut(body,vent).Shape()
assembly=TopoDS_Compound();builder=BRep_Builder();builder.MakeCompound(assembly);builder.Add(assembly,body)
for x,y in [(-1.05,1.05),(-1.05,0),(-1.05,-1.05),(0,-1.05),(1.05,-1.05),(1.05,0),(1.05,1.05),(0,1.05),(0,0)]:
 builder.Add(assembly,BRepPrimAPI_MakeBox(gp_Pnt(x-.375,y-.375,0),.75,.75,.05).Shape())
w=STEPControl_Writer();w.Transfer(assembly,STEPControl_AsIs);assert w.Write(str(p/'ENS160-envelope.step'))==IFSelect_RetDone
print('Wrote simplified ENS160 envelope')

