import {it,expect} from 'vitest';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {getConfig,getKiCadCliPath} from '../src/config.js';
import {buildMixedFixture} from '../scripts/qa-mixed.mjs';
import {resourceRegistry} from '../src/mcp/resources/index.js';
it.skipIf(!existsSync(getKiCadCliPath(getConfig())))('routes the mixed four-layer board and invalidates reports when its schematic or rules change',async()=>{
 await fs.mkdir('.qa/mixed-tests',{recursive:true});const dir=await fs.mkdtemp(path.resolve('.qa/mixed-tests/run-'));
 const result=await buildMixedFixture(dir);expect(result.components).toBe(9);expect(result.layers).toBe(4);expect(result.unconnectedBefore).toBe(19);expect(result.erc.total).toBe(0);expect(result.drc.total).toBe(0);expect(result.schematicParity).toBe(true);
 const context={kicadConnected:false,projectPath:result.pcb};const read=async()=>JSON.parse((await resourceRegistry.readResource('kicad://project/current/drc-report',context)).text!);
 expect((await read()).passed).toBe(true);
 const source=await fs.readFile(result.sch,'utf8');await fs.writeFile(result.sch,source+'\n');expect((await read()).stale).toBe(true);await fs.writeFile(result.sch,source);expect((await read()).passed).toBe(true);
 await fs.writeFile(path.join(dir,'mixed.kicad_dru'),'(version 1)');expect((await read()).stale).toBe(true);expect((await read()).passed).toBe(false);
},120000);
