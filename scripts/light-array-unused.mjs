import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
// MCP has no explicit no-connect action. Preserve the correct electrical pin types and add
// native KiCad no-connect markers only to this enumerated, deliberately unused pin list.
export async function markUnusedPins(call,sch,root){
 const allowed=new Set(['U1.15','U1.18','U2.13','U2.15','U2.18','U3.13','U3.15','U3.18','U4.4','U4.6','U8.17','U8.19','U8.20','U8.21','U8.22']);
 const erc=await call('run_erc',{schPath:sch,reportPath:path.join(root,'reports/pre-markers-erc.json')});
 let source=await fs.readFile(sch,'utf8'),markers=[];
 for(const v of erc.violations){
  if(v.type!=='pin_not_connected')continue;
  const item=v.items[0],m=item.description.match(/Symbol (\w+) Pin (\d+) /);
  assert(m&&allowed.has(m[1]+'.'+m[2]),'Unexpected unused pin: '+item.description);
  markers.push(`(no_connect (at ${item.pos.x} ${item.pos.y}) (uuid "${randomUUID()}"))`);
 }
 if(markers.length){source=source.trimEnd().replace(/\)$/,markers.join('\n')+'\n)\n');await fs.writeFile(sch,source);}
 const final=await call('run_erc',{schPath:sch,reportPath:path.join(root,'reports/initial-erc.json')});
 console.log('ERC',JSON.stringify(final.summary));assert(final.passed,JSON.stringify(final));
}
