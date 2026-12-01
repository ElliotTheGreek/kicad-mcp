import fs from 'node:fs/promises';
import path from 'node:path';
import { getConfig } from '../../config.js';
import { parseSExpr, sexprText, children, child, atom, type SExpr } from '../../utils/sexpr.js';

/** Register supplied KiCad assets without requiring a commercial CAD provider. */
export async function installLibrary(args: Record<string, unknown>) {
  const name = String(args.libraryName || 'User_Components');
  if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(name)) throw new Error('Invalid libraryName');
  if (!args.symbolPath && !args.footprintPath && !args.modelPaths) throw new Error('Provide symbolPath (.kicad_sym), footprintPath (.pretty directory or .kicad_mod), or modelPaths. Provider downloads by partId/MPN require an external account.');
  const config = getConfig();
  const configDir = config.kicad.userDir!;
  const destination = path.resolve(args.destinationDir as string || path.join(configDir, 'libraries'));
  const planned: Array<{ source: string; target: string }> = [];
  const registrations: Array<{ table: string; root: string; uri: string }> = [];
  if (args.symbolPath) {
    const source = path.resolve(args.symbolPath as string);
    if (path.extname(source).toLowerCase() !== '.kicad_sym') throw new Error('symbolPath must be a .kicad_sym file');
    const content = parseSExpr(await fs.readFile(source, 'utf8'));
    if (content[0] !== 'kicad_symbol_lib' || !children(content, 'symbol').length) throw new Error('Symbol library contains no symbols');
    const target = path.join(destination, name + '.kicad_sym');
    planned.push({ source, target });
    registrations.push({ table: 'sym-lib-table', root: 'sym_lib_table', uri: target });
  }
  if (args.footprintPath) {
    const source = path.resolve(args.footprintPath as string);
    const stat = await fs.stat(source);
    const files = stat.isDirectory() ? (await fs.readdir(source)).filter(p => p.endsWith('.kicad_mod')).map(p => path.join(source, p)) : [source];
    if (!files.length) throw new Error('No footprints found');
    const targetDir = path.join(destination, name + '.pretty');
    for (const file of files) {
      const content = parseSExpr(await fs.readFile(file, 'utf8'));
      if (content[0] !== 'footprint') throw new Error('Expected modern KiCad footprint');
      planned.push({ source: file, target: path.join(targetDir, path.basename(file)) });
    }
    registrations.push({ table: 'fp-lib-table', root: 'fp_lib_table', uri: targetDir });
  }
  for (const source of args.modelPaths as string[] || []) {
    if (!/\.(step|stp|wrl)$/i.test(source)) throw new Error('3D models must be STEP or WRL files');
    await fs.access(source);
    planned.push({ source: path.resolve(source), target: path.join(destination, name + '.3dshapes', path.basename(source)) });
  }
  for (const { target } of planned) {
    try { await fs.access(target); if (!args.overwrite) throw new Error(`Asset already exists: ${target}`); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  const tables: Array<{ filename: string; content: string }> = [];
  for (const registration of registrations) {
    const filename = path.join(configDir, registration.table);
    let table: SExpr[];
    try { table = parseSExpr(await fs.readFile(filename, 'utf8')); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; table = [registration.root, ['version', '7']]; }
    const existing = children(table, 'lib').find(lib => atom(child(lib, 'name')?.[1]) === name);
    if (existing && atom(child(existing, 'uri')?.[1]) !== registration.uri.replaceAll('\\', '/') && !args.overwrite) throw new Error(`Library name already registered: ${name}`);
    if (existing) table.splice(table.indexOf(existing), 1);
    table.push(['lib', ['name', JSON.stringify(name)], ['type', 'KiCad'], ['uri', JSON.stringify(registration.uri.replaceAll('\\', '/'))], ['options', '""'], ['descr', '"Installed by KiCad MCP"']]);
    tables.push({ filename, content: sexprText(table) });
  }
  for (const { source, target } of planned) {
    await fs.mkdir(path.dirname(target), { recursive: true });
    if (args.overwrite) { try { await fs.copyFile(target, target + '.mcp-backup'); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; } }
    await fs.copyFile(source, target);
  }
  for (const { filename, content } of tables) {
    await fs.mkdir(path.dirname(filename), { recursive: true });
    try { await fs.copyFile(filename, filename + '.mcp-backup'); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
    await fs.writeFile(filename + '.tmp', content); await fs.rename(filename + '.tmp', filename);
  }
  if (args.symbolPath && !config.libraries.symbolPaths.includes(destination)) config.libraries.symbolPaths.push(destination);
  if (args.footprintPath && !config.libraries.footprintPaths.includes(destination)) config.libraries.footprintPaths.push(destination);
  return { libraryName: name, installedFiles: planned.map(p => p.target), tables: tables.map(t => t.filename), note: '3D models are copied as supplied; footprint model references must point to the installed model paths.' };
}
