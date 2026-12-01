// Rev C electrical changes, preserving the released Rev B archive and all unrelated symbols.
import fs from 'node:fs/promises';import crypto from 'node:crypto';import assert from 'node:assert/strict';
import {parseSExpr,sexprText,children,child,atom} from '../dist/utils/sexpr.js';
const root='designs/light-array',hw=root+'/hardware',file=hw+'/light-array.kicad_sch';
assert.ok((await fs.stat(root+'/release/Light-Array-B-2026-11-30.zip')).size>30000000);
const s=parseSExpr(await fs.readFile(file,'utf8')),libs=child(s,'lib_symbols'),q=JSON.stringify,uid=()=>['uuid',q(crypto.randomUUID())];
const prop=(n,key)=>children(n,'property').find(p=>atom(p[1])===key),ref=n=>atom(prop(n,'Reference')[2]);
const find=r=>children(s,'symbol').find(n=>ref(n)===r),lib=n=>children(libs,'symbol').find(l=>atom(l[1])===atom(child(n,'lib_id')[1]));
const pins=n=>children(lib(n),'symbol').flatMap(u=>children(u,'pin'));
const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.0001,xy=n=>[+n[1],+n[2]];
function endpoints(n){const [x,y]=xy(child(n,'at'));return pins(n).map(p=>{const a=child(p,'at');return[x+(+a[1]),y-(+a[2])];});}
function remove(r){const n=find(r);assert.ok(n,r);const pp=endpoints(n),ws=children(s,'wire').filter(w=>pp.some(p=>near(xy(children(child(w,'pts'),'xy')[0]),p))),ends=ws.flatMap(w=>children(child(w,'pts'),'xy')).map(xy);const rm=[n,...ws,...children(s,'label').filter(l=>ends.some(p=>near(xy(child(l,'at')),p))),...children(s,'no_connect').filter(l=>pp.some(p=>near(xy(child(l,'at')),p)))];for(const item of rm)s.splice(s.indexOf(item),1);}
assert.ok(find('Q1')&&!find('U12'),'Run once on Rev B');
await fs.copyFile(file,root+'/review-2026-11-30/rev-b-before-electrical-review.kicad_sch');
remove('Q1');remove('Q2');
const fp='LightArray:TI_DCT0008A_SSOP8',pinnames={1:'GND',2:'VREF1',3:'SCL1',4:'SDA1',5:'SDA2',6:'SCL2',7:'VREF2',8:'EN'};
const body=['symbol',q('PCA9306_1_1'),['rectangle',['start','-10.16','10.16'],['end','10.16','-10.16'],['stroke',['width','.254'],['type','default']],['fill',['type','background']]]];
for(let i=1;i<=8;i++){const left=i<=4,y=7.62-((i-1)%4)*5.08;body.push(['pin',i===1?'power_in':'passive','line',['at',left?'-12.7':'12.7',String(y),left?'0':'180'],['length','2.54'],['name',q(pinnames[i]),['effects',['font',['size','.95','.95']]]],['number',q(String(i)),['effects',['font',['size','1.27','1.27']]]]]);}
const l=['symbol',q('MCP_light-array:PCA9306'),['pin_names',['offset','.508']],['in_bom','yes'],['on_board','yes'],body];libs.push(l);
const local=parseSExpr(await fs.readFile(hw+'/MCP_light-array.kicad_sym','utf8')),lc=structuredClone(l);lc[1]=q('PCA9306');local.push(lc);await fs.writeFile(hw+'/MCP_light-array.kicad_sym',sexprText(local)+'\n');
const nets=JSON.parse(await fs.readFile(root+'/expected-nets.json','utf8'));for(const a of Object.values(nets))for(let i=a.length-1;i>=0;i--)if(/^Q[12]\./.test(a[i]))a.splice(i,1);
const additions=[];
function add(r,template,library,value,footprint,x,y,connections,pcb){
 const n=structuredClone(find(template)),old=xy(child(n,'at')),dx=x-old[0],dy=y-old[1];child(n,'uuid')[1]=uid()[1];child(n,'lib_id')[1]=q(library);child(n,'at')[1]=String(x);child(n,'at')[2]=String(y);
 for(const p of children(n,'property')){const a=child(p,'at');a[1]=String(+a[1]+dx);a[2]=String(+a[2]+dy);}
 prop(n,'Reference')[2]=q(r);prop(n,'Value')[2]=q(value);prop(n,'Footprint')[2]=q(footprint);
 if(r==='U12'){child(prop(n,'Reference'),'at').splice(1,3,String(x),String(y-17.78),'0');child(prop(n,'Value'),'at').splice(1,3,String(x),String(y-15.24),'0');}
 n.splice(0,n.length,...n.filter(v=>!Array.isArray(v)||v[0]!=='pin'));for(const p of pins(n))n.push(['pin',child(p,'number')[1],uid()]);
 const inst=child(child(child(n,'instances'),'project'),'path');child(inst,'reference')[1]=q(r);s.push(n);
 for(const p of pins(n)){const number=atom(child(p,'number')[1]),net=connections[number];assert.ok(net,r+'.'+number);const a=child(p,'at'),px=x+(+a[1]),py=y-(+a[2]),ang=+a[3],ex=px+([0,180].includes(ang)?(ang===0?-5.08:5.08):0),ey=py+([90,270].includes(ang)?(ang===90?5.08:-5.08):0);
  s.push(['wire',['pts',['xy',String(px),String(py)],['xy',String(ex),String(ey)]],['stroke',['width','0'],['type','default']],uid()]);
  const rotation=[0,180].includes(ang)?0:90;const just=ang===0?'right':'left';
  s.push(['label',q(net),['at',String(ex),String(ey),String(rotation)],['effects',['font',['size','1.27','1.27']],['justify',just,'bottom']],uid()]);
  (nets[net]??=[]).push(r+'.'+number);
 }
 additions.push({reference:r,value,footprint,uuid:atom(child(n,'uuid')[1]),...pcb,nets:connections});
}
add('U12','U9','MCP_light-array:PCA9306','PCA9306DCTR',fp,386.08,133.35,{1:'GND',2:'V1V8',3:'SCL_1V8',4:'SDA_1V8',5:'SDA',6:'SCL',7:'I2C_BIAS',8:'I2C_BIAS'},{x:32.2,y:24,rotation:0});
add('R26','R20','Device:R','200k','Resistor_SMD:R_0402_1005Metric',448.31,124.46,{1:'V3V3',2:'I2C_BIAS'},{x:35.5,y:27,rotation:0});
add('R27','R20','Device:R','1.5k 1%','Resistor_SMD:R_0402_1005Metric',448.31,153.67,{1:'V1V8',2:'GND'},{x:7,y:31.75,rotation:0});
add('C26','C15','Device:C','100pF C0G','Capacitor_SMD:C_0402_1005Metric',486.41,133.35,{1:'I2C_BIAS',2:'GND'},{x:35.5,y:28.5,rotation:0});
add('C27','C15','Device:C','1uF','Capacitor_SMD:C_0603_1608Metric',330.2,133.35,{1:'V1V8',2:'GND'},{x:31,y:29.5,rotation:0});
add('C28','C15','Device:C','4.7uF','Capacitor_SMD:C_0603_1608Metric',580.39,118.11,{1:'V3V3',2:'GND'},{x:10,y:24,rotation:0});
const changes={R8:'1.5k 1%',C23:'4.7uF',C24:'4.7uF',U7:'SST25PF040C-40I/SN'};for(const [r,v]of Object.entries(changes))prop(find(r),'Value')[2]=q(v);
for(const t of children(s,'text'))t[1]=q(atom(t[1]).replaceAll('Light Array B','Light Array C').replaceAll('17.5 mA MAX EACH','12.5 mA NOMINAL EACH'));
const tb=child(s,'title_block');child(tb,'title')[1]=q('Light Array C - UV / VIS / NIR / SWIR');child(tb,'rev')[1]=q('C');
await fs.writeFile(file,sexprText(s)+'\n');await fs.writeFile(root+'/expected-nets.json',JSON.stringify(nets,null,2));
let parts=JSON.parse(await fs.readFile(root+'/components.json','utf8')).filter(p=>!['Q1','Q2'].includes(p.reference));
for(const p of parts)if(changes[p.reference])p.value=changes[p.reference];
for(const p of additions)parts.push({reference:p.reference,symbol:p.reference==='U12'?'PCA9306':p.reference[0]==='R'?'resistor':'capacitor',value:p.value,footprint:p.footprint,exclude_from_bom:false});
await fs.writeFile(root+'/components.json',JSON.stringify(parts,null,2));await fs.writeFile(root+'/review-2026-11-30/revc-additions.json',JSON.stringify({additions,changes,sheet_uuid:atom(child(s,'uuid')[1])},null,2));
console.log('Rev C schematic: PCA9306 + bias/filter/bleeder, local sensor decoupling, conservative LED limit, approved flash.');
