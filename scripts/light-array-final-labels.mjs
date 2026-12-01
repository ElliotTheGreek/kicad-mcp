import fs from 'node:fs/promises';
import {parseSExpr,sexprText,children,child,atom} from '../dist/utils/sexpr.js';
const base='designs/light-array/hardware/';
for(const name of ['light-array.kicad_sch','MCP_light-array.kicad_sym']){
 const file=base+name,s=parseSExpr(await fs.readFile(file,'utf8'));
 const libs=name.endsWith('_sch')?children(child(s,'lib_symbols'),'symbol'):children(s,'symbol');
 for(const lib of libs){
  if(name.endsWith('_sch')&&!atom(lib[1]).startsWith('MCP_light-array:'))continue;
  const names=child(lib,'pin_names');if(names)child(names,'offset')[1]='0.508';
  for(const unit of children(lib,'symbol'))for(const p of children(unit,'pin')){
   const size=child(child(child(p,'name'),'effects'),'font');if(size){const a=child(size,'size');a[1]='0.95';a[2]='0.95';}
   // Supply net labels and pin numbers remain visible. Suppress inward-facing
   // vertical power names that overlap the top/bottom signal rows.
   if(atom(p[1])==='power_in' && [90,270].includes(+child(p,'at')[3]))child(p,'name')[1]='"~"';
  }
 }
 if(name.endsWith('_sch')){
  child(child(s,'title_block'),'title')[1]='"Light Array C - UV / VIS / NIR / SWIR"';
  for(const n of children(s,'symbol')){
   const props=children(n,'property'),r=atom(props.find(p=>atom(p[1])==='Reference')[2]),a=child(n,'at');
   for(const prop of props){const key=atom(prop[1]);
    if((r.startsWith('D')||r==='JP1'||r==='J4')&&['Reference','Value'].includes(key)){
     const at=child(prop,'at');at[1]=a[1];at[2]=String(+a[2]-(key==='Reference'?6.35:3.81));at[3]='0';
    }
    if(r.startsWith('TP')&&key==='Value'){const e=child(prop,'effects');if(!e.includes('hide'))e.push('hide');}
   }
  }
 }
 await fs.writeFile(file,sexprText(s)+'\n');
}
console.log('Improved schematic label readability without changing pin positions, stubs or nets.');
