import fs from 'node:fs/promises';import path from 'node:path';import {execFileSync} from 'node:child_process';import {withMcp} from './light-array-mcp.mjs';
const python='C:/Users/Arcade/AppData/Local/Programs/KiCad/10.0/bin/python.exe';
await withMcp('wreath-layout',async(call,root)=>{
 const pcbPath=path.join(root,'hardware/light-array.kicad_pcb');const plan=JSON.parse(await fs.readFile(path.join(root,'reports/wreath-plan.json'),'utf8'));
 const sensor=Object.fromEntries(plan.placements.map(c=>[c.reference,c]));
 const placements=[...plan.placements,{reference:'U9',x:21.4,y:32.9},{reference:'R10',x:17.5,y:33.55,rotation:90},{reference:'C15',x:16.3,y:33.55,rotation:90}];
 for(const [u,a,b] of [['U1','C1','C2'],['U2','C3','C4'],['U3','C5','C6']]){
  placements.push({reference:a,x:sensor[u].x-.8,y:sensor[u].y,rotation:90},{reference:b,x:sensor[u].x+1,y:sensor[u].y+1.5,rotation:0});
 }
 for(const [ref,u,dx,dy] of [['C7','U4',0,0],['C8','U5',0,0],['C9','U6',0,0],['C10','U6',1.2,1.8],['R6','U6',-1,-1.5]])placements.push({reference:ref,x:sensor[u].x+dx,y:sensor[u].y+dy,rotation:0});
 await call('update_pcb_layout',{pcbPath,hideValues:true,hideReferences:true,placements});
 console.log(execFileSync(python,['scripts/light-array-pack-layout.py'],{encoding:'utf8',windowsHide:true}));
 await call('update_pcb_layout',{pcbPath,placements:JSON.parse(await fs.readFile(path.join(root,'reports/packed-placements.json'),'utf8'))});
 const board=await call('inspect_pcb',{pcbPath});await fs.writeFile(path.join(root,'reports/wreath-layout-board.json'),JSON.stringify(board,null,2));
 await fs.writeFile(path.join(root,'placements.json'),JSON.stringify(board.components.map(c=>({reference:c.reference,...c.position,rotation:c.rotation,layer:c.layer})),null,2));
 const d=await call('run_drc',{pcbPath,reportPath:path.join(root,'reports/wreath-layout-drc.json')});console.log(JSON.stringify(d.summary));console.log(JSON.stringify(d.violations.filter(v=>v.category!=='unconnected_items')));
});
