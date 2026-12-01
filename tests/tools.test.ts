import {beforeAll,describe,it,expect} from 'vitest';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {getConfig,getKiCadCliPath} from '../src/config.js';
import {toolRegistry} from '../src/mcp/tools/index.js';
import {resourceRegistry} from '../src/mcp/resources/index.js';
const context={kicadConnected:false};let dir:string;
async function call(name:string,args:Record<string,unknown>={}){const r=await toolRegistry.executeTool(name,args,context);expect(r.success,`${name}: ${r.error}`).toBe(true);return r.data as any;}
describe.skipIf(!existsSync(getKiCadCliPath(getConfig())))('remaining local tools',()=>{
 beforeAll(async()=>{await fs.mkdir('.qa/tool-tests',{recursive:true});dir=await fs.mkdtemp(path.resolve('.qa/tool-tests/run-'));});
 it('lists and parses supported templates, then generates by description and by pattern',async()=>{
  expect((await call('list_circuit_patterns')).patterns.length).toBeGreaterThan(0);
  const parsed=await call('parse_circuit_description',{description:'RC low pass filter with cutoff frequency 1000Hz'});expect(parsed.parsed.suggestedPattern).toBeTruthy();
  for(const [tool,args] of [['generate_schematic_from_description',{description:'RC low pass filter with cutoff frequency 1000Hz'}],['generate_schematic_from_pattern',{patternId:'rc_low_pass',parameters:{cutoffFrequency:1000}}]] as const){const outputPath=path.join(dir,tool+'.kicad_sch');await call(tool,{...args,outputPath});await call('export_netlist',{schPath:outputPath,outputPath:outputPath+'.net'});expect(await fs.readFile(outputPath+'.net','utf8')).toContain('16nF');}
 },20000);
 it('rejects unsupported generation and invalid electrical parameters',async()=>{
  for(const args of [{patternId:'missing'},{patternId:'led_driver_resistor',parameters:{supplyVoltage:1,ledVf:2}},{patternId:'ldo_regulator',parameters:{outputVoltage:5}},{patternId:'rc_low_pass',parameters:{cutoffFrequency:-1}}])expect((await toolRegistry.executeTool('generate_schematic_from_pattern',{...args,outputPath:path.join(dir,'invalid.kicad_sch')},context)).success).toBe(false);
  expect((await toolRegistry.executeTool('generate_schematic_from_description',{description:'a purple elephant',outputPath:path.join(dir,'invalid.kicad_sch')},context)).success).toBe(false);
 });
 it('connects pins through the tool and exercises every schematic layout style',async()=>{
  await call('circuit_start_session',{name:'layout'});for(const reference of ['R1','R2','R3'])await call('circuit_add_component',{reference,symbol:'resistor',value:'1k'});
  await call('circuit_connect',{from:'R1.1',to:'R2.1',net_name:'CHAIN'});await call('circuit_connect',{from:'R2.1',to:'R3.1'});
  for(const style of ['grid','flow','hierarchical']){const r=await call('circuit_auto_layout',{style,spacing:25.4});expect(r.placements).toHaveLength(3);expect(new Set(r.placements.map((p:any)=>`${p.x},${p.y}`)).size).toBe(3);}
  expect((await toolRegistry.executeTool('circuit_auto_layout',{spacing:-1},context)).success).toBe(false);await call('circuit_delete_session');
 });
 it('selects a saved project and returns real project/rules/net resources',async()=>{
  await call('create_project',{name:'ResourceFixture',path:dir});const projectPath=path.join(dir,'ResourceFixture/ResourceFixture.kicad_pro');await call('open_project',{projectPath});
  for(const uri of ['kicad://project/current/info','kicad://project/current/design-rules','kicad://project/current/nets']){const r=await resourceRegistry.readResource(uri,{...context,projectPath});expect(JSON.parse(r.text!)).toBeTruthy();}
  await expect(resourceRegistry.readResource('kicad://project/current/drc-report',{...context,projectPath})).rejects.toThrow('No DRC');
 });
 it('checks install tool schema and installs supplied assets without account access',async()=>{
  const config=getConfig();const original=config.kicad.userDir;config.kicad.userDir=path.join(dir,'library-config');
  try{const source=path.join(dir,'Part.kicad_mod');await fs.writeFile(source,'(footprint "Part" (version 20260206) (generator pcbnew) (layer "F.Cu"))');const result=await call('install_component_library',{footprintPath:source,libraryName:'TestLocal',destinationDir:path.join(dir,'libraries')});expect(result.installedFiles).toHaveLength(1);}finally{config.kicad.userDir=original;}
 });
 it('refuses credential tools when unconfigured and rejects unknown arguments',async()=>{
  const config=getConfig();const original={...config.nexar};config.nexar.clientId=undefined;config.nexar.clientSecret=undefined;
  try{for(const [name,args] of [['search_components',{query:'LM358'}],['search_by_mpn',{mpn:'LM358'}],['get_component_details',{partId:'none'}]] as const){const result=await toolRegistry.executeTool(name,args,context);expect(result.success).toBe(false);expect(result.error).toContain('not configured');}}finally{config.nexar=original;}
  expect((await toolRegistry.executeTool('get_server_status',{invented:true},context)).success).toBe(false);
 });
});
