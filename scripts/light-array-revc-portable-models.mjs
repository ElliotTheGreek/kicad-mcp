import fs from 'node:fs/promises';import path from 'node:path';import {withMcp} from './light-array-mcp.mjs';
import {parseSExpr,children,child,atom} from '../dist/utils/sexpr.js';
await withMcp('revc-portable-models',async(call,root)=>{
 const pcb=path.join(root,'hardware/light-array.kicad_pcb'),models=path.join(root,'hardware/LightArray.3dshapes');
 const board=parseSExpr(await fs.readFile(pcb,'utf8'));
 for(const f of children(board,'footprint')){
  const reference=atom(children(f,'property').find(p=>atom(p[1])==='Reference')[2]);
  const ms=children(f,'model');if(!ms.length||ms.every(m=>atom(m[1]).startsWith('${KIPRJMOD}')))continue;
  const updated=[];
  for(const m of ms){
   const old=atom(m[1]),local=old.replace(/\$\{KICAD\d+_3DMODEL_DIR\}/,'C:/Users/Arcade/AppData/Local/Programs/KiCad/10.0/share/kicad/3dmodels'),name=path.basename(local);
   try{const existing=await fs.readFile(path.join(models,name)),original=await fs.readFile(local);if(!existing.equals(original))throw Error('Existing model differs: '+name);}catch(e){if(e.code!=='ENOENT')throw e;await fs.copyFile(local,path.join(models,name));}
   const vectors={};for(const [key,out] of [['offset','offset'],['scale','scale'],['rotate','rotation']]){const v=child(child(m,key),'xyz');vectors[out]={x:+v[1],y:+v[2],z:+v[3]};}
   updated.push({filename:'${KIPRJMOD}/LightArray.3dshapes/'+name,...vectors});
  }
  await call('set_pcb_3d_models',{pcbPath:pcb,reference,models:updated});console.log(reference+' portable');
 }
});

