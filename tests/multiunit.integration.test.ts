import {describe,it,expect} from 'vitest';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {getConfig,getKiCadCliPath} from '../src/config.js';
import {createSession,addComponent,deleteSession} from '../src/circuit-builder/session.js';
import {createComponentFromLibrary} from '../src/circuit-builder/symbol-builder.js';
import {loadLibrarySymbol} from '../src/circuit-builder/library-loader.js';
import {createNamedNet,resolvePin} from '../src/circuit-builder/netlist-builder.js';
import {generateSchematicContent} from '../src/circuit-builder/schematic-export.js';
import {runKiCadCli} from '../src/integrations/kicad/cli.js';
const enabled=existsSync(getKiCadCliPath(getConfig()));
describe.skipIf(!enabled)('multi-unit IC connectivity',()=>{
 it.each(['LM358','LM324'].flatMap(symbol=>[0,90].flatMap(rotation=>[false,true].map(mirror=>({symbol,rotation,mirror})))))('$symbol at $rotation degrees mirror=$mirror retains every physical pin',async({symbol,rotation,mirror})=>{
  const session=createSession('multiunit');
  try{
   const ref={library:'Amplifier_Operational',symbol};const component=addComponent(session,createComponentFromLibrary('U1',ref,symbol,{position:{x:40.64,y:40.64},rotation,mirror}));const definition=loadLibrarySymbol(ref);
   expect(resolvePin(session,{component:'U1',pin:'+'})).toBeNull();
   for(const pin of definition.pins)expect(createNamedNet(session,'PIN_'+pin.number,['U1.'+pin.number])).toBeTruthy();
   const file=path.resolve('.qa/templates',`multi-${symbol}-${rotation}-${mirror}.kicad_sch`);await fs.mkdir(path.dirname(file),{recursive:true});const content=generateSchematicContent(session,{outputPath:file});await fs.writeFile(file,content);
   expect(content).toContain(component.id);await runKiCadCli(['sch','export','netlist','--format','kicadxml','-o',file+'.net',file]);const xml=await fs.readFile(file+'.net','utf8');expect(xml.match(/<comp ref=/g)).toHaveLength(1);
   expect(xml.match(/<unit name=/g)).toHaveLength(definition.unitCount);
   for(const pin of definition.pins){const block=xml.match(new RegExp(`<net code="[^\"]+" name="/PIN_${pin.number}"[^>]*>([\\s\\S]*?)</net>`))?.[1];expect(block).toContain(`ref="U1" pin="${pin.number}"`);expect(block?.match(/<node /g)).toHaveLength(1);}
  }finally{deleteSession(session.id);}
 },15000);
});
