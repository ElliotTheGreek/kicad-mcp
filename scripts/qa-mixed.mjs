// Account-free integration fixture, not a production circuit design.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { toolRegistry } from '../dist/mcp/tools/index.js';
export async function buildMixedFixture(directory) {
 const context={kicadConnected:false}; const coverage=[];
 async function call(name,args={}) {const r=await toolRegistry.executeTool(name,args,context);assert.equal(r.success,true,`${name}: ${r.error}`);coverage.push(name);return r.data;}
 await fs.mkdir(directory,{recursive:true});
 assert.ok(!await fs.access(path.join(directory,'mixed.kicad_pcb')).then(()=>true,()=>false),'Use a fresh QA directory; existing fixture will not be overwritten');
 const sch=path.join(directory,'mixed.kicad_sch'),pcb=path.join(directory,'mixed.kicad_pcb');
 await call('circuit_start_session',{name:'Mixed component QA fixture'});
 await call('circuit_define_symbol',{name:'ExternalSupply',referencePrefix:'J',pins:[{number:'1',name:'5V',type:'power_out'},{number:'2',name:'RETURN',type:'power_out'}]});
 const parts=[
  ['U1','Amplifier_Operational:LM358','LM358','Package_SO:SOIC-8_3.9x4.9mm_P1.27mm'],
  ['J1','ExternalSupply','5V_IN','Connector_PinHeader_2.54mm:PinHeader_1x02_P2.54mm_Vertical'],
  ['J2','connector_4pin','SIGNALS','Connector_PinHeader_2.54mm:PinHeader_1x04_P2.54mm_Vertical'],
  ['R1','resistor','10k','Resistor_SMD:R_0805_2012Metric'],
  ['R2','resistor','10k','Resistor_SMD:R_0805_2012Metric'],
  ['R3','resistor','1k','Resistor_SMD:R_0805_2012Metric'],
  ['C1','capacitor','100nF','Capacitor_SMD:C_0805_2012Metric'],
  ['C2','capacitor','10uF','Capacitor_SMD:C_1206_3216Metric'],
  ['D1','led','LED','LED_SMD:LED_0805_2012Metric'],
 ];
 for(const [reference,symbol,value,footprint] of parts)await call('circuit_add_component',{reference,symbol,value,footprint});
 const nets={VCC:['J1.1','U1.8','C1.1','C2.1','R3.1'],GND:['J1.2','U1.4','C1.2','C2.2','R1.2','R2.2','D1.K'],IN_A:['J2.1','U1.3','R1.1'],OUT_A:['U1.1','U1.2','J2.2'],IN_B:['J2.3','U1.5','R2.1'],OUT_B:['U1.7','U1.6','J2.4'],LED_A:['R3.2','D1.A']};
 for(const [name,pins] of Object.entries(nets))await call('circuit_create_net',{name,pins,is_power:['VCC','GND'].includes(name)});
 // Place the multi-unit IC's three units along the upper row; other symbols below.
 await call('circuit_place_component',{reference:'U1',x:50.8,y:38.1});
 for(let i=1;i<parts.length;i++)await call('circuit_place_component',{reference:parts[i][0],x:38.1+((i-1)%4)*50.8,y:88.9+Math.floor((i-1)/4)*50.8});
 await call('circuit_generate_schematic',{output_path:sch,auto_layout:false});
 const erc=await call('run_erc',{schPath:sch}); assert.equal(erc.passed,true,JSON.stringify(erc));
 const placements=[
  {reference:'U1',x:30,y:25,rotation:90}, {reference:'J1',x:8,y:12}, {reference:'J2',x:50,y:20},
  {reference:'R1',x:42,y:17,rotation:90}, {reference:'R2',x:42,y:32,rotation:270},
  {reference:'R3',x:15,y:33,rotation:180}, {reference:'C1',x:24,y:25,rotation:90,layer:'B.Cu'},
  {reference:'C2',x:15,y:15}, {reference:'D1',x:20,y:33,rotation:180},
 ];
 const board=await call('build_pcb',{schPath:sch,outputPath:pcb,width:60,height:45,layers:4,placements});assert.equal(board.componentCount,parts.length);assert.equal(board.layerCount,4);
 const before=await call('run_drc',{pcbPath:pcb});assert.equal(before.schematicParityChecked,true);assert.equal(before.violations.filter(v=>v.category==='schematic_parity').length,0,JSON.stringify(before));
 const job=await call('auto_route_board',{pcbPath:pcb,maxPasses:20,timeoutMs:120000});
 let status;
 const deadline=Date.now()+150000;
 do {await new Promise(r=>setTimeout(r,250));status=await call('get_routing_status',{jobId:job.jobId});assert.ok(Date.now()<deadline,'Routing did not finish');}while(status.status==='running');
 assert.equal(status.status,'completed',JSON.stringify(status));assert.equal(status.validation.passed,true,JSON.stringify(status.validation));
 const gerbers=await call('export_gerber',{pcbPath:pcb,outputDir:path.join(directory,'fabrication')});
 await call('export_bom',{schPath:sch,outputPath:path.join(directory,'bom.csv')});
 const result={sch,pcb,components:board.componentCount,layers:board.layerCount,nets:Object.keys(nets).length,unconnectedBefore:before.violations.filter(v=>v.category==='unconnected_items').length,erc:erc.summary,drc:status.validation.summary,schematicParity:status.validation.schematicParityChecked,fabricationFiles:gerbers.files,tools:[...new Set(coverage)]};
 await fs.writeFile(path.join(directory,'qa-result.json'),JSON.stringify(result,null,2));await call('circuit_delete_session');return result;
}
if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(JSON.stringify(await buildMixedFixture(path.resolve(process.argv[2] || '.qa/mixed-' + Date.now())),null,2));
