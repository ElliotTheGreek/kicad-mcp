"""Project-local fan wire lands and Coilcraft's published XFL4020 land pattern."""
from pathlib import Path
from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox
from OCP.gp import gp_Pnt
from OCP.STEPControl import STEPControl_Writer, STEPControl_AsIs
root=Path(__file__).resolve().parents[1]/'designs/gas-array-fan'
lib=root/'library-source/GasArray.pretty'
def footprint(name,body):
    return f'''(footprint "{name}" (version 20260206) (generator "kicad-mcp-server") (layer "F.Cu")
 (property "Reference" "REF**" (at 0 -3 0) (layer "F.SilkS") (effects (font (size .8 .8) (thickness .12))))
 (property "Value" "{name}" (at 0 3 0) (layer "F.Fab") (effects (font (size .8 .8) (thickness .12))))
 {body})\n'''
(lib/'XFL4020.kicad_mod').write_text(footprint('XFL4020','''
 (descr "Coilcraft XFL4020 doc745-3: 0.98 x 3.40 lands, 2.37 center pitch; max body 4.3 x 4.3 x 2.1")
 (attr smd)
 (fp_rect (start -2 -2) (end 2 2) (stroke (width .1) (type solid)) (fill none) (layer "F.Fab"))
 (fp_rect (start -2.4 -2.4) (end 2.4 2.4) (stroke (width .05) (type solid)) (fill none) (layer "F.CrtYd"))
 (pad "1" smd roundrect (at -1.185 0) (size .98 3.4) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio .05))
 (pad "2" smd roundrect (at 1.185 0) (size .98 3.4) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio .05))
 (model "${KIPRJMOD}/GasArray.3dshapes/XFL4020-envelope.step" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))
'''),encoding='utf-8')
(lib/'Fan_Wire_2P.kicad_mod').write_text(footprint('Fan_Wire_2P','''
 (descr "Two solder-through wire holes, 2.54 mm pitch, 0.8 mm drill; 1 red switched 5V, 2 black GND. No connector body.")
 (attr through_hole exclude_from_pos_files exclude_from_bom)
 (fp_rect (start -1.15 -2.42) (end 1.15 2.42) (stroke (width .05) (type solid)) (fill none) (layer "F.CrtYd"))
 (fp_circle (center 0 -1.27) (end .9 -1.27) (stroke (width .1) (type solid)) (fill none) (layer "F.Fab"))
 (fp_circle (center 0 1.27) (end .9 1.27) (stroke (width .1) (type solid)) (fill none) (layer "F.Fab"))
 (pad "1" thru_hole roundrect (at 0 -1.27) (size 1.8 1.8) (drill .8) (layers "*.Cu" "*.Mask") (roundrect_rratio .1))
 (pad "2" thru_hole circle (at 0 1.27) (size 1.8 1.8) (drill .8) (layers "*.Cu" "*.Mask"))
'''),encoding='utf-8')
writer=STEPControl_Writer()
writer.Transfer(BRepPrimAPI_MakeBox(gp_Pnt(-2,-2,0),4,4,2.1).Shape(),STEPControl_AsIs)
assert int(writer.Write(str(root/'hardware/GasArray.3dshapes/XFL4020-envelope.step')))==1
print('Created manufacturer land pattern, two fan wire holes and dimensional inductor model.')
