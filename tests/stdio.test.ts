import { it, expect } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
it('speaks real MCP stdio with tools, resources, prompts, errors and clean shutdown',async()=>{
 const transport=new StdioClientTransport({command:process.execPath,args:[path.resolve('dist/index.js')],cwd:process.cwd(),stderr:'pipe'});
 const client=new Client({name:'kicad-qa',version:'1'});let stderr='';transport.stderr?.on('data',d=>{stderr+=d;});
 try {
  await client.connect(transport);
  const tools=await client.listTools();expect(tools.tools.length).toBeGreaterThanOrEqual(53);expect(new Set(tools.tools.map(t=>t.name)).size).toBe(tools.tools.length);
  const status=await client.callTool({name:'get_server_status',arguments:{}});expect(status.isError).not.toBe(true);expect(JSON.parse((status.content as any)[0].text)).toBeTruthy();
  const bad=await client.callTool({name:'setup_board',arguments:{width:'bad',height:20}});expect(bad.isError).toBe(true);
  const unknown=await client.callTool({name:'not_a_tool',arguments:{}});expect(unknown.isError).toBe(true);
  const resources=await client.listResources();expect(resources.resources.length).toBe(8);
  for(const uri of ['kicad://server/status','kicad://capabilities'])expect((await client.readResource({uri})).contents).toHaveLength(1);
  const prompts=await client.listPrompts();expect(prompts.prompts).toHaveLength(5);
  for(const p of prompts.prompts){const args=Object.fromEntries((p.arguments||[]).map(a=>[a.name,'QA test']));expect((await client.getPrompt({name:p.name,arguments:args})).messages.length).toBeGreaterThan(0);}
  const session=await client.callTool({name:'circuit_start_session',arguments:{name:'stdio fixture'}});expect(session.isError).not.toBe(true);
  expect((await client.callTool({name:'circuit_add_component',arguments:{symbol:'resistor',value:'1k'}})).isError).not.toBe(true);
  expect((await client.callTool({name:'circuit_get_summary',arguments:{}})).isError).not.toBe(true);
  await fs.mkdir('.qa',{recursive:true});await fs.writeFile('.qa/stdio-tools.json',JSON.stringify(tools.tools,null,2));
 } finally {await client.close();}
 expect(stderr).not.toContain('Unhandled');
},20000);
