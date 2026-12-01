import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {withMcp} from './gas-array-mcp.mjs';
await withMcp('planes',async(call,root)=>{
 const pcb=path.join(root,'hardware/gas-array.kicad_pcb');
 const d=await call('run_drc',{pcbPath:pcb});
 const dangling=d.violations.filter(v=>v.type==='track_dangling');
 if(dangling.length)await call('remove_pcb_items',{pcbPath:pcb,uuids:dangling.flatMap(v=>v.items.map(i=>i.uuid))});
 const polygon=[{x:.3,y:.3},{x:39.7,y:.3},{x:39.7,y:13.7},{x:.3,y:13.7}];
 const fan=process.env.GAS_ARRAY_FAN==='1';
 await call('add_copper_zones',{pcbPath:pcb,zones:[['GROUND_INNER','/GND',fan?'In2.Cu':'In1.Cu'],['POWER_3V3','/V3V3',fan?'In1.Cu':'In2.Cu'],['GROUND_TOP','/GND','F.Cu'],['GROUND_BOTTOM','/GND','B.Cu']].map(([name,net,layer])=>({name,net,layer,polygon,clearance:.2,minThickness:.15,thermalGap:.2,thermalSpokeWidth:.2,connection:layer.startsWith('In')?'solid':'thermal',replace:true}))});
 const final=await call('run_drc',{pcbPath:pcb,reportPath:path.join(root,'reports/planes-drc.json')});
 console.log(JSON.stringify({summary:final.summary,issues:final.violations.map(v=>({type:v.type,description:v.description,items:v.items}))},null,2));
 await fs.writeFile(path.join(root,'reports/planes-result.json'),JSON.stringify(final,null,2));
});
