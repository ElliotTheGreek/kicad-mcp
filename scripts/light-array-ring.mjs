import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {withMcp} from './light-array-mcp.mjs';
import {getConfig,getKiCadCliPath} from '../dist/config.js';
const python=path.join(path.dirname(getKiCadCliPath(getConfig())),'python.exe');
const targets={
 U1:[16.9,9.9],U2:[22.5,9.9],U3:[28.1,9.9],U4:[33.5,18],U5:[34,24.4],U6:[30.6,32,270],PD1:[23,35],
 U7:[11,8],U8:[35,34],U9:[21.9,34.1],U10:[14,39],U11:[6.5,27,90],Q1:[10,17,90],Q2:[10,24,90],
 J1:[3.25,22.5,270],J2:[41.75,22.5,90],J3:[41,36.5],J4:[39,8,90],J5:[4,9],JP1:[5.5,35],
 H1:[2.5,2.5],H2:[42.5,2.5],H3:[2.5,42.5],H4:[42.5,42.5],H5:[22.5,22.5],
 D1:[8,12],D2:[11,5],D3:[22.5,5],D4:[31,5],D5:[37,13,90],D6:[36.8,18,90],D7:[37,29,90],D8:[33.5,39],D9:[26.5,40],D10:[18.5,40],D11:[9,34,90],
 C1:[17.55,7,90],C2:[19,10.4],C3:[23.15,7,90],C4:[24.6,10.4],C5:[28.75,7,90],C6:[30.2,10.4],
 C7:[33.5,18],C8:[34,24.4],C9:[32,30],C10:[34,32],C11:[14.8,8.7],C12:[35.75,37.9,90],C13:[40,32.5],C14:[42,32.5],
 C15:[16.8,34.75,90],C16:[26.7,36],C17:[28,40],C18:[24.7,36.6],C19:[12,41.5],C20:[14,41.5],C21:[17.5,39.5],C22:[8.5,41],C23:[6,24.4],C24:[6,30],C25:[5,20,90],
 R1:[20,5.8],R2:[20,7.4],R3:[8,11],R4:[8,12.5],R5:[8,14],R6:[33,29],R7:[14.7,6],R8:[33.8,38.3],R9:[39,39],
 R10:[18,34.75,90],R11:[26.7,33],R12:[26.7,34.5],R13:[30,40.5],R14:[17.8,37,90],R15:[17.8,39,90],R16:[10.5,39],R17:[8.5,39],R18:[11.5,14.7,90],R19:[11.5,27,90],R20:[34,15.5],R21:[4.5,38],R22:[6.5,38],R23:[36,25.5],R24:[33,31],R25:[11.5,35.5],
 TP1:[15,5],TP2:[17,5],TP3:[5,32],TP4:[23,42],TP5:[20,42],TP6:[15,7],TP7:[17,7],TP8:[8,16],TP9:[35,13],TP10:[36,27],TP11:[34,33],TP12:[39,40],TP13:[12,36],TP14:[42,31]
};
await withMcp('ring-layout',async(call,root)=>{
 const pcb=path.join(root,'hardware/light-array.kicad_pcb');
 const placements=Object.entries(targets).map(([reference,[x,y,rotation=0]])=>({reference,x,y,rotation}));
 await call('update_pcb_layout',{pcbPath:pcb,hideValues:true,hideReferences:true,placements});
 console.log(execFileSync(python,['scripts/light-array-pack-layout.py'],{encoding:'utf8',windowsHide:true}).split('\n')[0]);
 await call('update_pcb_layout',{pcbPath:pcb,placements:JSON.parse(await fs.readFile(path.join(root,'reports/packed-placements.json'),'utf8'))});
 const board=await call('inspect_pcb',{pcbPath:pcb});await fs.writeFile(path.join(root,'reports/layout-board.json'),JSON.stringify(board,null,2));
 await fs.writeFile(path.join(root,'placements.json'),JSON.stringify(board.components.map(c=>({reference:c.reference,...c.position,rotation:c.rotation,layer:c.layer})),null,2));
 const d=await call('run_drc',{pcbPath:pcb,reportPath:path.join(root,'reports/layout-drc.json')});console.log('DRC',JSON.stringify(d.summary));console.log(JSON.stringify(d.violations.filter(v=>v.category!=='unconnected_items')));
});
