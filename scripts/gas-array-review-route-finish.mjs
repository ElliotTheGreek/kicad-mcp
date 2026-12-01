import fs from 'node:fs/promises';
import path from 'node:path';
import {withMcp} from './gas-array-mcp.mjs';
process.env.GAS_ARRAY_DIR='designs/gas-array-fan';
await withMcp('review-route-finish',async(call,root)=>{
 const pcbPath=path.join(root,'reports/deep-review/revised/hardware/gas-array.kicad_pcb');
 const before=JSON.parse(await fs.readFile(path.join(root,'reports/deep-review/revised-board.json'),'utf8'));
 const now=await call('inspect_pcb',{pcbPath});const oldIds=new Set(before.tracks.map(t=>t.uuid));
 await call('remove_pcb_items',{pcbPath,uuids:now.tracks.filter(t=>!oldIds.has(t.uuid)).map(t=>t.uuid)});
 const segments=[{net:'/FAN_5V',layer:'B.Cu',width:.2,start:{x:18.95,y:4.6763},end:{x:19.5464,y:4.0799}}];
 const points=[{x:33.7855,y:12.7},{x:33.7855,y:10.1},{x:36.2,y:10.1}];
 for(let i=1;i<points.length;i++)segments.push({net:'/SCL',layer:'In2.Cu',width:.2,start:points[i-1],end:points[i]});
 segments.push({net:'/SCL',layer:'B.Cu',width:.2,start:points[2],end:{x:36.2892,y:10.1963}});
 await call('add_vias',{pcbPath,vias:[points[0],points[2]].map(p=>({net:'/SCL',...p,diameter:.6,drill:.3}))});
 await call('add_tracks',{pcbPath,segments});
 console.log(JSON.stringify(await call('run_drc',{pcbPath,reportPath:path.join(root,'reports/deep-review/revised-drc.json')})));
});
