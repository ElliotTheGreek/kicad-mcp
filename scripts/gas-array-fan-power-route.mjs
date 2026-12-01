// Compact boost switching loop and local bypass connections before global routing.
import path from 'node:path';
import assert from 'node:assert/strict';
import {withMcp} from './gas-array-mcp.mjs';
process.env.GAS_ARRAY_DIR='designs/gas-array-fan';
await withMcp('fan-power-route',async(call,root)=>{
 const pcbPath=path.join(root,'hardware/gas-array.kicad_pcb');
 const pre=await call('run_drc',{pcbPath});
 assert.equal(pre.violations.filter(v=>v.category!=='unconnected_items'&&v.type!=='via_dangling').length,0,JSON.stringify(pre.violations));
 const b=await call('inspect_pcb',{pcbPath});
 const p=(ref,n)=>{const a=b.components.find(c=>c.reference===ref).pads.find(p=>p.number===String(n));return {x:a.x,y:a.y};};
 const xy=(x,y)=>({x,y}),segments=[];
 function trace(net,points,width=.3,layer='B.Cu'){
  for(let i=1;i<points.length;i++)segments.push({net:'/'+net,start:points[i-1],end:points[i],width,layer});
 }
 trace('FAN_SW',[p('U11',5),xy(17,5.1)],.3);
 trace('FAN_SW',[xy(17,5.1),p('L1',2)],.6);
 trace('FAN_5V',[p('U11',6),xy(18.1,5.7875)],.3);
 trace('FAN_5V',[xy(18.1,5.7875),xy(18.5125,6.2),p('C20',1)],.5);
 trace('GND',[p('U11',4),xy(16,5.7875)],.3);
 trace('GND',[xy(16,5.7875),xy(15.7875,6),p('C19',2)],.5);
 trace('GND',[xy(16,5.7875),xy(16,5.2)],.4);
 trace('FAN_VIN',[p('U11',3),xy(16,7.2125)],.3);
 trace('FAN_VIN',[xy(16,7.2125),xy(15.3125,7.9),p('C19',1)],.5);
 trace('FAN_VIN',[p('U10',6),xy(12.25,.7),xy(17,.7),p('L1',1)],.5);
 trace('FAN_VIN',[p('L1',1),xy(20.35,1.515),p('C23',1)],.5);
 trace('FAN_VIN',[xy(13.8,.7),xy(13.8,.85)],.5);
 trace('FAN_VIN',[xy(13.8,.85),xy(13.8,8.3)],.5,'In1.Cu');
 trace('FAN_VIN',[xy(13.8,8.3),xy(14.2,7.9),p('C19',1)],.5);
 trace('FAN_FB',[p('U11',1),xy(17.5,7.75),xy(19.29,7.75),p('R13',2),p('R14',1)],.2);
 trace('FAN_5V',[p('C20',1),xy(18.95,7.2),xy(20.31,7.2),p('R13',1)],.2);
 trace('GND',[p('C20',2),xy(21.7,6.2)],.5);
 trace('GND',[p('C23',2),xy(23.2,1.5)],.5);
 await call('add_vias',{pcbPath,vias:[...[[16,5.2],[21.7,6.2],[23.2,1.5]].map(([x,y])=>({net:'/GND',x,y,diameter:.6,drill:.3})),...[{x:13.8,y:.85},{x:13.8,y:8.3}].map(p=>({net:'/FAN_VIN',...p,diameter:.6,drill:.3}))]});
 await call('add_tracks',{pcbPath,segments});
 const result=await call('run_drc',{pcbPath,reportPath:path.join(root,'reports/power-route-drc.json')});
 const violations=result.violations.filter(v=>v.category!=='unconnected_items'&&v.type!=='via_dangling');
 console.log(JSON.stringify({physical_violations:violations}));
 assert.equal(violations.length,0,JSON.stringify(violations));
});
