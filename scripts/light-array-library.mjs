import fs from 'node:fs/promises';
import path from 'node:path';
const lib=path.resolve('designs/light-array/library-source/LightArray.pretty');
await fs.mkdir(lib,{recursive:true});
const pad=(n,x,y,w,h)=>`(pad "${n}" smd roundrect (at ${x} ${y}) (size ${w} ${h}) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.1) (solder_mask_margin 0.025))`;
async function make(name,w,h,pads,description,aperture=null){
 const x=Math.max(w/2+.25,...pads.map(p=>{const m=p.match(/\(at ([-\d.]+) ([-\d.]+)\).*?\(size ([-\d.]+) ([-\d.]+)\)/);return Math.abs(+m[1])+(+m[3])/2+.25;}));
 const y=Math.max(h/2+.25,...pads.map(p=>{const m=p.match(/\(at ([-\d.]+) ([-\d.]+)\).*?\(size ([-\d.]+) ([-\d.]+)\)/);return Math.abs(+m[2])+(+m[4])/2+.25;}));
 const body=`(fp_rect (start ${-w/2} ${-h/2}) (end ${w/2} ${h/2}) (stroke (width .1) (type solid)) (fill none) (layer "F.Fab"))`;
 const optic=aperture?`(fp_circle (center ${aperture[0]} ${aperture[1]}) (end ${aperture[0]+aperture[2]} ${aperture[1]}) (stroke (width .1) (type solid)) (fill none) (layer "F.Fab"))`:'';
 const text=`(footprint "${name}" (version 20260206) (generator "kicad-mcp-server") (layer "F.Cu") (descr "${description}") (attr smd)
 (property "Reference" "REF**" (at 0 ${-y-.8}) (layer "F.SilkS") (effects (font (size .7 .7) (thickness .1))))
 (property "Value" "${name}" (at 0 ${y+.8}) (layer "F.Fab") (effects (font (size .7 .7) (thickness .1))))
 ${body} ${optic}
 (fp_rect (start ${-x} ${-y}) (end ${x} ${y}) (stroke (width .05) (type solid)) (fill none) (layer "F.CrtYd"))
 ${pads.join('\n')})\n`;
 await fs.writeFile(path.join(lib,name+'.kicad_mod'),text);
}
// All coordinates are component-side/top-view. Datasheet bottom views are mirrored.
const triad=[];
for(let i=0;i<5;i++){
 triad.push(pad(i+1,-2.025,-1.3+i*.65,.55,.4));
 triad.push(pad(i+6,-1.3+i*.65,1.925,.4,.55));
 triad.push(pad(i+11,2.025,1.3-i*.65,.55,.4));
 triad.push(pad(i+16,1.3-i*.65,-1.925,.4,.55));
}
await make('AS7265x_LGA20_4.7x4.5mm',4.7,4.5,triad,'ams AS7265x DS000612 1-04 Figures61-62; 0.55x0.40 recommended lands, centers4.05x3.85mm; top-view pin1 upper-left',[-.01,-.388,.375]);
await make('LTR390_ChipLED6_2x2mm',2,2,[
 pad(1,-.65,.9,.3,.65),pad(2,0,.9,.3,.65),pad(3,.65,.9,.3,.65),
 pad(4,.65,-.9,.3,.65),pad(5,0,-.9,.3,.65),pad(6,-.65,-.9,.3,.65)
],'LiteOn LTR390 datasheet p31 recommended 0.30x0.65 lands, row pitch1.80mm; pin1 bottom-left top view',[-.35,0,.14]);
await make('VCNL4040_2x4mm',2,4,[1,2,3,4].map((n,i)=>pad(n,.7,1.6125-i*1.075,.7,.725)).concat([5,6,7,8].map((n,i)=>pad(n,-.7,-1.6125+i*1.075,.7,.725))),
 'Vishay VCNL4040 rev2.0 p14 Fig15; top-view pin1 lower-right; 0.7x0.725 lands', [0,1.45,.55]);
await make('MTSM1346SMF1_3x3mm',3,3,[
 pad(1,.95,1.15,1.9,.9),pad(2,1.2,0,1.4,.8),pad(3,1.2,-1.15,1.4,.9),
 pad(4,-1.2,-1.15,1.4,.9),pad(5,-1.2,0,1.4,.8),pad(6,-1.2,1.15,1.4,.9)
],'Marktech MTSM1346SMF1-100 2024-08-19 p2 recommended solder pattern mirrored from bottom view; pin2 A pin5 K',[0,0,.6]);
await make('VLMU1610_1.6x1.6mm',1.6,1.6,[pad(1,0,-.475,1.6,.65),pad(2,0,.475,1.6,.65)],
 'Vishay 84374 rev1.5 p5 recommended lands; top-view cathode at -Y; pin1 K pin2 A');
await make('LED_PLCC2_3.5x2.8mm',3.5,2.8,[pad(1,-1.65,0,1.4,2.2),pad(2,1.65,0,1.4,2.2)],
 'PLCC2 solder lands for Vishay VLMU3100 and Marktech MTSM5116MT2-BK; pin1 K left top-view');
// Manufacturer recommended 1.5 mm square lands with 2.0 mm gap.
// D6 (1050 nm) mark is CATHODE; D7-D10 marks are ANODE. See assembly polarity table.
await make('Marktech_LED1206',3.2,1.6,[pad(1,-1.75,0,1.5,1.5),pad(2,1.75,0,1.5,1.5)],
 'Marktech 1206 recommended lands; pin1 K left; pin2 A right; physical polarity mark differs by part');
await fs.copyFile(path.resolve('designs/gas-array/library-source/GasArray.pretty/MountingHole_1.8mm_M1.6.kicad_mod'),path.join(lib,'MountingHole_1.8mm_M1.6.kicad_mod'));
await fs.writeFile(path.join(lib,'OpticalOpening_D18mm.kicad_mod'),`(footprint "OpticalOpening_D18mm" (version 20260206) (generator "kicad-mcp-server") (layer "F.Cu")
 (descr "18.00 mm routed unplated central opening; 0.5 mm mechanical courtyard on both faces") (attr exclude_from_pos_files exclude_from_bom)
 (property "Reference" "H5" (at 0 0) (layer "F.Fab") (effects (font (size 1 1) (thickness .1))))
 (property "Value" "18mm CENTER OPENING" (at 0 0) (layer "F.Fab") (effects (font (size 1 1) (thickness .1)) hide))
 (fp_circle (center 0 0) (end 9 0) (stroke (width .05) (type solid)) (fill none) (layer "Edge.Cuts"))
 (fp_circle (center 0 0) (end 9.5 0) (stroke (width .05) (type solid)) (fill none) (layer "F.CrtYd"))
 (fp_circle (center 0 0) (end 9.5 0) (stroke (width .05) (type solid)) (fill none) (layer "B.CrtYd")))\n`);
console.log('Created verified project footprints:',lib);
