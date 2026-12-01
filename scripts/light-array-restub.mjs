import fs from 'node:fs/promises';import crypto from 'node:crypto';
import {parseSExpr,sexprText,children,child,atom} from '../dist/utils/sexpr.js';
const root='designs/light-array',file=root+'/hardware/light-array.kicad_sch',s=parseSExpr(await fs.readFile(file,'utf8'));
const nets=JSON.parse(await fs.readFile(root+'/expected-nets.json','utf8')),pinNet=new Map(Object.entries(nets).flatMap(([n,pins])=>pins.map(p=>[p,n])));
for(let i=s.length-1;i>0;i--)if(['wire','label','no_connect'].includes(s[i][0]))s.splice(i,1);
const uuid=()=>['uuid',JSON.stringify(crypto.randomUUID())],num=v=>String(+v.toFixed(4));
for(const n of children(s,'symbol')){
 const ref=atom(children(n,'property').find(p=>atom(p[1])==='Reference')[2]),at=child(n,'at');
 const nx=Math.round(+at[1]/1.27)*1.27,ny=Math.round(+at[2]/1.27)*1.27,dx=nx-(+at[1]),dy=ny-(+at[2]);
 at[1]=num(nx);at[2]=num(ny);for(const prop of children(n,'property')){const q=child(prop,'at');q[1]=num(+q[1]+dx);q[2]=num(+q[2]+dy);}
 const lib=children(child(s,'lib_symbols'),'symbol').find(l=>atom(l[1])===atom(child(n,'lib_id')[1]));
 for(const p of children(lib,'symbol').flatMap(u=>children(u,'pin'))){
  const pa=child(p,'at'),x=+at[1]+(+pa[1]),y=+at[2]-(+pa[2]),name=pinNet.get(ref+'.'+atom(child(p,'number')[1]));
  if(!name){s.push(['no_connect',['at',num(x),num(y)],uuid()]);continue;}
  const a=+pa[3]*Math.PI/180,ex=x-2.54*Math.cos(a),ey=y+2.54*Math.sin(a);
  s.push(['wire',['pts',['xy',num(x),num(y)],['xy',num(ex),num(ey)]],['stroke',['width','0'],['type','default']],uuid()]);
  s.push(['label',JSON.stringify(name),['at',num(ex),num(ey),'0'],['effects',['font',['size','1','1']],['justify',Math.cos(a)>.5?'right':'left','bottom']],uuid()]);
 }
}
await fs.writeFile(file,sexprText(s)+'\n');console.log('Regenerated all pin stubs from declared net membership after presentation rearrangement.');
