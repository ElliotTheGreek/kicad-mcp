import { it, expect } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getConfig, resetConfig, getLibraryTable } from '../src/config.js';
import { installLibrary } from '../src/mcp/tools/library-install.js';
import { loadLibrarySymbol } from '../src/circuit-builder/library-loader.js';
it('installs local assets and resolves registered libraries after a restart',async()=>{
 await fs.mkdir('.qa/library-tests',{recursive:true});const dir=await fs.mkdtemp(path.resolve('.qa/library-tests/install-'));const previous=getConfig().kicad.userDir!;
 const config=getConfig();config.kicad.userDir=path.join(dir,'config');
 const source=path.join(dir,'source.kicad_sym');await fs.writeFile(source,'(kicad_symbol_lib (version 20231120) (generator kicad_symbol_editor) (symbol "Test" (property "Reference" "U" (at 0 0 0) (effects (font (size 1.27 1.27)))) (symbol "Test_1_1" (pin passive line (at 0 0 0) (length 2.54) (name "A" (effects (font (size 1.27 1.27)))) (number "1" (effects (font (size 1.27 1.27))))))))');
 const footprint=path.join(dir,'Test.kicad_mod');await fs.writeFile(footprint,'(footprint "Test" (version 20260206) (generator pcbnew) (layer "F.Cu") (pad "1" thru_hole circle (at 0 0) (size 2 2) (drill 1) (layers "*.Cu" "*.Mask")))');
 const model=path.join(dir,'Test.wrl');await fs.writeFile(model,'#VRML V2.0 utf8\nShape { geometry Box { size 1 1 1 } }');
 const args={libraryName:'QA_Local',symbolPath:source,footprintPath:footprint,modelPaths:[model],destinationDir:path.join(dir,'custom')};
 try {
  const result=await installLibrary(args);expect(result.installedFiles).toHaveLength(3);
  expect(getLibraryTable('symbols').QA_Local).toBe(path.join(dir,'custom/QA_Local.kicad_sym').replaceAll('\\','/'));
  config.libraries.symbolPaths=[];config.libraries.footprintPaths=[];
  expect(loadLibrarySymbol({library:'QA_Local',symbol:'Test'}).pins[0].number).toBe('1');
  await expect(installLibrary(args)).rejects.toThrow('exists');
  await installLibrary({...args,overwrite:true});expect(await fs.readFile(path.join(dir,'custom/QA_Local.kicad_sym.mcp-backup'),'utf8')).toContain('Test_1_1');
  await expect(installLibrary({libraryName:'../bad',symbolPath:source})).rejects.toThrow('Invalid');
  await expect(installLibrary({})).rejects.toThrow('Provide');
 }finally{config.kicad.userDir=previous;resetConfig();}
});
