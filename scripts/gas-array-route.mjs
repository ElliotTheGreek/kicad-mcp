import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {withMcp} from './gas-array-mcp.mjs';
await withMcp('routing',async(call,root)=>{
 const pcb=path.join(root,'hardware/gas-array.kicad_pcb');
 const before=await call('run_drc',{pcbPath:pcb});
 assert.equal(before.violations.filter(v=>v.category!=='unconnected_items'&&v.type!=='via_dangling').length,0,JSON.stringify(before));
 // Direct short ground connection from ENS160 center ground land to its pin8 ground land,
 // and SGP41 EP to its pin2 ground land. Avoid any via-in-pad requirement.
 await call('add_tracks',{pcbPath:pcb,segments:[{net:'/GND',start:{x:20,y:10},end:{x:20,y:8.95},width:.2},{net:'/GND',start:{x:12,y:10},end:{x:10.85,y:10},width:.2}]});
 const board=await call('inspect_pcb',{pcbPath:pcb});
 const pad=(ref,n)=>{const p=board.components.find(c=>c.reference===ref).pads.find(p=>p.number===String(n));return {x:p.x,y:p.y};};
 const segments=[];
 for(const [u,c] of [['U1','C1'],['U2','C3'],['U3','C5'],['U6','C7']]) segments.push({net:'/V1V8',start:pad(u,8),end:pad(c,1),width:.25});
 for(const [u,c] of [['U1','C2'],['U2','C4'],['U3','C6']]) segments.push({net:'/V3V3',start:pad(u,6),end:pad(c,1),width:.25});
 await call('add_vias',{pcbPath:pcb,vias:[{net:'/V3V3',x:28.4,y:12,diameter:.6,drill:.3}]});
 segments.push({net:'/V3V3',start:pad('U6',6),end:{x:28.4,y:12},width:.25},{net:'/V3V3',start:{x:28.4,y:12},end:pad('C8',1),width:.25,layer:'B.Cu'});
 await call('add_tracks',{pcbPath:pcb,segments});
 const preflight=await call('run_drc',{pcbPath:pcb});
 assert.equal(preflight.violations.filter(v=>v.category!=='unconnected_items'&&v.type!=='via_dangling').length,0,JSON.stringify(preflight));
 const start=await call('auto_route_board',{pcbPath:pcb,maxPasses:30,timeoutMs:240000,fanout:false,optimize:true});
 console.log('Routing job',start.jobId);
 let status,last='';
 do{await new Promise(r=>setTimeout(r,3000));status=await call('get_routing_status',{jobId:start.jobId});const line=status.log.split(/\r?\n/).filter(Boolean).at(-1)||'';if(line!==last){console.log(status.phase,line);last=line;}}while(status.status==='running');
 await fs.writeFile(path.join(root,'reports/routing-result.json'),JSON.stringify(status,null,2));
 console.log(JSON.stringify({status:status.status,error:status.error,drc:status.validation?.summary}));
 assert.equal(status.status,'completed',JSON.stringify(status));
});
