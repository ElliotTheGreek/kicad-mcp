import fs from 'node:fs/promises';import path from 'node:path';import {withMcp} from './light-array-mcp.mjs';
await withMcp('export',async(call,root)=>{
 const pcbPath=path.join(root,'hardware/light-array.kicad_pcb'),schPath=pcbPath.replace('.kicad_pcb','.kicad_sch');
 await call('export_netlist',{schPath,outputPath:path.join(root,'reports/actual-netlist.xml')});
 const erc=await call('run_erc',{schPath,reportPath:path.join(root,'reports/final-erc.json')});
 const drc=await call('run_drc',{pcbPath,reportPath:path.join(root,'reports/final-drc.json')});
 if(!erc.passed||!drc.passed)throw new Error(JSON.stringify({erc:erc.summary,drc:drc.summary,issues:drc.violations}));
 const board=await call('inspect_pcb',{pcbPath});await fs.writeFile(path.join(root,'reports/final-board.json'),JSON.stringify(board,null,2));
 await call('export_bom',{schPath,outputPath:path.join(root,'fabrication/kicad-bom.csv')});
 console.log(JSON.stringify({erc:erc.summary,drc:drc.summary,components:board.componentCount,tracksIncludingVias:board.trackCount,vias:board.viaCount,zones:board.zoneCount}));
});
