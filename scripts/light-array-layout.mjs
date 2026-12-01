import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {withMcp} from './light-array-mcp.mjs';
import {getConfig,getKiCadCliPath} from '../dist/config.js';
const cli=getKiCadCliPath(getConfig()),python=path.join(path.dirname(cli),'python.exe');
await withMcp('layout',async(call,root)=>{
 const hw=path.join(root,'hardware'),sch=path.join(hw,'light-array.kicad_sch'),pcb=path.join(hw,'light-array.kicad_pcb');
 if(process.argv.includes('--new-footprints')){
  await call('install_component_library',{libraryName:'LightArray',footprintPath:path.join(root,'library-source/LightArray.pretty'),destinationDir:hw,overwrite:true});
  const old='Package_LGA:AMS_LGA-20_4.7x4.5mm_P0.65mm',replacement='LightArray:AS7265x_LGA20_4.7x4.5mm';
  for(const f of [sch,path.join(root,'components.json')])await fs.writeFile(f,(await fs.readFile(f,'utf8')).replaceAll(old,replacement));
  await call('build_pcb',{schPath:sch,outputPath:pcb,width:38,height:30,layers:4,placements:JSON.parse(await fs.readFile(path.join(root,'placements.json'),'utf8')),overwrite:true});
 }
 const anchors=[{reference:'U7',x:10,y:5.8},{reference:'J5',x:3.1,y:9},{reference:'U8',x:30,y:20},{reference:'U9',x:22.4,y:19.5},{reference:'U10',x:15,y:23},{reference:'U11',x:5,y:19},{reference:'Q1',x:10.5,y:16.5},{reference:'Q2',x:8.5,y:23},{reference:'J3',x:34,y:21.5},{reference:'J4',x:33.5,y:6,rotation:90},{reference:'U6',x:25.7,y:11.5},{reference:'D6',x:29.3,y:14},{reference:'PD1',x:23.5,y:20.4},{reference:'R10',x:18.5,y:20.15},{reference:'C15',x:17.3,y:20.15}];
 await call('configure_pcb',{pcbPath:pcb,thickness:1.2,clearance:.15,trackWidth:.2,viaDiameter:.55,viaDrill:.25,edgeClearance:.3,holeClearance:.25,silkClearance:.1,silkTextHeight:.8,silkTextThickness:.1});
 await call('update_pcb_layout',{pcbPath:pcb,hideValues:true,hideReferences:true,placements:anchors});
 console.log(execFileSync(python,['scripts/light-array-pack-layout.py'],{encoding:'utf8',windowsHide:true}).split('\n')[0]);
 await call('update_pcb_layout',{pcbPath:pcb,placements:JSON.parse(await fs.readFile(path.join(root,'reports/packed-placements.json'),'utf8'))});
 const board=await call('inspect_pcb',{pcbPath:pcb});await fs.writeFile(path.join(root,'reports/layout-board.json'),JSON.stringify(board,null,2));
 await fs.writeFile(path.join(root,'placements.json'),JSON.stringify(board.components.map(c=>({reference:c.reference,x:c.position.x,y:c.position.y,rotation:c.rotation,layer:c.layer})),null,2));
 const d=await call('run_drc',{pcbPath:pcb,reportPath:path.join(root,'reports/layout-drc.json')});console.log('DRC',JSON.stringify(d.summary));console.log(JSON.stringify(d.violations.filter(v=>v.category!=='unconnected_items').map(v=>({type:v.type,items:v.items.map(i=>i.description)}))));
});
