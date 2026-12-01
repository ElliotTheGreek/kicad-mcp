import path from 'node:path';
import {withMcp} from './gas-array-mcp.mjs';
await withMcp('labels',async(call,root)=>{
 const pcbPath=path.join(root,'hardware/gas-array.kicad_pcb');
 const texts=[['GAS ARRAY A',20,1.4],['3V3',17,5.6],['GND',19.8,4.8],['1V8',22.2,10.5],['INT',31.7,8],['RDY',31,2.4],['SDA',16.5,10.5],['SCL',18.9,10.5],['PU ON',12,9.3],['3.3V',7.5,2.1]].map(([text,x,y])=>({text,x,y,size:.8,thickness:.12,layer:'B.SilkS'}));
 const b=await call('inspect_pcb',{pcbPath});
 const ids=b.drawings.filter(d=>['B.SilkS','B.Silkscreen'].includes(d.layer)&&texts.some(t=>t.text===d.text)).map(d=>d.uuid);
 if(ids.length)await call('remove_pcb_items',{pcbPath,uuids:ids});
 await call('update_pcb_layout',{pcbPath,texts});
 const drc=await call('run_drc',{pcbPath,reportPath:path.join(root,'reports/labels-drc.json')});
 console.log(JSON.stringify({summary:drc.summary,issues:drc.violations}));
});
