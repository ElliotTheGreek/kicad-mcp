// Presentation-only postprocessing. UUIDs and connectivity are preserved and audited after export.
import fs from 'node:fs/promises';
import {parseSExpr,sexprText,children,child,atom} from '../dist/utils/sexpr.js';
const root=process.env.GAS_ARRAY_DIR||'designs/gas-array',fan=process.env.GAS_ARRAY_FAN==='1';
const file=root+'/hardware/gas-array.kicad_sch';
const s=parseSExpr(await fs.readFile(file,'utf8'));
const libFile=root+'/hardware/MCP_gas-array.kicad_sym';
const lib=parseSExpr(await fs.readFile(libFile,'utf8'));
function translate(at,dx,dy){at[1]=String(+(Number(at[1])+dx).toFixed(4));at[2]=String(+(Number(at[2])+dy).toFixed(4));}
function symbol(ref){return children(s,'symbol').find(n=>children(n,'property').some(p=>atom(p[1])==='Reference'&&atom(p[2])===ref));}
function move(ref,targetY){
 const n=symbol(ref),at=child(n,'at'),x=Number(at[1]),y=Number(at[2]),dy=+(targetY-y).toFixed(4);
 if(!dy)return;
 const near=p=>Math.abs(Number(p[1])-x)<4&&Math.abs(Number(p[2])-y)<7;
 const wires=children(s,'wire').filter(w=>children(child(w,'pts'),'xy').every(near));
 const endpoints=wires.flatMap(w=>children(child(w,'pts'),'xy'));
 const labels=children(s,'label').filter(l=>endpoints.some(p=>Number(p[1])===Number(child(l,'at')[1])&&Number(p[2])===Number(child(l,'at')[2])));
 for(const w of wires)for(const p of children(child(w,'pts'),'xy'))translate(p,0,dy);
 for(const l of labels)translate(child(l,'at'),0,dy);
 translate(at,0,dy);for(const p of children(n,'property'))translate(child(p,'at'),0,dy);
}
for(const ref of ['R2','R3','R4','R5','R6','C13'])move(ref,78.74);
move('#FLG1',170.18);
// Repair the earlier draft polish's over-broad label selection, if present.
for(const l of children(s,'label'))if(atom(l[1])==='SGP_VDD'&&Number(child(l,'at')[1])===20.32&&Number(child(l,'at')[2])===163.83)child(l,'at')[2]='143.51';
const jp=symbol('JP1');
for(const p of children(jp,'property'))if(['Reference','Value'].includes(atom(p[1]))){const at=child(p,'at');at[1]='365.76';at[2]=atom(p[1])==='Reference'?'110.49':'123.19';}
for(const p of children(symbol('U7'),'property'))if(['Reference','Value'].includes(atom(p[1]))){const at=child(p,'at');at[1]='294.64';at[2]=atom(p[1])==='Reference'?'22.86':'25.4';}
// Give horizontal sensor pin names room beside the vertical supply-pin names.
for(const name of ['BME68x_I2C','SGP41','ENS160',...(fan?['TCA9536_DGK_Fan']:[])]){
 const embedded=children(child(s,'lib_symbols'),'symbol').find(n=>atom(n[1]).endsWith(':'+name));
 const catalog=children(lib,'symbol').find(n=>atom(n[1])===name);
 const units=children(embedded,'symbol'),rect=units.flatMap(u=>children(u,'rectangle'))[0];
 if(Number(child(rect,'end')[1])===12.7)continue;
 for(const p of units.flatMap(u=>children(u,'pin'))){
  const at=child(p,'at'),angle=Number(at[3]);if(![0,180].includes(angle))continue;
  const dx=angle===0?-5.08:5.08;
  for(const inst of children(s,'symbol').filter(n=>atom(child(n,'lib_id')[1]).endsWith(':'+name))){
   const center=child(inst,'at');if(Number(center[3])!==0)throw new Error('Polish only supports unrotated sensor symbols');
   const px=+(Number(center[1])+Number(at[1])).toFixed(4),py=+(Number(center[2])-Number(at[2])).toFixed(4);
   const wires=children(s,'wire').filter(w=>children(child(w,'pts'),'xy').some(p=>Number(p[1])===px&&Number(p[2])===py));
   const nc=children(s,'no_connect').find(n=>Number(child(n,'at')[1])===px&&Number(child(n,'at')[2])===py);
   if(!wires.length&&nc){translate(child(nc,'at'),dx,0);continue;}
   if(wires.length!==1)throw new Error('Expected exactly one label stub for '+name+'.'+atom(child(p,'number')[1]));
   const endpoints=children(child(wires[0],'pts'),'xy');
   for(const l of children(s,'label'))if(endpoints.some(p=>Number(p[1])===Number(child(l,'at')[1])&&Number(p[2])===Number(child(l,'at')[2])))translate(child(l,'at'),dx,0);
   for(const e of endpoints)translate(e,dx,0);
  }
 }
 for(const definition of [embedded,catalog])for(const unit of children(definition,'symbol')){
  for(const r of children(unit,'rectangle')){child(r,'start')[1]='-12.7';child(r,'end')[1]='12.7';}
  for(const p of children(unit,'pin')){const at=child(p,'at');if(Number(at[3])===0)translate(at,-5.08,0);if(Number(at[3])===180)translate(at,5.08,0);}
 }
}
if(fan){
 child(child(s,'title_block'),'title')[1]=JSON.stringify('Gas Array B - Sensors and 5 V fan');
 for(const [ref,x,y] of [['U9',455.93,20.32],['U10',449.58,88.9],['U11',553.72,91.44],['L1',551.18,73.66],['D1',523.24,195.58],['R13',517.525,135.89],['R14',542.925,135.89]]){
  for(const p of children(symbol(ref),'property'))if(['Reference','Value'].includes(atom(p[1]))){const at=child(p,'at');at[1]=String(x);at[2]=String(atom(p[1])==='Reference'?y:y+2.54);}
 }
}
const notes='I2C addresses (7 bit): U1 76, U2 77, U3 36, U4 59, U5 52, U6 37.'+(fan?' U9 41.':'')+'\nU3 and U6: LTC4316 XOR mask 40; native addresses 76 and 77.\nJ1/J2 parallel Qwiic: 1 GND, 2 +3.3 V, 3 SDA, 4 SCL.\nJP1 bridged: 4.7k main pull-ups ON; cut bridge if the host has sufficient pull-ups.\nM1.6 mounting: 1.8 mm NPTH; screw heads <=3.0 mm. See assembly and bring-up guide.';
if(!children(s,'text').some(n=>atom(n[1]).startsWith('I2C addresses')))
 s.push(['text',JSON.stringify(notes),['at','177.8','228.6','0'],['effects',['font',['size','1.5','1.5']],['justify','left','top']],['uuid','"5d62d424-3721-47cb-8d0b-ce350322ea56"']]);
if(fan&&!children(s,'text').some(n=>atom(n[1]).startsWith('FAN:')))
 s.push(['text',JSON.stringify('FAN: J3.1 RED +5 V / J3.2 BLACK GND; 200 mA continuous.\nU9 0x41: P0 input-power enable; P1 boost enable; P2 FAULTn.\nBoth enables pulled low at power-up. Write OFF before setting outputs.\nUse TPS2553DBVR-1 latch-off variant; 37.4k 1% input limit.\nProvide a 3.3 V source with 1 A available to this board.\nFan startup, voltage drop and thermal behavior require prototype testing.\nNo PWM, tachometer or communication-loss watchdog.'),['at','396.24','228.6','0'],['effects',['font',['size','1.3','1.3']],['justify','left','top']],['uuid','"ead04a60-1c25-48e8-a353-b10315d8b114"']]);
await fs.writeFile(file,s.map((n,i)=>i===0?n:sexprText(n)).join('\n').replace(/^kicad_sch/,'(kicad_sch')+'\n)\n');
await fs.writeFile(libFile,sexprText(lib)+'\n');
console.log('Polished labels without changing symbol UUIDs. Re-export and audit netlist next.');
