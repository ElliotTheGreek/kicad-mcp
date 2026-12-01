import fs from 'node:fs/promises';
import path from 'node:path';
import {withMcp} from './gas-array-mcp.mjs';
process.env.GAS_ARRAY_DIR='designs/gas-array-fan';
await withMcp('deep-review-route',async(call,root)=>{
 const pcbPath=path.join(root,'reports/deep-review/revised/hardware/gas-array.kicad_pcb');
 const dsnPath=path.join(root,'reports/deep-review/revised/gas-array.dsn');
 await call('export_dsn',{pcbPath,outputPath:dsnPath});
 let s=await fs.readFile(dsnPath,'utf8');
 s=s.replace('(structure','(structure\n    (control (via_at_smd off))');
 // Filled pours are added back by KiCad DRC. Route their connections explicitly
 // so an outline-only DSN plane cannot hide an isolated copper island.
 s=s.replace(/^\s*\(plane[^\r\n]*\r?\n/gm,'');
 await fs.writeFile(dsnPath,s);
 const start=await call('auto_route_board',{pcbPath,dsnPath,maxPasses:50,timeoutMs:300000,fanout:false,optimize:false});
 console.log('Routing job',start.jobId);let status,last='';
 do{
  await new Promise(r=>setTimeout(r,2500));
  status=await call('get_routing_status',{jobId:start.jobId});
  const line=status.log.split(/\r?\n/).filter(Boolean).at(-1)||'';
  if(line!==last){console.log(status.phase,line);last=line;}
 }while(status.status==='running');
 await fs.writeFile(path.join(root,'reports/deep-review/revision-routing.json'),JSON.stringify(status,null,2));
 console.log(JSON.stringify({status:status.status,error:status.error,summary:status.validation?.summary}));
});
