"""Generate clearly identified nominal component envelopes, not optical CAD models."""
from pathlib import Path
import json
from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox,BRepPrimAPI_MakeCylinder
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
from OCP.gp import gp_Pnt,gp_Ax2,gp_Dir
from OCP.STEPControl import STEPControl_Writer,STEPControl_AsIs
from OCP.IFSelect import IFSelect_RetDone
root=Path(__file__).resolve().parents[1]/'designs/light-array'
out=root/'hardware/LightArray.3dshapes';out.mkdir(exist_ok=True)
specs=[
 ('AS7343-envelope',2,3.1,1,None,['U4']),
 ('AS7265x-envelope',4.7,4.5,2.5,[-.01,.388,.375],['U1','U2','U3']),
 ('LTR390-envelope',2,2,1,[-.35,0,.14],['U5']),
 ('VCNL4040-envelope',2,4,1.1,[0,-1.45,.55],['U6']),
 ('InGaAs-envelope',3,3,1.5,[0,0,.6],['PD1']),
 ('VLMU1610-envelope',1.6,1.6,1.4,None,['D1']),
 ('VLMU3100-envelope',3.5,2.8,1.9,None,['D2']),
 ('Marktech1206-envelope',3.2,1.6,1.2,None,['D6','D7','D8','D9','D10']),
 ('Marktech1650-envelope',3.5,2.7,1.9,None,['D11']),
]
manifest=[]
for name,w,d,h,ap,refs in specs:
 body=BRepPrimAPI_MakeBox(gp_Pnt(-w/2,-d/2,0),w,d,h).Shape()
 if ap:
  x,y,r=ap;cut=BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(x,y,h-.15),gp_Dir(0,0,1)),r,.2).Shape();body=BRepAlgoAPI_Cut(body,cut).Shape()
 writer=STEPControl_Writer();writer.Transfer(body,STEPControl_AsIs);assert writer.Write(str(out/(name+'.step')))==IFSelect_RetDone
 manifest.append(dict(file=name+'.step',references=refs,width_mm=w,depth_mm=d,height_mm=h,type='simplified nominal envelope'))
(root/'reports/custom-model-manifest.json').write_text(json.dumps(manifest,indent=2))
print('Generated',len(specs),'component envelopes. Allow at least 0.5 mm enclosure clearance plus assembly tolerance.')
