"""Pack the seven optical sensors and eleven emitters on a common circle."""
from pathlib import Path
import json, math
import numpy as np
from scipy.optimize import minimize
from shapely.geometry import box, Point
from shapely.affinity import rotate, translate

root=Path(__file__).resolve().parents[1]/'designs/light-array'
geometry=json.loads((root/'reports/optical-local-geometry.json').read_text())
order=['PD1','D10','D9','U6','D8','U5','D1','D2','U1','D3','U2','D4','D5','U3','D6','U4','D7','D11']
n=len(order)
def rotation(ref,angle):
    if ref=='PD1':return 0
    return -angle+(90 if ref in ['U4','U5','U6'] else 0)
def polygons(x):
    radius=x[0];angles=np.r_[90,x[1:]]
    return [translate(rotate(box(*geometry[r]['bbox']),-rotation(r,a),origin=(0,0)),radius*math.cos(math.radians(a)),radius*math.sin(math.radians(a))) for r,a in zip(order,angles)]
def constraint(x):
    pp=polygons(x);aa=np.r_[90,x[1:],450]
    gaps=[pp[i].distance(pp[(i+1)%n])-.22 for i in range(n)]
    return np.r_[gaps,np.diff(aa)-7]
# Conservative angular wedges are used only to provide an initially valid layout.
radius=12
width=[]
for ref in order:
    b=geometry[ref]['bbox'];hx=(b[2]-b[0])/2;hy=(b[3]-b[1])/2
    radial,tangent=(hy,hx) if ref in ['PD1','U4','U5','U6'] else (hx,hy)
    width.append(math.degrees(2*math.atan((tangent+.15)/(radius-radial))))
gaps=[(width[i]+width[(i+1)%n])/2 for i in range(n)]
slack=(360-sum(gaps))/n
angles=np.r_[90,90+np.cumsum(np.array(gaps[:-1])+slack)]
x=np.r_[radius,angles[1:]]
res=minimize(lambda z:z[0],x,method='SLSQP',bounds=[(8,12)]+[(95,445)]*(n-1),constraints=[{'type':'ineq','fun':constraint}],options={'maxiter':400,'ftol':1e-9})
assert res.success,res.message
# Add manufacturing/layout margin and round placement angles for assembly clarity.
x=res.x.copy();x[0]=math.ceil((x[0]+.25)*10)/10;x[1:]=np.round(x[1:])
while min(constraint(x))<0:x[0]=round(x[0]+.1,1)
assert min(constraint(x))>=-.001,constraint(x)
pp=polygons(x);angles=np.r_[90,x[1:]]
assert min(pp[i].distance(pp[j]) for i in range(n) for j in range(i+1,n))>.2
assert min(g.distance(Point(0,0)) for g in pp)>5.0
placements=[]
for r,a in zip(order,angles):
    placements.append({'reference':r,'x':round(22.5+x[0]*math.cos(math.radians(a)),5),'y':round(22.5+x[0]*math.sin(math.radians(a)),5),'rotation':float(rotation(r,a)%360),'layer':'F.Cu'})
out={'hole_diameter_mm':9,'center_mm':[22.5,22.5],'optical_center_radius_mm':float(x[0]),'optical_center_diameter_mm':float(2*x[0]),'minimum_courtyard_gap_mm':min(pp[i].distance(pp[j]) for i in range(n) for j in range(i+1,n)),'nearest_courtyard_to_center_mm':min(g.distance(Point(0,0)) for g in pp),'clockwise_order_from_bottom':order,'placements':placements}
(root/'reports/wreath-plan.json').write_text(json.dumps(out,indent=2));print(json.dumps(out,indent=2))
