"""Apply reviewed Rev C netlist changes and prepare the existing board for rerouting."""
import pcbnew as p,json,shutil
from pathlib import Path
r=Path(__file__).resolve().parents[1]/'designs/light-array';hw=r/'hardware';fn=hw/'light-array.kicad_pcb';review=r/'review-2026-11-30'
backup=review/'rev-b-before-electrical-review.kicad_pcb';assert not backup.exists();shutil.copy2(fn,backup)
b=p.LoadBoard(str(fn));plan=json.loads((review/'revc-additions.json').read_text());std=Path('C:/Users/Arcade/AppData/Local/Programs/KiCad/10.0/share/kicad')
v=lambda x,y:p.VECTOR2I(p.FromMM(x),p.FromMM(y))
for t in list(b.GetTracks()):b.Delete(t)
for ref in ['Q1','Q2']:b.Delete(b.FindFootprintByReference(ref))
n=p.NETINFO_ITEM(b,'/I2C_BIAS');b.Add(n)
# TI DCT0008A manufacturer land pattern, datasheet PDF p29: 1.1 x 0.4 lands,
# 3.8 mm row-center spacing and 0.65 mm pitch. Standard model is a nominal envelope.
source=std/'footprints/Package_SO.pretty';f=p.FootprintLoad(str(source),'SSOP-8_2.95x2.8mm_P0.65mm')
f.SetFPID(p.LIB_ID('LightArray','TI_DCT0008A_SSOP8'));f.SetValue('PCA9306DCTR');f.SetLibDescription('TI PCA9306 DCT0008A recommended layout PDF p29: 1.1x0.4 mm lands, 3.8 mm row pitch, 0.65 mm lead pitch')
for q in f.Pads():
 k=int(q.GetNumber());q.SetOrientationDegrees(0);q.SetSize(v(1.1,.4));q.SetPosition(v(-1.9 if k<=4 else 1.9,(-.975+(k-1)*.65) if k<=4 else (.975-(k-5)*.65)))
for directory in [hw/'LightArray.pretty',r/'library-source/LightArray.pretty']:p.FootprintSave(str(directory),f)
for a in plan['additions']:
 library,name=a['footprint'].split(':');folder=hw/'LightArray.pretty' if library=='LightArray' else std/'footprints'/f'{library}.pretty'
 f=p.FootprintLoad(str(folder),name);assert f
 f.SetReference(a['reference']);f.SetValue(a['value']);f.SetFPID(p.LIB_ID(library,name));f.SetPath(p.KIID_PATH('/'+plan['sheet_uuid']+'/'+a['uuid']))
 b.Add(f);f.SetPosition(v(a['x'],a['y']));f.Flip(f.GetPosition(),p.FLIP_DIRECTION_LEFT_RIGHT);f.SetOrientationDegrees(a['rotation']);f.Reference().SetVisible(False);f.Value().SetVisible(False)
 for q in f.Pads():q.SetNet(b.FindNet('/'+a['nets'][q.GetNumber()]))
 for m in f.Models():
  source=Path(m.m_Filename.replace('${KICAD10_3DMODEL_DIR}',str(std/'3dmodels')));dest=hw/'LightArray.3dshapes'/source.name
  if not dest.exists():shutil.copy2(source,dest)
  m.m_Filename='${KIPRJMOD}/LightArray.3dshapes/'+source.name
for ref,value in plan['changes'].items():b.FindFootprintByReference(ref).SetValue(value)
for ref,x,y in [('R18',29,26.25),('R19',29,24.5)]:
 f=b.FindFootprintByReference(ref);f.SetPosition(v(x,y));f.SetOrientationDegrees(0)
for t in b.GetDrawings():
 if isinstance(t,p.PCB_TEXT):t.SetText(t.GetText().replace('LIGHT ARRAY B','LIGHT ARRAY C'))
b.GetTitleBlock().SetRevision('C');p.SaveBoard(str(fn),b)
print('Rev C PCB ready for placement check and reroute:',len(list(b.GetFootprints())),'footprints')
