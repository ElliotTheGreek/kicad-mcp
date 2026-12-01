import fs from 'node:fs/promises';
import path from 'node:path';
import {withMcp} from './gas-array-mcp.mjs';
await withMcp('presentation',async(call,root)=>{
 const pcb=path.join(root,'hardware/gas-array.kicad_pcb');
 await call('set_pcb_3d_models',{pcbPath:pcb,reference:'U4',models:[{filename:'${KIPRJMOD}/GasArray.3dshapes/SGP4x.step',rotation:{x:-90,y:0,z:0}}]});
 await call('set_pcb_3d_models',{pcbPath:pcb,reference:'U5',models:[{filename:'${KIPRJMOD}/GasArray.3dshapes/ENS160-envelope.step'}]});
 for(const [name,model,rot] of [['SGP41_DFN6_EP_2.44x2.44mm','SGP4x.step','-90 0 0'],['ENS160_LGA9_3x3mm','ENS160-envelope.step','0 0 0']]){
  for(const base of ['hardware/GasArray.pretty','library-source/GasArray.pretty']){
   const file=path.join(root,base,name+'.kicad_mod');let s=await fs.readFile(file,'utf8');
   if(!s.includes('(model '))s=s.trimEnd().slice(0,-1)+`\n(model "\${KIPRJMOD}/GasArray.3dshapes/${model}" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz ${rot})))\n)\n`;
   await fs.writeFile(file,s);
  }
 }
 const texts=[['U1:76',12,1.25],['U2:77',20,1.25],['U3:36',28,1.25],['U4:59',12,12.9],['U5:52',20,12.9],['U6:37',28,12.9],['J1',7.3,7],['J2',32.7,7]].map(([text,x,y])=>({text,x,y,size:.8,thickness:.12,layer:'F.SilkS'}));
 await call('update_pcb_layout',{pcbPath:pcb,texts});
 const drc=await call('run_drc',{pcbPath:pcb,reportPath:path.join(root,'reports/presentation-drc.json')});console.log(JSON.stringify({summary:drc.summary,issues:drc.violations}));
});
