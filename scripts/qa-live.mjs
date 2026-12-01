import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
const client=new Client({name:'live-qa',version:'1'});
const transport=new StdioClientTransport({command:process.execPath,args:[path.resolve('dist/index.js')],stderr:'pipe'});
transport.stderr?.on('data',()=>{});
const checked=[];
async function call(name,args={}) {const r=await client.callTool({name,arguments:args});assert.ok(!r.isError,`${name}: ${JSON.stringify(r)}`);checked.push(name);return JSON.parse(r.content[0].text);}
await client.connect(transport);let originals,info;
try {
 const connected=await call('connect_to_kicad');info=connected.boardInfo;
 assert.equal(path.resolve(info.path),path.resolve('.qa/smoke/qa.kicad_pcb'),'Live QA only edits its dedicated disposable fixture');
 originals=(await call('get_components')).components;assert.equal(originals.length,2);
 await call('get_board_info');await call('get_nets');
 await call('place_component',{reference:'R1',x:12,y:12,rotation:90,layer:'B.Cu'});
 let c=(await call('get_components',{filter:'R1'})).components[0];assert.equal(c.layer,'B.Cu');assert.equal(c.rotation,90);assert.deepEqual(c.position,{x:12,y:12});
 await call('rotate_component',{reference:'R1',angle:90});assert.equal((await call('get_components',{filter:'R1'})).components[0].rotation,180);
 for(const strategy of ['grid','clustered','functional']) await call('auto_place_components',{strategy,startX:10,startY:10,spacing:10,maxWidth:35});
 // All automatic strategies must preserve side and orientation.
 c=(await call('get_components',{filter:'R1'})).components[0];assert.equal(c.layer,'B.Cu');assert.equal(c.rotation,180);
 await call('align_components',{references:['R1','R2'],axis:'horizontal',position:15,spacing:10});
 for(const description of ['rotate R1 -90 degrees','move R1 to 12, 12','align R1 R2 vertically','spread resistors near R1']) await call('adjust_from_description',{description});
 await call('setup_board',{width:45,height:35});
} finally {
 if(originals){
  for(const c of originals)await call('place_component',{reference:c.reference,...c.position,rotation:c.rotation,layer:c.layer});
  await call('setup_board',{width:info.width,height:info.height,layers:info.layerCount});await call('save_board');
 }
}
try {
 await call('export_dsn',{outputPath:path.resolve('.qa/smoke/live-stdio.dsn')});
 const job=await call('auto_route_board',{});let state;const deadline=Date.now()+90000;
 do {await new Promise(r=>setTimeout(r,250));state=await call('get_routing_status',{jobId:job.jobId});assert.ok(Date.now()<deadline);}while(state.status==='running');
 assert.equal(state.status,'completed');assert.ok(!state.imported,'Live routes require explicit import');
 await call('import_ses',{sesPath:state.outputPath});await call('save_board');
 const drc=await call('run_drc',{pcbPath:info.path});assert.equal(drc.passed,true,JSON.stringify(drc));
 await call('disconnect_from_kicad');assert.equal((await call('get_server_status')).kicadConnected,false);
 await call('connect_to_kicad');await call('disconnect_from_kicad');
 await fs.writeFile('.qa/live-stdio-results.json',JSON.stringify({passed:true,tools:[...new Set(checked)],drc},null,2));console.log('Live stdio QA passed:',[...new Set(checked)].join(', '));
} finally {await client.close();}
