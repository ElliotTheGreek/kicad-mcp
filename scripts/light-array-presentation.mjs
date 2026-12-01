import fs from 'node:fs/promises';import path from 'node:path';import {withMcp} from './light-array-mcp.mjs';
import {parseSExpr,children,child,atom} from '../dist/utils/sexpr.js';
await withMcp('presentation',async(call,root)=>{
 const pcb=path.join(root,'hardware/light-array.kicad_pcb'),modelRoot=path.join(root,'hardware/LightArray.3dshapes');
 const models=JSON.parse(await fs.readFile(path.join(root,'reports/custom-model-manifest.json'),'utf8'));
 for(const m of models)for(const reference of m.references)await call('set_pcb_3d_models',{pcbPath:pcb,reference,models:[{filename:'${KIPRJMOD}/LightArray.3dshapes/'+m.file}]});
 const board=parseSExpr(await fs.readFile(pcb,'utf8'));let copied=0;
 for(const f of children(board,'footprint')){
  const reference=atom(children(f,'property').find(p=>atom(p[1])==='Reference')[2]);
  const ms=children(f,'model');if(!ms.length||ms.every(m=>atom(m[1]).startsWith('${KIPRJMOD}')))continue;
  const newModels=[];
  for(const m of ms){
   const old=atom(m[1]);const local=old.replace(/\$\{KICAD\d+_3DMODEL_DIR\}/,'C:/Users/Arcade/AppData/Local/Programs/KiCad/10.0/share/kicad/3dmodels');
   const name=path.basename(local);try{await fs.access(path.join(modelRoot,name));}catch{await fs.copyFile(local,path.join(modelRoot,name));}copied++;
   const vectors={};for(const [key,outKey] of [['offset','offset'],['scale','scale'],['rotate','rotation']]){const v=child(child(m,key),'xyz');vectors[outKey]={x:+v[1],y:+v[2],z:+v[3]};}
   newModels.push({filename:'${KIPRJMOD}/LightArray.3dshapes/'+name,...vectors});
  }
  await call('set_pcb_3d_models',{pcbPath:pcb,reference,models:newModels});
 }
 await call('update_pcb_layout',{pcbPath:pcb,texts:[
  {text:'LIGHT ARRAY A',x:22.5,y:1.8,size:.8,thickness:.12,layer:'F.SilkS'},
  {text:'UV / VIS / SWIR',x:22.5,y:43.5,size:.7,thickness:.1,layer:'F.SilkS'},
  {text:'3V3 I2C',x:4,y:18,size:.65,thickness:.1,layer:'F.SilkS'},
  {text:'J3 +5V',x:41,y:34.5,size:.6,thickness:.1,layer:'F.SilkS'},
  {text:'J4 LID',x:39,y:5.5,size:.6,thickness:.1,layer:'F.SilkS'}]});
 console.log('Packaged',copied,'standard model references and',models.length,'custom envelopes.');
});
