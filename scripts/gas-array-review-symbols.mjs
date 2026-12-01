import fs from 'node:fs/promises';
import path from 'node:path';
import {parseSExpr,sexprText,children,child,atom} from '../dist/utils/sexpr.js';
const hw=path.resolve('designs/gas-array-fan/reports/deep-review/revised/hardware');
const sch=path.join(hw,'gas-array.kicad_sch'),lib=path.join(hw,'MCP_gas-array.kicad_sym');
const doc=parseSExpr(await fs.readFile(sch,'utf8')),library=parseSExpr(await fs.readFile(lib,'utf8'));
const renamed={'Device:L':'L_XFL4020','Device:D_Schottky':'D_Schottky_Fan','Connector_Generic:Conn_01x02':'Fan_Wire_2P'};
for(const symbol of children(child(doc,'lib_symbols'),'symbol')){
 const old=atom(symbol[1]),name=renamed[old];if(!name)continue;
 const basename=old.split(':')[1];
 for(const nested of children(symbol,'symbol'))nested[1]=JSON.stringify(atom(nested[1]).replace(basename+'_',name+'_'));
 const local=structuredClone(symbol);local[1]=JSON.stringify(name);library.push(local);
 symbol[1]=JSON.stringify('MCP_gas-array:'+name);
}
for(const symbol of children(doc,'symbol')){
 const id=child(symbol,'lib_id');if(id&&renamed[atom(id[1])])id[1]=JSON.stringify('MCP_gas-array:'+renamed[atom(id[1])]);
}
await fs.writeFile(sch,sexprText(doc)+'\n');await fs.writeFile(lib,sexprText(library)+'\n');
console.log('Saved three explicit local symbols; no suppression of ERC library checks.');
