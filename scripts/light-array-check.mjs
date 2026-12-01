import path from 'node:path';import {withMcp} from './light-array-mcp.mjs';
await withMcp('check',async(call,root)=>{const r=await call('run_drc',{pcbPath:path.join(root,'hardware/light-array.kicad_pcb')});console.log(JSON.stringify(r.summary));console.log(JSON.stringify(r.violations.filter(v=>v.category!=='unconnected_items')));});
