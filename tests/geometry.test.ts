import {describe,it,expect} from 'vitest';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {getConfig,getKiCadCliPath} from '../src/config.js';
import {STANDARD_LIBRARY_SYMBOLS,createComponentFromLibrary} from '../src/circuit-builder/symbol-builder.js';
import {loadLibrarySymbol} from '../src/circuit-builder/library-loader.js';
import {createSession,addComponent,deleteSession} from '../src/circuit-builder/session.js';
import {createNamedNet} from '../src/circuit-builder/netlist-builder.js';
import {generateSchematicContent} from '../src/circuit-builder/schematic-export.js';
import {runKiCadCli} from '../src/integrations/kicad/cli.js';
const enabled=existsSync(getKiCadCliPath(getConfig()));
describe.skipIf(!enabled)('real pin geometry',()=>{
 it.each(Object.entries(STANDARD_LIBRARY_SYMBOLS))('resolves shortcut %s against the installed library',(_name,ref)=>expect(loadLibrarySymbol(ref).pins.length).toBeGreaterThan(0));
 it.each([0,90,180,270].flatMap(rotation=>[false,true].map(mirror=>({rotation,mirror}))))('preserves asymmetric pin nets at $rotation degrees, mirror=$mirror',async({rotation,mirror})=>{
  const s=createSession('geometry');
  try {
   const part=addComponent(s,createComponentFromLibrary('Q1','transistor_npn','NPN',{position:{x:50.8,y:50.8},rotation,mirror}));
   const def=loadLibrarySymbol(part.symbol as any);
   for(const p of def.pins)createNamedNet(s,'Pin_'+p.number,['Q1.'+p.number]);
   const file=path.resolve('.qa/templates',`geometry-${rotation}-${mirror}.kicad_sch`);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,generateSchematicContent(s,{outputPath:file,labelStubs:true}));
   await runKiCadCli(['sch','export','netlist','--format','kicadxml','-o',file+'.net',file]);const xml=await fs.readFile(file+'.net','utf8');
   for(const p of def.pins){const block=xml.match(new RegExp(`<net code="[^\"]+" name="/Pin_${p.number}"[^>]*>([\\s\\S]*?)</net>`))?.[1];expect(block).toContain(`ref="Q1" pin="${p.number}"`);expect(block?.match(/<node /g)).toHaveLength(1);}
  }finally{deleteSession(s.id);}
 },15000);
});

