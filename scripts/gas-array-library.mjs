import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('designs/gas-array');
const lib=path.join(root,'library-source/GasArray.pretty');
await fs.mkdir(lib,{recursive:true});
const fmt=n=>String(n);
function make(name,description,size,pads,{hole=false,models=''}={}){
 const [w,h]=size,cy=w/2+.25,cx=h/2+.25;
 return `(footprint "${name}" (version 20260206) (generator "kicad-mcp-server") (layer "F.Cu") (descr "${description}")
 (property "Reference" "REF**" (at 0 ${-h/2-1} 0) (layer "F.SilkS") (effects (font (size 0.6 0.6) (thickness 0.1))))
 (property "Value" "${name}" (at 0 ${h/2+1} 0) (layer "F.Fab") (effects (font (size 0.6 0.6) (thickness 0.1))))
 ${hole?'(attr exclude_from_pos_files exclude_from_bom)':'(attr smd)'}
 ${hole?`(fp_circle (center 0 0) (end ${w/2} 0) (stroke (width 0.05) (type solid)) (fill none) (layer "F.CrtYd"))`:`(fp_rect (start ${-w/2} ${-h/2}) (end ${w/2} ${h/2}) (stroke (width 0.1) (type solid)) (fill none) (layer "F.Fab"))
 (fp_circle (center ${-w/2-.18} ${-h/2-.18}) (end ${-w/2-.06} ${-h/2-.18}) (stroke (width 0.1) (type solid)) (fill none) (layer "F.SilkS"))
 (fp_rect (start ${-w/2-.4} ${-h/2-.25}) (end ${w/2+.4} ${h/2+.25}) (stroke (width 0.05) (type solid)) (fill none) (layer "F.CrtYd"))`}
 ${pads.join('\n')}
 ${models})\n`;
}
const pad=(n,x,y,w,h)=>`(pad "${n}" smd roundrect (at ${fmt(x)} ${fmt(y)}) (size ${w} ${h}) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.1) (solder_mask_margin 0.03))`;
const ensPads=[[1,-1.05,-1.05],[2,-1.05,0],[3,-1.05,1.05],[4,0,1.05],[5,1.05,1.05],[6,1.05,0],[7,1.05,-1.05],[8,0,-1.05],[9,0,0]].map(([n,x,y])=>pad(n,x,y,.85,.85));
await fs.writeFile(path.join(lib,'ENS160_LGA9_3x3mm.kicad_mod'),make('ENS160_LGA9_3x3mm','ScioSense ENS160 datasheet v1.3 pp39-40; top-view numbering; 0.85 mm lands, 1.05 mm pitch',[3,3],ensPads));
const sgpPads=[[1,-1.15,-.8],[2,-1.15,0],[3,-1.15,.8],[4,1.15,.8],[5,1.15,0],[6,1.15,-.8]].map(([n,x,y])=>pad(n,x,y,.55,.4));
// Datasheet Figure 18: central copper 1.25 x 1.7, paste 1.05 x 1.5; chamfer at pin 1 corner.
sgpPads.push('(pad "7" smd roundrect (at 0 0) (size 1.25 1.7) (layers "F.Cu" "F.Mask") (roundrect_rratio 0) (chamfer_ratio 0.24) (chamfer top_left) (solder_mask_margin 0.03))');
sgpPads.push('(pad "" smd roundrect (at 0 0) (size 1.05 1.5) (layers "F.Paste") (roundrect_rratio 0) (chamfer_ratio 0.285714) (chamfer top_left))');
await fs.writeFile(path.join(lib,'SGP41_DFN6_EP_2.44x2.44mm.kicad_mod'),make('SGP41_DFN6_EP_2.44x2.44mm','Sensirion SGP41 datasheet v1.0 pp7,19; pin7 denotes die pad',[2.44,2.44],sgpPads));
await fs.writeFile(path.join(lib,'MountingHole_1.8mm_M1.6.kicad_mod'),make('MountingHole_1.8mm_M1.6','1.8 mm NPTH for M1.6; 3.2 mm courtyard for screw heads <=3 mm; copper keepout radius 1.8 mm',[3.2,3.2],['(pad "" np_thru_hole circle (at 0 0) (size 1.8 1.8) (drill 1.8) (layers "*.Cu" "*.Mask") (clearance 0.9))'],{hole:true}));
console.log(lib);

