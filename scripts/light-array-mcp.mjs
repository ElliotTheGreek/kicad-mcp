import fs from 'node:fs/promises';
import path from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
export const root=path.resolve('designs/light-array');
export async function withMcp(label,callback){
 const client=new Client({name:'light-array-'+label,version:'1'}),log=[];
 const transport=new StdioClientTransport({command:process.execPath,args:[path.resolve('dist/index.js')],cwd:process.cwd(),stderr:'pipe'});
 let stderr='';transport.stderr?.on('data',d=>stderr+=d);
 await fs.mkdir(path.join(root,'reports'),{recursive:true});
 const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args},undefined,{timeout:240000});if(r.isError)throw new Error(name+': '+JSON.stringify(r.content));const d=JSON.parse(r.content[0].text);if(name!=='get_routing_status'||d.status!=='running')log.push({name,arguments:args,result:d});return d;};
 try{await client.connect(transport);return await callback(call,root,client);}finally{await fs.writeFile(path.join(root,'reports',label+'-mcp.json'),JSON.stringify(log,null,2));await fs.writeFile(path.join(root,'reports',label+'-server.log'),stderr);await client.close();}
}
if(process.argv[2]==='inspect') await withMcp('initial-inspection',async(call,root,client)=>{
 const list=await client.listTools();await fs.writeFile(path.join(root,'reports/mcp-tool-schemas.json'),JSON.stringify(list,null,2));
 console.log('Available MCP tools:',list.tools.length);
 console.log(JSON.stringify(await call('connect_to_kicad')));
 await call('disconnect_from_kicad');
});
