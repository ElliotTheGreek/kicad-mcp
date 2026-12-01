"""Prepare an isolated PCB candidate with real capacitor and via-escape fixes."""
import json,math,os
from pathlib import Path
import pcbnew as k
root=Path(__file__).resolve().parents[1]/'designs/gas-array-fan'
out=root/'reports/deep-review'
p=out/'revised/hardware/gas-array.kicad_pcb'
b=k.LoadBoard(str(p))
for z in b.Zones():z.UnFill()
for f in list(b.GetFootprints()):
 ref=f.GetReference()
 if ref in ['C9','C10']:
  lib=Path(os.environ['LOCALAPPDATA'])/'Programs/KiCad/10.0/share/kicad/footprints/Capacitor_SMD.pretty'
  n=k.FootprintLoad(str(lib),'C_0603_1608Metric')
  n.SetFPID(k.LIB_ID('Capacitor_SMD','C_0603_1608Metric'))
  n.SetReference(ref);n.SetValue('4.7uF');n.SetPath(f.GetPath());n.SetUuid(f.m_Uuid)
  n.SetPosition(k.VECTOR2I(k.FromMM(8.7 if ref=='C9' else 15.3),k.FromMM(10.2 if ref=='C9' else 10.7)));n.SetOrientation(f.GetOrientation())
  for np in n.Pads():np.SetNet(next(op.GetNet() for op in f.Pads() if op.GetNumber()==np.GetNumber()))
  for new,old in [(n.Reference(),f.Reference()),(n.Value(),f.Value())]:
   new.SetPosition(old.GetPosition());new.SetTextAngle(old.GetTextAngle());new.SetTextSize(old.GetTextSize());new.SetTextThickness(old.GetTextThickness());new.SetVisible(old.IsVisible())
  b.Add(n);b.Delete(f)
 elif ref in ['C20','C21']:f.SetValue('22uF')

# Retain the deliberately designed power loops and local sensor bypass traces;
# re-route the ordinary interconnect with explicit no-via-in-SMT-land rules.
removed_tracks=0
for t in list(b.GetTracks()):
 net=t.GetNetname();layer=b.GetLayerName(t.GetLayer())
 sx,sy=t.GetStart().x/1e6,t.GetStart().y/1e6;ex,ey=t.GetEnd().x/1e6,t.GetEnd().y/1e6
 via=isinstance(t,k.PCB_VIA)
 keep=(net in ['/FAN_SW','/FAN_FB','/FAN_VIN'] or
       (net=='/FAN_5V' and not via and layer=='B.Cu' and max(sx,ex)<21 and max(sy,ey)<9) or
       (net=='/GND' and (via or (layer=='B.Cu' and t.GetWidth()/1e6>=.3))) or
       (net in ['/V1V8','/V3V3'] and not via and layer=='F.Cu' and t.GetWidth()/1e6==.25) or
       (net=='/GND' and not via and layer=='F.Cu' and ((abs(sx-20)<.001 and abs(ex-20)<.001 and 8.94<min(sy,ey) and max(sy,ey)<10.01) or (abs(sy-10)<.001 and abs(ey-10)<.001 and 10.84<min(sx,ex) and max(sx,ex)<12.01))))
 if not keep:b.Delete(t);removed_tracks+=1
 else:
  if net=='/FAN_VIN':
   for getter,setter in [(t.GetStart,t.SetStart),(t.GetEnd,t.SetEnd)]:
    q=getter()
    if abs(q.x/1e6-13.8)<.001 and abs(q.y/1e6-8.3)<.001:setter(k.VECTOR2I(k.FromMM(13.4),q.y))
  t.SetLocked(True)
removed=[]
for v in list(b.GetTracks()):
 if not isinstance(v,k.PCB_VIA):continue
 hits=[]
 for f in b.GetFootprints():
  if f.GetReference().startswith(('TP','H')) or f.GetReference()=='J3':continue
  for pad in f.Pads():
   if pad.GetAttribute()==k.PAD_ATTRIB_SMD and pad.HitTest(v.GetPosition(),int(k.FromMM(.45))):hits.append(f.GetReference()+'.'+pad.GetNumber())
 if hits:
  removed.append({'uuid':v.m_Uuid.AsString(),'net':v.GetNetname(),'pads':hits});b.Delete(v)

# Persist explicit via-only keepouts over every placed SMT land. This is also
# exported to Specctra, so future routing cannot silently reintroduce via-in-pad.
count=0
for f in b.GetFootprints():
 if f.GetReference().startswith(('TP','H')) or f.GetReference()=='J3':continue
 for pad in f.Pads():
  if pad.GetAttribute()!=k.PAD_ATTRIB_SMD or not(pad.IsOnLayer(k.F_Cu) or pad.IsOnLayer(k.B_Cu)):continue
  z=k.ZONE(b);z.SetIsRuleArea(True);z.SetDoNotAllowVias(True);z.SetDoNotAllowTracks(False);z.SetDoNotAllowPads(False);z.SetDoNotAllowZoneFills(False);z.SetDoNotAllowFootprints(False)
  z.SetLayer(k.B_Cu if f.IsFlipped() else k.F_Cu);z.SetZoneName('NO_VIA_'+f.GetReference()+'_'+pad.GetNumber())
  x,y=pad.GetPosition().x,pad.GetPosition().y;w,h=pad.GetSize().x/2,pad.GetSize().y/2;a=-math.radians(pad.GetOrientationDegrees())
  poly=z.Outline();poly.NewOutline()
  for dx,dy in [(-w,-h),(w,-h),(w,h),(-w,h)]:poly.Append(round(x+dx*math.cos(a)-dy*math.sin(a)),round(y+dx*math.sin(a)+dy*math.cos(a)))
  b.Add(z);count+=1
assert k.SaveBoard(str(p),b,True)
(out/'revision-preparation.json').write_text(json.dumps({'capacitors_changed':['C9','C10','C20','C21'],'vias_removed':removed,'via_only_rule_areas':count},indent=2))
print(json.dumps({'tracks_or_vias_removed':removed_tracks,'extra_vias_removed':len(removed),'rule_areas':count}))
