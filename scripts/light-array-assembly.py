import pcbnew as p
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'designs/light-array';b=p.LoadBoard(str(root/'hardware/light-array.kicad_pcb'));vec=lambda x,y:p.VECTOR2I(p.FromMM(x),p.FromMM(y))
for f in b.GetFootprints():
 for item in list(f.GraphicalItems()):
  if isinstance(item,p.PCB_TEXT):item.SetText('')
 r=f.Reference();r.SetVisible(True);r.SetPosition(f.GetPosition());r.SetTextSize(vec(.6,.6));r.SetTextThickness(p.FromMM(.09));r.SetTextAngle(p.EDA_ANGLE(0,p.DEGREES_T));r.SetLayer(p.F_Fab if f.GetLayer()==p.F_Cu else p.B_Fab);f.Value().SetVisible(False)
 ref=f.GetReference();pos=f.GetPosition()
 if ref in ['U1','U2','U3','U4','U5','U6','PD1'] or ref.startswith('D'):
  x,y=p.ToMM(pos.x),p.ToMM(pos.y);r.SetPosition(vec(22.5+(x-22.5)*7.5/11.3,22.5+(y-22.5)*7.5/11.3))
 elif ref.startswith('TP'):r.SetPosition(pos+vec(0,-1.1))
 elif ref in ['J3','J4']:r.SetPosition(pos+vec(-2.2,0))
 elif ref=='J5':r.SetPosition(pos+vec(1.9,-2.1))
 if ref.startswith('D'):
  for pad in f.Pads():
   t=p.PCB_TEXT(b);t.SetText('A' if pad.GetNetname()=='/V5_LED' else 'K');t.SetPosition(pad.GetPosition());t.SetLayer(p.F_Fab);t.SetTextSize(vec(.45,.45));t.SetTextThickness(p.FromMM(.07));b.Add(t)
 if f.GetReference().startswith(('H','TP')):
  for layer in (p.F_Fab,p.B_Fab):
   if f.GetReference()=='H5':continue
   c=p.PCB_SHAPE(b);c.SetShape(p.SHAPE_T_CIRCLE);c.SetLayer(layer);c.SetCenter(f.GetPosition());c.SetEnd(f.GetPosition()+vec(.9 if f.GetReference().startswith('H') else .5,0));c.SetWidth(p.FromMM(.08));c.SetFilled(False);b.Add(c)
for layer,text in [(p.F_Fab,'LIGHT ARRAY C - TOP ASSEMBLY'),(p.B_Fab,'LIGHT ARRAY C - BOTTOM (VIEW FROM BELOW)')]:
 t=p.PCB_TEXT(b);t.SetText(text);t.SetPosition(vec(22.5,-2));t.SetTextSize(vec(.8,.8));t.SetTextThickness(p.FromMM(.12));t.SetLayer(layer);t.SetMirrored(layer==p.B_Fab);b.Add(t)
p.SaveBoard(str(root/'reports/assembly-board.kicad_pcb'),b)
