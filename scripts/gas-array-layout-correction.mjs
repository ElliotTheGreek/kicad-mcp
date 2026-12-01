import path from 'node:path';
import {withMcp} from './gas-array-mcp.mjs';
await withMcp('layout-correction',async(call,root)=>console.log((await call('update_pcb_layout',{pcbPath:path.join(root,'hardware/gas-array.kicad_pcb'),placements:[{reference:'TP4',x:31,y:9.5}]})).componentCount));
