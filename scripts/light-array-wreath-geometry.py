"""Read the saved PCB, then independently verify the requested Rev B geometry."""
from pathlib import Path
import json,sys,math,hashlib,subprocess
root=Path(__file__).resolve().parents[1]/'designs/light-array'
if '--native' in sys.argv:
 import pcbnew as p
 board=p.LoadBoard(str(root/'hardware/light-array.kicad_pcb'));plan=json.loads((root/'reports/wreath-plan.json').read_text());data={}
 for ref in plan['clockwise_order_from_bottom']:
  f=board.FindFootprintByReference(ref);xy=f.GetPosition();angle=f.GetOrientationDegrees()
  f.SetOrientationDegrees(0);f.SetPosition(p.VECTOR2I(0,0))
  boxes=[s.GetBoundingBox() for s in f.GraphicalItems() if s.GetLayer()==p.F_CrtYd]
  assert boxes,ref
  data[ref]={'x':p.ToMM(xy.x),'y':p.ToMM(xy.y),'rotation':angle,'layer':p.LayerName(f.GetLayer()),'local_courtyard':[min(p.ToMM(a.GetX()) for a in boxes),min(p.ToMM(a.GetY()) for a in boxes),max(p.ToMM(a.GetRight()) for a in boxes),max(p.ToMM(a.GetBottom()) for a in boxes)]}
 h=board.FindFootprintByReference('H5');circles=[s for s in h.GraphicalItems() if isinstance(s,p.PCB_SHAPE) and s.GetLayer()==p.Edge_Cuts];assert len(circles)==1 and circles[0].GetShape()==p.SHAPE_T_CIRCLE
 c=circles[0];out={'hole_diameter_mm':2*p.ToMM(c.GetRadius()),'center_mm':[p.ToMM(c.GetCenter().x),p.ToMM(c.GetCenter().y)],'optical_components':data}
 (root/'reports/optical-actual-geometry.json').write_text(json.dumps(out,indent=2));sys.exit()
from shapely.geometry import box,Point
from shapely.affinity import rotate,translate
native=Path(r'C:\Users\Arcade\AppData\Local\Programs\KiCad\10.0\bin\python.exe')
subprocess.run([str(native),str(Path(__file__).resolve()),'--native'],check=True)
d=json.loads((root/'reports/optical-actual-geometry.json').read_text());plan=json.loads((root/'reports/wreath-plan.json').read_text())
assert d['hole_diameter_mm']==9 and d['center_mm']==[22.5,22.5]
polys={};angles={}
for ref,q in d['optical_components'].items():
 assert q['layer']=='F.Cu';assert abs(math.hypot(q['x']-22.5,q['y']-22.5)-11.3)<1e-4
 polys[ref]=translate(rotate(box(*q['local_courtyard']),-q['rotation'],origin=(0,0)),q['x'],q['y'])
 angles[ref]=(math.degrees(math.atan2(q['y']-22.5,q['x']-22.5))-90)%360
ordered=sorted(angles,key=angles.get)
assert ordered==plan['clockwise_order_from_bottom'],ordered
closest=min((polys[a].distance(polys[b]),a,b) for i,a in enumerate(ordered) for b in ordered[i+1:]);assert closest[0]>.2,closest
hole=Point(22.5,22.5).buffer(4.5,quad_segs=128);gap=min(poly.distance(hole) for poly in polys.values());assert gap>.5
sensors=[i for i,r in enumerate(ordered) if not r.startswith('D')];gaps=[(sensors[(j+1)%len(sensors)]-i-1)%len(ordered) for j,i in enumerate(sensors)]
assert len(sensors)==7 and sum(gaps)==11 and all(n in [1,2] for n in gaps)
out={'status':'PASS','pcb_sha256':hashlib.sha256((root/'hardware/light-array.kicad_pcb').read_bytes()).hexdigest(),'hole_diameter_mm':d['hole_diameter_mm'],'center_mm':d['center_mm'],'optical_center_diameter_mm':22.6,'optical_package_count':18,'sensor_package_count':7,'LED_count':11,'minimum_courtyard_gap_mm':closest[0],'closest_pair':closest[1:],'minimum_courtyard_to_hole_edge_mm':gap,'LEDs_between_neighboring_sensors':gaps,'clockwise_order_from_bottom':ordered,'all_optical_packages_front':True}
(root/'reports/wreath-geometry-audit.json').write_text(json.dumps(out,indent=2));print(json.dumps(out,indent=2))
