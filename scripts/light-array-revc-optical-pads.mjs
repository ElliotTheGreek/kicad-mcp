import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {parseSExpr,sexprText,children,child,atom} from '../dist/utils/sexpr.js';
const root='designs/light-array',file=root+'/hardware/light-array.kicad_sch',s=parseSExpr(await fs.readFile(file,'utf8')),libs=child(s,'lib_symbols');
const find=r=>children(s,'symbol').find(n=>children(n,'property').some(p=>atom(p[1])==='Reference'&&atom(p[2])===r));
const d=find('D2');assert.equal(atom(child(d,'lib_id')[1]),'Device:LED');
const l=structuredClone(children(libs,'symbol').find(l=>atom(l[1])==='Device:LED'));l[1]='"MCP_light-array:VLMU3100_A1K2"';
for(const u of children(l,'symbol')){u[1]=JSON.stringify(atom(u[1]).replace('LED','VLMU3100_A1K2'));for(const p of children(u,'pin'))child(p,'number')[1]=JSON.stringify(atom(child(p,'number')[1])==='1'?'2':'1');}
libs.push(l);child(d,'lib_id')[1]=l[1];for(const p of children(d,'pin'))p[1]=JSON.stringify(atom(p[1])==='1'?'2':'1');
const localfile=root+'/hardware/MCP_light-array.kicad_sym',local=parseSExpr(await fs.readFile(localfile,'utf8')),lc=structuredClone(l);lc[1]='"VLMU3100_A1K2"';local.push(lc);await fs.writeFile(localfile,sexprText(local)+'\n');
const fps={D2:'LightArray:VLMU3100_A1K2',D3:'LightArray:VLMW1300',D4:'LightArray:VSMY18_19',D5:'LightArray:VSMY18_19'};
for(const[r,fp]of Object.entries(fps))children(find(r),'property').find(p=>atom(p[1])==='Footprint')[2]=JSON.stringify(fp);
await fs.writeFile(file,sexprText(s)+'\n');
const np=root+'/expected-nets.json',nets=JSON.parse(await fs.readFile(np,'utf8'));for(const a of Object.values(nets))for(let i=0;i<a.length;i++)if(/^D2\.[12]$/.test(a[i]))a[i]=a[i]==='D2.1'?'D2.2':'D2.1';await fs.writeFile(np,JSON.stringify(nets,null,2));
const cp=root+'/components.json',parts=JSON.parse(await fs.readFile(cp,'utf8'));for(const p of parts)if(fps[p.reference])p.footprint=fps[p.reference];await fs.writeFile(cp,JSON.stringify(parts,null,2));
console.log('D2 pin numbers now match Vishay: 1 anode, 2 cathode. Optical land-pattern library names updated.');
