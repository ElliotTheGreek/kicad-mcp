// Independent read/export and native ERC/DRC on a preserved copy of released CAD.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {withMcp} from './gas-array-mcp.mjs';

const root=path.resolve('designs/gas-array-fan');
const out=path.join(root,'reports/deep-review');
const hw=path.join(root,'hardware');
const snapshot=path.join(out,'baseline/hardware');
await fs.mkdir(out,{recursive:true});
const hash=async p=>crypto.createHash('sha256').update(await fs.readFile(p)).digest('hex');
const inputs=Object.fromEntries(await Promise.all(['gas-array.kicad_pcb','gas-array.kicad_sch','gas-array.kicad_pro'].map(async n=>[n,await hash(path.join(hw,n))])));
if (!(await fs.stat(snapshot).catch(()=>null))) {
 await fs.cp(hw,snapshot,{recursive:true,filter:p=>!p.endsWith('.lck')&&!p.endsWith('.mcp-backup')&&!p.includes('.mcp-routing')});
 await fs.writeFile(path.join(out,'baseline-sha256.json'),JSON.stringify(inputs,null,2));
}
for(const [name,h] of Object.entries(inputs)) if(await hash(path.join(snapshot,name))!==h) throw new Error('Source differs from baseline: '+name);
process.env.GAS_ARRAY_DIR='designs/gas-array-fan';
await withMcp('deep-review',async call=>{
 const pcb=path.join(hw,'gas-array.kicad_pcb');
 const sch=path.join(hw,'gas-array.kicad_sch');
 await call('export_netlist',{schPath:sch,outputPath:path.join(out,'actual-netlist.xml')});
 const board=await call('inspect_pcb',{pcbPath:pcb});
 await fs.writeFile(path.join(out,'actual-board.json'),JSON.stringify(board,null,2));
 const erc=await call('run_erc',{schPath:path.join(snapshot,'gas-array.kicad_sch'),reportPath:path.join(out,'baseline-erc.json')});
 const drc=await call('run_drc',{pcbPath:path.join(snapshot,'gas-array.kicad_pcb'),reportPath:path.join(out,'baseline-drc.json')});
 for(const [name,h] of Object.entries(inputs)) if(await hash(path.join(hw,name))!==h) throw new Error('Live source changed: '+name);
 const result={source_sha256:inputs,source_unchanged:true,erc,drc};
 await fs.writeFile(path.join(out,'baseline-validation.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify({source_unchanged:true,erc:erc.summary,drc:drc.summary,components:board.componentCount}));
});
