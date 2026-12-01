import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {withMcp} from './light-array-mcp.mjs';
await withMcp('revc-route',async(call,root)=>{
 const pcbPath=path.join(root,'hardware/light-array.kicad_pcb');
 await call('update_pcb_layout',{pcbPath,placements:[{reference:'U12',x:32.2,y:24.5,rotation:0,layer:'B.Cu'},{reference:'R19',x:28,y:26.5,rotation:0,layer:'B.Cu'},{reference:'R18',x:28,y:28,rotation:0,layer:'B.Cu'}]});
 const board=await call('inspect_pcb',{pcbPath});const pad=(r,n)=>{const q=board.components.find(c=>c.reference===r).pads.find(p=>p.number===String(n));return {x:q.x,y:q.y};};
 const segments=[];const add=(net,pts,layer='B.Cu')=>{for(let i=1;i<pts.length;i++)segments.push({net:'/'+net,start:pts[i-1],end:pts[i],layer,width:.2});};
 add('PD_SUM',[pad('PD1',5),{x:20.7,y:33.8},{x:20,y:34.75}],'F.Cu');
 add('PD_SUM',[{x:20,y:34.75},{x:20.7,y:34.05},{x:20.7,y:33.225},pad('U9',2),pad('R10',2),pad('C15',2)]);
 add('TIA_OUT',[pad('U9',1),pad('R10',1),pad('C15',1)]);add('VREF',[pad('U9',6),pad('U9',7)]);
 await call('add_vias',{pcbPath,vias:[{net:'/PD_SUM',x:20,y:34.75,diameter:.55,drill:.25},{net:'/GND',x:34.425,y:33.425,diameter:.55,drill:.25},{net:'/GND',x:35.575,y:33.425,diameter:.55,drill:.25}]});await call('add_tracks',{pcbPath,segments});
 const pre=await call('run_drc',{pcbPath,reportPath:path.join(root,'reports/revc-preroute-drc.json')});
 assert.equal(pre.violations.filter(v=>v.category!=='unconnected_items').length,0,JSON.stringify(pre.violations.filter(v=>v.category!=='unconnected_items')));
 await call('export_dsn',{pcbPath,outputPath:path.join(root,'hardware/.mcp-routing/light-array-revc.dsn')});
 execFileSync('C:/Users/Arcade/AppData/Local/Programs/KiCad/10.0/bin/python.exe',['scripts/light-array-revc-keepouts.py'],{windowsHide:true,stdio:'inherit'});
 const start=await call('auto_route_board',{pcbPath,dsnPath:path.join(root,'hardware/.mcp-routing/light-array-revc-pad-clearance.dsn'),maxPasses:50,timeoutMs:600000,fanout:true,optimize:false});console.log('Started',start.jobId);
 let s,last='';do{await new Promise(r=>setTimeout(r,3000));s=await call('get_routing_status',{jobId:start.jobId});const l=s.log.split(/\r?\n/).filter(Boolean).at(-1)||'';if(l!==last){console.log(s.phase,l);last=l;}}while(s.status==='running');
 await fs.writeFile(path.join(root,'reports/revc-routing-result.json'),JSON.stringify(s,null,2));console.log(JSON.stringify({status:s.status,drc:s.validation?.summary,error:s.error}));
});
