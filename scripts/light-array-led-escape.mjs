import fs from 'node:fs/promises';import path from 'node:path';import {withMcp} from './light-array-mcp.mjs';
await withMcp('led-escape',async(call,root)=>{
const pcb=path.join(root,'hardware/light-array.kicad_pcb'),segments=[];
const chain=(net,pts,layer)=>{for(let i=1;i<pts.length;i++)segments.push({net:'/'+net,start:{x:pts[i-1][0],y:pts[i-1][1]},end:{x:pts[i][0],y:pts[i][1]},layer,width:.2});};
chain('LED_405nm',[[9.35,5],[8.25,5]],'F.Cu');chain('LED_405nm',[[32.5625,34.25],[31.6,34.25]],'B.Cu');
chain('LED_405nm',[[8.25,5],[8.25,32],[10.5,34.25],[31.6,34.25]],'In1.Cu');
chain('LED_1200nm',[[37,30.75],[38.3,30.75]],'F.Cu');chain('LED_1200nm',[[33.75,31.5625],[33.75,30.65]],'B.Cu');
chain('LED_1200nm',[[38.3,30.75],[37.3,29.75],[33.75,29.75],[33.75,30.65]],'In2.Cu');
await call('add_vias',{pcbPath:pcb,vias:[['LED_405nm',8.25,5],['LED_405nm',31.6,34.25],['LED_1200nm',38.3,30.75],['LED_1200nm',33.75,30.65]].map(([net,x,y])=>({net:'/'+net,x,y,diameter:.55,drill:.25}))});
await call('add_tracks',{pcbPath:pcb,segments});
const r=await call('run_drc',{pcbPath:pcb,reportPath:path.join(root,'reports/escape-drc.json')});console.log(JSON.stringify(r.violations.filter(v=>v.category!=='unconnected_items')));
});
