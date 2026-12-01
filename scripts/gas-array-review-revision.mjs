// Prepare reviewed schematic metadata and capacitor selections on an isolated copy.
import fs from 'node:fs/promises';
import path from 'node:path';
import {parseSExpr,sexprText,children,child,atom} from '../dist/utils/sexpr.js';
const base=path.resolve('designs/gas-array-fan');
const hw=path.join(base,'reports/deep-review/revised/hardware');
await fs.mkdir(hw,{recursive:true});
await fs.cp(path.join(base,'hardware'),hw,{recursive:true,filter:p=>!p.includes('.mcp-routing')&&!p.endsWith('.mcp-backup')&&!p.endsWith('.lck')});
const schPath=path.join(hw,'gas-array.kicad_sch');
const doc=parseSExpr(await fs.readFile(schPath,'utf8'));
const libs=child(doc,'lib_symbols');
const filters={'Device:L':'GasArray:XFL4020','Device:D_Schottky':'Diode_SMD:Nexperia_CFP3_SOD-123W','Connector_Generic:Conn_01x02':'GasArray:Fan_Wire_2P'};
for(const symbol of children(libs,'symbol')){
 const selected=filters[atom(symbol[1])];if(!selected)continue;
 const prop=children(symbol,'property').find(x=>atom(x[1])==='ki_fp_filters');
 if(!prop)throw new Error('Missing expected generic-symbol filter');
 prop[2]=JSON.stringify(atom(prop[2])+' '+selected);
}
for(const symbol of children(doc,'symbol')){
 const props=children(symbol,'property');const p=n=>props.find(x=>atom(x[1])===n);
 const ref=atom(p('Reference')?.[2]);
 if(['C9','C10'].includes(ref)){
  p('Value')[2]=JSON.stringify('4.7uF');
  p('Footprint')[2]=JSON.stringify('Capacitor_SMD:C_0603_1608Metric');
 }
 if(['C20','C21'].includes(ref))p('Value')[2]=JSON.stringify('22uF');
}
await fs.writeFile(schPath,sexprText(doc)+'\n');
const proPath=path.join(hw,'gas-array.kicad_pro');const pro=JSON.parse(await fs.readFile(proPath,'utf8'));
pro.board.design_settings.rule_severities=Object.fromEntries(['missing_courtyard','track_not_centered_on_via','tuning_profile_track_geometries','footprint_filters_mismatch','footprint_type_mismatch'].map(k=>[k,'error']));
await fs.writeFile(proPath,JSON.stringify(pro,null,2)+'\n');
console.log(hw);
