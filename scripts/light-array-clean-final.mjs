import path from 'node:path';import {withMcp} from './light-array-mcp.mjs';
await withMcp('clean-final',async(call,root)=>{
 const pcbPath=path.join(root,'hardware/light-array.kicad_pcb');
 if(process.argv.includes('--move-testpad')){
  await call('update_pcb_layout',{pcbPath,placements:[{reference:'TP10',x:37,y:24}]});
  await call('add_tracks',{pcbPath,segments:[{net:'/UV_INT',start:{x:37,y:24},end:{x:37,y:24.5},layer:'B.Cu',width:.2}]});
 }
 for(let i=0;i<15;i++){
  const d=await call('run_drc',{pcbPath});const dangling=d.violations.filter(v=>['track_dangling','via_dangling'].includes(v.type));
  console.log('DRC',JSON.stringify(d.summary));if(!dangling.length){console.log(JSON.stringify(d.violations));break;}
  const uuids=[...new Set(dangling.flatMap(v=>v.items.map(i=>i.uuid)))];await call('remove_pcb_items',{pcbPath,uuids});
 }
});
