import fs from 'node:fs/promises';
import path from 'node:path';
import {withMcp} from './light-array-mcp.mjs';
import {markUnusedPins} from './light-array-unused.mjs';
await withMcp('initial-pcb',async(call,root)=>{
 const sch=path.join(root,'hardware/light-array.kicad_sch'),pcb=sch.replace('.kicad_sch','.kicad_pcb');
 const s=await fs.readFile(sch,'utf8');await fs.writeFile(sch,s.replaceAll('Package_SO:VSSOP-10_3x3mm_P0.5mm','Package_SO:MSOP-10_3x3mm_P0.5mm'));
 const cps=path.join(root,'components.json');await fs.writeFile(cps,(await fs.readFile(cps,'utf8')).replaceAll('Package_SO:VSSOP-10_3x3mm_P0.5mm','Package_SO:MSOP-10_3x3mm_P0.5mm'));
 await markUnusedPins(call,sch,root);
 console.log(await call('build_pcb',{schPath:sch,outputPath:pcb,width:38,height:30,layers:4,placements:JSON.parse(await fs.readFile(path.join(root,'placements.json'),'utf8')),overwrite:false}));
 await call('configure_pcb',{pcbPath:pcb,thickness:1.2,clearance:.15,trackWidth:.2,viaDiameter:.55,viaDrill:.25,edgeClearance:.3,holeClearance:.25,silkClearance:.1,silkTextHeight:.8,silkTextThickness:.1});
 await call('update_pcb_layout',{pcbPath:pcb,hideValues:true,hideReferences:true});
 console.log('DRC',JSON.stringify((await call('run_drc',{pcbPath:pcb,reportPath:path.join(root,'reports/initial-drc.json')})).summary));
 await fs.writeFile(path.join(root,'reports/initial-board.json'),JSON.stringify(await call('inspect_pcb',{pcbPath:pcb}),null,2));
});
