import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {withMcp} from './light-array-mcp.mjs';
await withMcp('routing',async(call,root)=>{
 const pcb=path.join(root,'hardware/light-array.kicad_pcb');
 const pre=await call('run_drc',{pcbPath:pcb});assert.equal(pre.violations.filter(v=>v.category!=='unconnected_items').length,0,JSON.stringify(pre));
 const b=await call('inspect_pcb',{pcbPath:pcb});
 const pad=(r,n)=>{const p=b.components.find(c=>c.reference===r).pads.find(p=>p.number===String(n));return {x:p.x,y:p.y};};
 const segments=[];const seg=(net,a,z,layer='B.Cu',width=.2)=>segments.push({net:'/'+net,start:a,end:z,layer,width});
 // Short, explicit summing node and parallel feedback; do not let the router take this around the board.
 const sumVia={x:21.15,y:34.75};
 seg('PD_SUM',pad('PD1',5),sumVia,'F.Cu');
 seg('PD_SUM',sumVia,{x:21.15,y:34.425});seg('PD_SUM',{x:21.15,y:34.425},pad('U9',2));
 seg('PD_SUM',pad('U9',2),pad('R10',2));seg('PD_SUM',pad('R10',2),pad('C15',2));
 seg('TIA_OUT',pad('U9',1),pad('R10',1));seg('TIA_OUT',pad('R10',1),pad('C15',1));
 seg('VREF',pad('U9',6),pad('U9',7));
 await call('add_vias',{pcbPath:pcb,vias:[{net:'/PD_SUM',...sumVia,diameter:.55,drill:.25},{net:'/GND',x:34.425,y:33.425,diameter:.55,drill:.25},{net:'/GND',x:35.575,y:33.425,diameter:.55,drill:.25}]});
 await call('add_tracks',{pcbPath:pcb,segments});
 const polygon=[{x:.3,y:.3},{x:44.7,y:.3},{x:44.7,y:44.7},{x:.3,y:44.7}];
 await call('add_copper_zones',{pcbPath:pcb,zones:[['GROUND_INNER','/GND','In1.Cu'],['POWER_3V3','/V3V3','In2.Cu'],['GROUND_TOP','/GND','F.Cu'],['GROUND_BOTTOM','/GND','B.Cu']].map(([name,net,layer])=>({name,net,layer,polygon,clearance:.2,minThickness:.15,thermalGap:.2,thermalSpokeWidth:.2,connection:layer.startsWith('In')?'solid':'thermal',replace:true}))});
 const d=await call('run_drc',{pcbPath:pcb,reportPath:path.join(root,'reports/preroute-drc.json')});console.log('Critical copper DRC',JSON.stringify(d.summary));
 assert.equal(d.violations.filter(v=>v.category!=='unconnected_items').length,0,JSON.stringify(d.violations.filter(v=>v.category!=='unconnected_items')));
 const start=await call('auto_route_board',{pcbPath:pcb,maxPasses:50,timeoutMs:600000,fanout:false,optimize:true});console.log('Routing job',start.jobId);
 let status,last='';do{await new Promise(r=>setTimeout(r,3000));status=await call('get_routing_status',{jobId:start.jobId});const line=status.log.split(/\r?\n/).filter(Boolean).at(-1)||'';if(line!==last){console.log(status.phase,line);last=line;}}while(status.status==='running');
 await fs.writeFile(path.join(root,'reports/routing-result.json'),JSON.stringify(status,null,2));console.log(JSON.stringify({status:status.status,error:status.error,drc:status.validation?.summary}));assert.equal(status.status,'completed');
});
