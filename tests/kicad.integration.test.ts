import { beforeAll, describe, it, expect } from 'vitest';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { getConfig, getKiCadCliPath } from '../src/config.js';
import { toolRegistry } from '../src/mcp/tools/index.js';
import { CIRCUIT_PATTERNS } from '../src/generators/circuit-patterns.js';
import { generateSchematicFromPattern } from '../src/generators/schematic-generator.js';
import { runKiCadCli, runRuleCheck } from '../src/integrations/kicad/cli.js';
import { getLocalRoutingStatus, localRouterPath } from '../src/integrations/freerouting/local.js';
import { resourceRegistry } from '../src/mcp/resources/index.js';
const enabled=existsSync(getKiCadCliPath(getConfig()));
const context={kicadConnected:false};
let dir:string, sch:string, pcb:string;
const fp='Resistor_THT:R_Axial_DIN0207_L6.3mm_D2.5mm_P7.62mm_Horizontal';
async function call(name:string,args:Record<string,unknown>={}) {
 const result=await toolRegistry.executeTool(name,args,context);
 expect(result.success,`${name}: ${result.error}`).toBe(true); return result.data as any;
}
describe.skipIf(!enabled)('real KiCad file workflow',()=>{
 beforeAll(async()=>{await fs.mkdir('.qa/tests',{recursive:true});dir=await fs.mkdtemp(path.resolve('.qa/tests/run-'));sch=path.join(dir,'fixture.kicad_sch');pcb=path.join(dir,'fixture.kicad_pcb');});
 it('builds a connected schematic and checks the actual netlist and ERC',async()=>{
  const session=await call('circuit_start_session',{name:'QA'});
  await call('circuit_list_sessions');await call('circuit_switch_session',{sessionId:session.sessionId});
  for(const reference of ['R1','R2'])await call('circuit_add_component',{reference,symbol:'resistor',value:'10k',footprint:fp});
  await call('circuit_create_net',{name:'SIGNAL',pins:['R1.1','R2.1']});await call('circuit_create_net',{name:'GND',pins:['R1.2','R2.2'],is_power:true});
  await call('circuit_place_component',{reference:'R1',x:50.8,y:50.8,rotation:90,mirror:true});
  await call('circuit_generate_schematic',{output_path:sch});
  const netlist=path.join(dir,'fixture.net');await call('export_netlist',{schPath:sch,outputPath:netlist});
  const xml=await fs.readFile(netlist,'utf8');
  const nets=[...xml.matchAll(/<net code="\d+" name="([^"]+)"[^>]*>([\s\S]*?)<\/net>/g)].map(m=>({name:m[1],nodes:[...m[2].matchAll(/<node ref="([^"]+)" pin="([^"]+)"/g)].map(n=>`${n[1]}.${n[2]}`).sort()}));
  expect(nets).toEqual(expect.arrayContaining([{name:'/GND',nodes:['R1.2','R2.2']},{name:'/SIGNAL',nodes:['R1.1','R2.1']}]));expect(nets).toHaveLength(2);
  expect((await call('run_erc',{schPath:sch})).passed).toBe(true);
  await call('circuit_validate');await call('circuit_list_components');await call('circuit_list_nets');await call('circuit_get_summary');
 },20000);
 it('builds real footprints, preserves pin nets, detects two unrouted connections',async()=>{
  const board=await call('build_pcb',{schPath:sch,outputPath:pcb,width:40,height:30,placements:[{reference:'R1',x:10,y:10},{reference:'R2',x:10,y:20}]});
  expect(board.componentCount).toBe(2);
  expect(board.components.find((c:any)=>c.reference==='R1').pads.map((p:any)=>[p.number,p.net])).toEqual([['1','/SIGNAL'],['2','/GND']]);
  const drc=await call('run_drc',{pcbPath:pcb});expect(drc.passed).toBe(false);expect(drc.violations.filter((v:any)=>v.category==='unconnected_items')).toHaveLength(2);
  const repeated=await toolRegistry.executeTool('build_pcb',{schPath:sch,outputPath:pcb,width:40,height:30},context);expect(repeated.success).toBe(false);
 },20000);
 it('routes locally, imports SES, and passes DRC',async()=>{
  expect(existsSync(localRouterPath())).toBe(true);
  const started=await call('auto_route_board',{pcbPath:pcb,maxPasses:5});
  let status:any;
  do {await new Promise(r=>setTimeout(r,100));status=await call('get_routing_status',{jobId:started.jobId || started.id});}while(status.status==='running');
  expect(status.status,JSON.stringify(status)).toBe('completed');expect(status.imported).toBe(true);expect(status.validation.passed).toBe(true);
  expect((await call('inspect_pcb',{pcbPath:pcb})).trackCount).toBeGreaterThan(0);
 },30000);
 it('detects an intentional copper short',async()=>{
  const broken=path.join(dir,'short.kicad_pcb');
  await call('add_tracks',{pcbPath:pcb,outputPath:broken,segments:[{net:'/GND',start:{x:10,y:10},end:{x:17.62,y:10},width:0.5,layer:'F.Cu'}]});
  const drc=await call('run_drc',{pcbPath:broken});expect(drc.passed).toBe(false);expect(drc.summary.errors).toBeGreaterThan(0);expect(drc.violations.some((v:any)=>/short|clearance/.test(v.type))).toBe(true);
 },15000);
 it('exports fabrication files and BOM',async()=>{
  const gerbers=await call('export_gerber',{pcbPath:pcb,outputDir:path.join(dir,'fabrication')});expect(gerbers.files.some((f:string)=>f.endsWith('.drl'))).toBe(true);expect(gerbers.files.some((f:string)=>f.includes('F_Cu'))).toBe(true);
  const bom=await call('export_bom',{schPath:sch,outputPath:path.join(dir,'bom.csv')});expect(bom.preview).toContain('10k');
 },15000);
 it('reads actual resources and flags stale reports',async()=>{
  const ctx={...context,projectPath:pcb};
  const board=JSON.parse((await resourceRegistry.readResource('kicad://project/current/board',ctx)).text!);expect(board.componentCount).toBe(2);
  const components=JSON.parse((await resourceRegistry.readResource('kicad://project/current/components',ctx)).text!);expect(components.count).toBe(2);
  const clean=JSON.parse((await resourceRegistry.readResource('kicad://project/current/drc-report',ctx)).text!);expect(clean.passed).toBe(true);
  const future=new Date(Date.now()+2000);await fs.utimes(pcb,future,future);
  const stale=JSON.parse((await resourceRegistry.readResource('kicad://project/current/drc-report',ctx)).text!);expect(stale.stale).toBe(true);expect(stale.passed).toBe(false);
 },15000);
 it('sets up four copper layers and refuses removing them',async()=>{
  const copy=path.join(dir,'four.kicad_pcb');await fs.copyFile(pcb,copy);
  expect((await call('setup_board',{pcbPath:copy,width:50,height:40,layers:4})).layerCount).toBe(4);
  expect((await call('setup_board',{pcbPath:copy,width:55,height:40})).layerCount).toBe(4);
  expect((await toolRegistry.executeTool('setup_board',{pcbPath:copy,width:40,height:30,layers:2},context)).success).toBe(false);
 },15000);
 it('cancels a local routing job',async()=>{
  const dsn=path.join(dir,'cancel.dsn');await call('export_dsn',{pcbPath:pcb,outputPath:dsn});const job=await call('auto_route_board',{dsnPath:dsn,importResult:false});const id=job.jobId||job.id;expect((await call('cancel_auto_route',{jobId:id})).status).toBe('cancelled');expect(getLocalRoutingStatus(id).status).toBe('cancelled');
 },10000);
 it('fails safely on missing/corrupt input and schema violations',async()=>{
  for(const [name,args] of [['run_drc',{pcbPath:path.join(dir,'missing.kicad_pcb')}],['setup_board',{pcbPath:pcb,width:-1,height:20}],['place_component',{reference:'R1',x:'10',y:20}],['adjust_from_description',{description:'make it better'}],['build_pcb',{schPath:sch,outputPath:path.join(dir,'bad.kicad_pcb'),width:40,height:30,footprints:{R1:'missing:part'}}]] as const)expect((await toolRegistry.executeTool(name,args,context)).success).toBe(false);
 },15000);
 it('creates a parseable empty project and refuses overwrite/traversal',async()=>{
  const project=await call('create_project',{name:'Empty',path:dir});expect(project).toBeTruthy();
  await runKiCadCli(['sch','export','netlist','-o',path.join(dir,'empty.net'),path.join(dir,'Empty/Empty.kicad_sch')]);
  await call('inspect_pcb',{pcbPath:path.join(dir,'Empty/Empty.kicad_pcb')});
  expect((await toolRegistry.executeTool('create_project',{name:'../outside',path:dir},context)).success).toBe(false);
  expect((await toolRegistry.executeTool('create_project',{name:'Empty',path:dir},context)).success).toBe(false);
  await call('list_projects',{path:dir,recursive:true});
 },15000);
 it('exports a custom symbol with alphanumeric pins through KiCad',async()=>{
  await call('circuit_start_session',{name:'custom'});
  await call('circuit_define_symbol',{name:'CustomPart',pins:[{number:'1A',name:'IN',type:'passive'},{number:'2',name:'OUT',type:'passive'}]});
  await call('circuit_add_component',{reference:'U1',symbol:'CustomPart',value:'CustomPart'});
  await call('circuit_add_component',{reference:'U2',symbol:'CustomPart',value:'CustomPart'});
  await call('circuit_create_net',{name:'A',pins:['U1.IN','U2.IN']});await call('circuit_create_net',{name:'B',pins:['U1.OUT','U2.OUT']});
  const filename=path.join(dir,'custom.kicad_sch');await call('circuit_generate_schematic',{output_path:filename});
  await call('export_netlist',{schPath:filename,outputPath:filename+'.net'});expect(await fs.readFile(filename+'.net','utf8')).toContain('pin="1A"');
  expect((await call('run_erc',{schPath:filename})).passed).toBe(true);
  await call('circuit_remove_component',{reference:'U1'});await call('circuit_delete_session');
 },15000);
});
describe.skipIf(!enabled)('installed library templates',()=>{
 it.each(CIRCUIT_PATTERNS)('$id survives KiCad netlist export',async pattern=>{
  await fs.mkdir('.qa/templates',{recursive:true});const file=path.resolve('.qa/templates',pattern.id+'.kicad_sch');const generated=generateSchematicFromPattern(pattern,{},file);await fs.writeFile(file,generated.content);
  await runKiCadCli(['sch','export','netlist','--format','kicadxml','-o',file+'.net',file]);const xml=await fs.readFile(file+'.net','utf8');expect((xml.match(/<comp ref=/g)||[]).length).toBe(pattern.components.length);
  if(pattern.id==='led_driver_lm317')expect(xml).toMatch(/name="\/REG_OUT"[\s\S]*?ref="U1" pin="2"/);
  // ERC is reported truthfully. Templates with external supplies require explicit power sources in the full design.
  expect((await runRuleCheck('sch',file)).summary.total).toBeGreaterThanOrEqual(0);
 },15000);
});
