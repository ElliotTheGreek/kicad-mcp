import fs from 'node:fs/promises';
import path from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
export async function withMcp(label,callback){
 const root=path.resolve(process.env.GAS_ARRAY_DIR||'designs/gas-array'),client=new Client({name:label,version:'1'}),log=[];
 const transport=new StdioClientTransport({command:process.execPath,args:[path.resolve('dist/index.js')],cwd:process.cwd(),stderr:'pipe'});
 let stderr='';transport.stderr?.on('data',d=>stderr+=d);
 const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args},undefined,{timeout:180000});if(r.isError)throw new Error(name+': '+JSON.stringify(r.content));const d=JSON.parse(r.content[0].text);if(name!=='get_routing_status'||d.status!=='running')log.push({name,arguments:args,result:d});return d;};
 try{await client.connect(transport);return await callback(call,root);}finally{await fs.writeFile(path.join(root,'reports',label+'-mcp.json'),JSON.stringify(log,null,2));await fs.writeFile(path.join(root,'reports',label+'-server.log'),stderr);await client.close();}
}
