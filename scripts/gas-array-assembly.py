"""Generate an assembly-only annotated copy. Never modifies the electrical source PCB."""
from pathlib import Path
import os
import pcbnew as pcb
root=Path(__file__).resolve().parents[1]/os.environ.get('GAS_ARRAY_DIR','designs/gas-array')
fan=os.environ.get('GAS_ARRAY_FAN')=='1'
b=pcb.LoadBoard(str(root/'hardware/gas-array.kicad_pcb'))
rev=b.GetTitleBlock().GetRevision() or ('B' if fan else 'A')
for d in list(b.GetDrawings()):
    if isinstance(d,pcb.PCB_TEXT):b.Delete(d)
for f in b.GetFootprints():
    for g in list(f.GraphicalItems()):
        if isinstance(g,pcb.PCB_TEXT):f.Delete(g)
    r=f.Reference();r.SetVisible(True);r.SetPosition(f.GetPosition());r.SetTextSize(pcb.VECTOR2I(pcb.FromMM(.65),pcb.FromMM(.65)))
    r.SetTextThickness(pcb.FromMM(.10));r.SetTextAngle(pcb.EDA_ANGLE(0,pcb.DEGREES_T))
    r.SetLayer(pcb.F_Fab if f.GetLayer()==pcb.F_Cu else pcb.B_Fab)
    positions={'C1':(9.1,4),'C2':(12.4,8),'C3':(17.1,4),'C4':(20.4,8),'C5':(25.1,4),'C6':(28.4,8),'C7':(25.1,12.4),'C9':(9.1,11.4),'C10':(14.8,11.4),'C12':(22.5,12.4),'R1':(9.1,7.5),'C8':(30.1,12.6),'C13':(21.3,4.7),'C14':(7.5,2.9),'C16':(2.2,7),'R2':(23,2.7),'R3':(25.1,2.7),'R4':(29.3,6),'R5':(29.3,8),'R6':(25,10.4),'R7':(15,4.6),'R8':(15,9.4),'TP1':(17,5.9),'TP2':(19,5.9),'TP3':(22,10.2),'TP4':(31,8.1),'TP5':(31,2.6),'TP6':(17,10.2),'TP7':(19,10.2)}
    if fan:
        positions.update({'C13':(22,4.7),'R7':(17,8.35),'R8':(17.7,9.55),'TP1':(23,13.4),'TP2':(25.2,13.4),'TP3':(27.4,13.4),'TP4':(30,13.8),'TP5':(31.8,1.5),'TP6':(34.2,3),'TP7':(33.7,13.5),'C19':(13.8,7),'C20':(19.9,6.2),'C21':(33.5,10.6),'C23':(21.3,1.5),'R13':(19.8,8.2),'R14':(19.8,10.25),'R13':(19.8,7.35),'R7':(16.65,7.7),'R8':(17.7,10.4),'R12':(13.6,.8),'C22':(8.5,1.1),'R15':(29.5,2.2),'D1':(34.4,5.1),'R11':(9.5,14.7),'R9':(16,5.9),'R10':(16.6,8.0),'TP1':(23,14.7),'TP2':(25.2,14.7),'TP3':(27.4,14.7),'TP4':(30,14.7),'TP7':(33.7,14.7),'C17':(17.5,13),'C8':(29,11.8)})
        if rev=='C':positions.update({'C10':(15.3,12.1)})
    if f.GetReference() in positions:
        x,y=positions[f.GetReference()];r.SetPosition(pcb.VECTOR2I(pcb.FromMM(x),pcb.FromMM(y)))
    f.Value().SetVisible(False)
    if f.GetReference().startswith('H'):
        for layer in (pcb.F_Fab,pcb.B_Fab):
            c=pcb.PCB_SHAPE(b);c.SetShape(pcb.SHAPE_T_CIRCLE);c.SetLayer(layer);c.SetCenter(f.GetPosition());c.SetEnd(f.GetPosition()+pcb.VECTOR2I(pcb.FromMM(.9),0));c.SetWidth(pcb.FromMM(.08));c.SetFilled(False);b.Add(c)
    if f.GetReference().startswith('TP'):
        c=pcb.PCB_SHAPE(b);c.SetShape(pcb.SHAPE_T_CIRCLE);c.SetLayer(pcb.B_Fab);c.SetCenter(f.GetPosition());c.SetEnd(f.GetPosition()+pcb.VECTOR2I(pcb.FromMM(.5),0));c.SetWidth(pcb.FromMM(.08));c.SetFilled(False);b.Add(c)
    if f.GetReference() in ('U4','U5'):
        c=pcb.PCB_SHAPE(b);c.SetShape(pcb.SHAPE_T_CIRCLE);c.SetLayer(pcb.F_Fab);c.SetCenter(f.GetPosition()+pcb.VECTOR2I(pcb.FromMM(-1.5),pcb.FromMM(-1.5)));c.SetEnd(c.GetCenter()+pcb.VECTOR2I(pcb.FromMM(.12),0));c.SetWidth(pcb.FromMM(.06));c.SetFilled(True);b.Add(c)
for layer,label in [(pcb.F_Fab,f'Gas Array {rev} - TOP assembly'),(pcb.B_Fab,f'Gas Array {rev} - BOTTOM assembly (viewed from below)')]:
    t=pcb.PCB_TEXT(b);t.SetText(label);t.SetPosition(pcb.VECTOR2I(pcb.FromMM(20),pcb.FromMM(-2)));t.SetTextSize(pcb.VECTOR2I(pcb.FromMM(.8),pcb.FromMM(.8)));t.SetTextThickness(pcb.FromMM(.1));t.SetLayer(layer);t.SetMirrored(layer==pcb.B_Fab);b.Add(t)
t=b.GetTitleBlock();t.SetTitle(f'Gas Array {rev} - Assembly reference drawing');t.SetRevision(rev);b.SetTitleBlock(t)
assert pcb.SaveBoard(str(root/'reports/assembly-board.kicad_pcb'),b,True)
print('Wrote assembly-only annotated copy; do not fabricate from this copy.')
