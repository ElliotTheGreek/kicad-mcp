import fs from 'node:fs/promises';import path from 'node:path';import {withMcp} from './light-array-mcp.mjs';
await withMcp('reroute',async(call,root)=>{
const pcb=path.join(root,'hardware/light-array.kicad_pcb');
console.log(JSON.stringify((await call('run_drc',{pcbPath:pcb})).summary));
const start=await call('auto_route_board',{pcbPath:pcb,maxPasses:12,timeoutMs:1200000,fanout:false,optimize:false});
let s,last='';do{await new Promise(r=>setTimeout(r,3000));s=await call('get_routing_status',{jobId:start.jobId});const l=s.log.split(/\r?\n/).filter(Boolean).at(-1)||'';if(l!==last){console.log(s.phase,l);last=l;}}while(s.status==='running');
await fs.writeFile(path.join(root,'reports/rerouting-result.json'),JSON.stringify(s,null,2));console.log(JSON.stringify({status:s.status,drc:s.validation?.summary,error:s.error}));
});
