from pathlib import Path
import pcbnew as p,shutil
r=Path(__file__).resolve().parents[1]/'designs/light-array';fn=r/'hardware/light-array.kicad_pcb';b=p.LoadBoard(str(fn));v=lambda x,y:p.VECTOR2I(p.FromMM(x),p.FromMM(y))
shutil.copy2(fn,r/'review-2026-11-30/revc-before-optical-land-review.kicad_pcb')
for ref,name,w,h,pitch in [('D2','VLMU3100_A1K2',1.25,2.4,3.2),('D3','VLMW1300',.8,.8,1.5),('D4','VSMY18_19',1,1.2,1.6),('D5','VSMY18_19',1,1.2,1.6)]:
 f=b.FindFootprintByReference(ref);pos=f.GetPosition();angle=f.GetOrientationDegrees();f.SetOrientationDegrees(0);f.SetPosition(v(0,0))
 for q in f.Pads():
  num=q.GetNumber();q.SetOrientationDegrees(0);q.SetPosition(v(-pitch/2 if num=='1' else pitch/2,0));q.SetSize(v(w,h))
  if ref=='D2':q.SetNumber('2' if num=='1' else '1')
 f.SetFPID(p.LIB_ID('LightArray',name));f.SetLibDescription('Vishay manufacturer recommended solder lands; '+('pin1=A/right, pin2=K/left' if ref=='D2' else 'KiCad pad1=K/left, pad2=A/right; observe assembly polarity drawing'))
 # Save a clean reusable front-view footprint at the origin; net assignments are stripped by FootprintSave.
 for directory in [r/'hardware/LightArray.pretty',r/'library-source/LightArray.pretty']:p.FootprintSave(str(directory),f)
 f.SetPosition(pos);f.SetOrientationDegrees(angle)
p.ZONE_FILLER(b).Fill(b.Zones());p.SaveBoard(str(fn),b)
print('D2-D5 now use exact manufacturer land sizes and center spacing; tracks retained for native connectivity recheck.')
