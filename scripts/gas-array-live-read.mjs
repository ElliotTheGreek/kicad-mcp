import path from 'node:path';
import {withMcp} from './gas-array-mcp.mjs';
await withMcp('live-read',async(call,root)=>{
 const r=await call('connect_to_kicad');
 if(path.resolve(r.boardInfo.path).toLowerCase()!==path.join(root,'hardware/gas-array.kicad_pcb').toLowerCase())throw new Error('Connected to a different board');
 if(r.boardInfo.componentCount!==46)throw new Error('Wrong component count');
 console.log(JSON.stringify(r));await call('disconnect_from_kicad');
});
