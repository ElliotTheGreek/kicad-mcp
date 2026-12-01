import fs from 'node:fs/promises';import path from 'node:path';import {withMcp} from './light-array-mcp.mjs';
await withMcp('wreath-pad-clearance-routing',async(call,root)=>{
 const start=await call('auto_route_board',{pcbPath:path.join(root,'hardware/light-array.kicad_pcb'),dsnPath:path.join(root,'hardware/.mcp-routing/light-array-no-solder-pad-vias.dsn'),maxPasses:50,timeoutMs:600000,fanout:true,optimize:false});console.log('Started',start.jobId);
 let s,last='';do{await new Promise(r=>setTimeout(r,3000));s=await call('get_routing_status',{jobId:start.jobId});const l=s.log.split(/\r?\n/).filter(Boolean).at(-1)||'';if(l!==last){console.log(s.phase,l);last=l;}}while(s.status==='running');
 await fs.writeFile(path.join(root,'reports/wreath-pad-clearance-routing-result.json'),JSON.stringify(s,null,2));console.log(JSON.stringify({status:s.status,drc:s.validation?.summary,error:s.error}));
});
