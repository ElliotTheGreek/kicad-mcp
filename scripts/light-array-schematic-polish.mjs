import fs from 'node:fs/promises';import crypto from 'node:crypto';import assert from 'node:assert/strict';
import {parseSExpr,sexprText,children,child,atom} from '../dist/utils/sexpr.js';
const file='designs/light-array/hardware/light-array.kicad_sch',s=parseSExpr(await fs.readFile(file,'utf8'));
const symbols=children(s,'symbol'),libs=children(child(s,'lib_symbols'),'symbol');
const ref=n=>atom(children(n,'property').find(p=>atom(p[1])==='Reference')[2]);
const plans={},put=(r,x,y)=>plans[r]=[x,y];
[['U1',60],['U2',150],['U3',240]].forEach(([r,x])=>put(r,x,85));
['C1','C2','C3','C4','C5','C6'].forEach((r,i)=>put(r,40+i*45,145));
['R1','R2','R3','R4','R5','#FLG1'].forEach((r,i)=>put(r,40+i*45,185));
[['U7',65],['J5',155],['C11',230],['R7',275]].forEach(([r,x])=>put(r,x,270));
put('PD1',55,380);put('U9',145,380);put('U10',245,380);
['R10','C15','R11','R12','C16','R13','C17','C18','R14','R15','C19','C20','C21','R16','R17','C22','#FLG3','R25'].forEach((r,i)=>put(r,40+i%6*45,435+Math.floor(i/6)*40));
put('U4',355,70);put('U11',450,70);put('Q1',355,135);put('Q2',450,135);
['C7','C23','C24','R18','R19','R20'].forEach((r,i)=>put(r,330+i*32,185));
put('U5',580,75);put('U6',730,75);
['C8','C9','C10','R6','R23','R24'].forEach((r,i)=>put(r,545+i*48,160));
put('U8',365,300);['C12','R8','R9'].forEach((r,i)=>put(r,330+i*35,380));
Array.from({length:11},(_,i)=>put('D'+(i+1),455+i%5*76,260+Math.floor(i/5)*43));
['J3','J4','C13','C14','#FLG2'].forEach((r,i)=>put(r,455+i*76,380));
['J1','J2','JP1'].forEach((r,i)=>put(r,355+i*72,460));
['R21','R22','C25'].forEach((r,i)=>put(r,355+i*72,515));
[...Array.from({length:14},(_,i)=>'TP'+(i+1)),...Array.from({length:5},(_,i)=>'H'+(i+1))].forEach((r,i)=>put(r,595+i%7*32,460+Math.floor(i/7)*38));
const near=(a,b)=>Math.abs(a[0]-b[0])<.0001&&Math.abs(a[1]-b[1])<.0001;
const xy=n=>[+n[1],+n[2]],mov=(n,dx,dy)=>{n[1]=String(+(+n[1]+dx).toFixed(4));n[2]=String(+(+n[2]+dy).toFixed(4));};
const bundles=symbols.map(n=>{
 const r=ref(n),at=child(n,'at'),x=+at[1],y=+at[2];assert.ok(plans[r],r);assert.equal(+at[3],0,'Unsupported rotation '+r);
 const lib=libs.find(l=>atom(l[1])===atom(child(n,'lib_id')[1]));assert.ok(lib,r);
 const pins=children(lib,'symbol').flatMap(u=>children(u,'pin')).map(p=>{const a=child(p,'at');return [x+(+a[1]),y-(+a[2])];});
 const wires=children(s,'wire').filter(w=>pins.some(p=>near(xy(children(child(w,'pts'),'xy')[0]),p)));
 const ends=wires.flatMap(w=>children(child(w,'pts'),'xy')).map(xy);
 const labels=children(s,'label').filter(l=>ends.some(p=>near(xy(child(l,'at')),p)));
 const nc=children(s,'no_connect').filter(l=>pins.some(p=>near(xy(child(l,'at')),p)));
 return {n,r,x,y,wires,labels,nc};
});
const allW=bundles.flatMap(b=>b.wires);for(const w of new Set(allW)){const owners=bundles.filter(b=>b.wires.includes(w));if(owners.length>1)console.log('Duplicate stub',owners.map(b=>b.r),sexprText(w));}assert.equal(new Set(allW).size,allW.length,'Stub assigned twice');assert.equal(allW.length,children(s,'wire').length,'Unassigned wire');
for(const b of bundles){const [tx,ty]=plans[b.r],dx=tx-b.x,dy=ty-b.y;mov(child(b.n,'at'),dx,dy);for(const p of children(b.n,'property'))mov(child(p,'at'),dx,dy);for(const w of b.wires)for(const e of children(child(w,'pts'),'xy'))mov(e,dx,dy);for(const l of [...b.labels,...b.nc])mov(child(l,'at'),dx,dy);}
const text=(value,x,y,size=2)=>s.push(['text',JSON.stringify(value),['at',String(x),String(y),'0'],['effects',['font',['size',String(size),String(size)]],['justify','left','top']],['uuid',JSON.stringify(crypto.randomUUID())]]);
for(const [title,x,y,w,h] of [['01  TRIAD / 18 FILTERED CHANNELS',20,20,285,190],['02  GEN-2 FIRMWARE / PROGRAMMING',20,220,285,100],['03  InGaAs / DIFFERENTIAL ADC',20,330,285,225],['04  AS7343 / 1.8 V DOMAIN',315,20,195,190],['05  UV / PROXIMITY / AMBIENT',520,20,295,190],['06  11 EXCITATION LEDs / 17.5 mA MAX EACH',315,220,500,185],['07  HOST / 3.3 V POWER',315,415,255,140],['08  TEST POINTS / MECHANICAL',580,415,235,140]]){
 s.push(['rectangle',['start',String(x),String(y)],['end',String(x+w),String(y+h)],['stroke',['width','.254'],['type','default']],['fill',['type','none']],['uuid',JSON.stringify(crypto.randomUUID())]]);text(title,x+5,y+5);
}
text('Light Array A | 45 x 45 x 1.2 mm, 4 layers, central opening D18 mm\n7-bit host I2C: AS7343 39, ADS1115 48, Triad 49, LTR390 53, VCNL4040 60, TLC59116 61\n3.3 V host only. J3: 5 V LED power. J4: normally-open enclosure interlock loop.\nSeparate UV/IR illumination; use an opaque enclosure. See assembly guide and bring-up tests.',25,565,1.5);
await fs.writeFile(file,sexprText(s)+'\n');console.log('Grouped 103 symbols and all label stubs; electrical netlist must be re-audited.');
