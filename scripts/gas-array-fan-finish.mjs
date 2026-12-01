import fs from 'node:fs/promises';
import path from 'node:path';
import {parseSExpr,sexprText,children,child,atom} from '../dist/utils/sexpr.js';
import {withMcp} from './gas-array-mcp.mjs';
process.env.GAS_ARRAY_DIR='designs/gas-array-fan';
await withMcp('fan-finish',async(call,root)=>{
 const pcbPath=path.join(root,'hardware/gas-array.kicad_pcb'),sch=pcbPath.replace('.kicad_pcb','.kicad_sch');
 const values={R13:'73.2k 0.1%',R14:'10k 0.1%'};
 const s=parseSExpr(await fs.readFile(sch,'utf8'));
 for(const n of children(s,'symbol')){const ref=children(n,'property').find(p=>atom(p[1])==='Reference');if(ref&&values[atom(ref[2])])children(n,'property').find(p=>atom(p[1])==='Value')[2]=JSON.stringify(values[atom(ref[2])]);}
 await fs.writeFile(sch,sexprText(s)+'\n');
 await call('update_pcb_layout',{pcbPath,placements:Object.entries(values).map(([reference,value])=>({reference,value}))});
 await call('remove_pcb_items',{pcbPath,uuids:['f7076509-0ea1-47da-b864-ed5fcfc555f9','6c57ff28-71b8-4c25-af2d-65626b90cdba','96e5e000-5df0-455f-9105-77215a6d8b34','2f0845d9-4661-497a-802f-c43c43b5aa3c']});
 await call('add_vias',{pcbPath,vias:[{net:'/SCL',x:33.7,y:11.8},{net:'/GND',x:19.8,y:4}]});
 const segments=[];
 const trace=(net,points,layer='B.Cu',width=.2)=>{for(let i=1;i<points.length;i++)segments.push({net,layer,width,start:{x:points[i-1][0],y:points[i-1][1]},end:{x:points[i][0],y:points[i][1]}});};
 trace('/SCL',[[35.4377,5.0598],[34,6.4975],[34,11.5],[33.7,11.8]],'In2.Cu');
 trace('/SCL',[[33.7,11.8],[33.7,12.7]]);
 trace('/GND',[[19.8,4],[20.52,4]],'B.Cu',.25);
 await call('add_tracks',{pcbPath,segments});
});
