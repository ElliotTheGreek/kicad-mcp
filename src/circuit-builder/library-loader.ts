import fs from 'node:fs';
import path from 'node:path';
import { getLibraryPaths, getLibraryTable } from '../config.js';
import { atom, child, children, parseSExpr, sexprText, type SExpr } from '../utils/sexpr.js';
import type { LibrarySymbolReference, PinDefinition } from '../types/circuit-builder.js';

const cache = new Map<string, { mtime: number; symbols: Map<string, SExpr[]> }>();
export function unitOffset(unit = 1) {
  const index = Math.max(0, unit - 1);
  return { x: (index % 3) * 50.8, y: Math.floor(index / 3) * 50.8 };
}
export function loadLibrarySymbol(ref: LibrarySymbolReference): { content: string; pins: PinDefinition[]; footprint?: string; unitCount: number } {
  if (!/^[\w-]+$/.test(ref.library) || /[/\\]/.test(ref.symbol)) throw new Error('Invalid library identifier');
  const filename = [getLibraryTable('symbols')[ref.library], ...getLibraryPaths('symbols').map(p => path.join(p, `${ref.library}.kicad_sym`))].find(p => p && fs.existsSync(p));
  if (!filename) throw new Error(`KiCad symbol library not found: ${ref.library}. Set SYMBOL_LIBRARY_PATHS.`);
  const mtime = fs.statSync(filename).mtimeMs;
  let symbols = cache.get(filename)?.mtime === mtime ? cache.get(filename)!.symbols : undefined;
  if (!symbols) {
    symbols = new Map(children(parseSExpr(fs.readFileSync(filename, 'utf8')), 'symbol').map(s => [atom(s[1]), s]));
    cache.set(filename, { mtime, symbols });
  }
  function resolve(name: string, chain: string[] = []): SExpr[] {
    if (chain.includes(name)) throw new Error('Cyclic library inheritance');
    const original = symbols!.get(name);
    if (!original) throw new Error(`Symbol ${ref.library}:${name} not found`);
    const own = structuredClone(original);
    const parentName = atom(child(own, 'extends')?.[1]);
    if (!parentName) return own;
    const parent = resolve(parentName, [...chain, name]);
    const properties = new Map([...children(parent, 'property'), ...children(own, 'property')].map(p => [atom(p[1]), p]));
    const result: SExpr[] = ['symbol', JSON.stringify(name), ...parent.slice(2).filter(n => !Array.isArray(n) || n[0] !== 'property'), ...properties.values()];
    for (const sub of children(result, 'symbol')) sub[1] = JSON.stringify(atom(sub[1]).replace(parentName, name));
    return result;
  }
  const symbol = resolve(ref.symbol);
  const pins: PinDefinition[] = [];
  let unitCount = 1;
  for (const sub of children(symbol, 'symbol')) {
    const suffix = atom(sub[1]).match(/_(\d+)_(\d+)$/);
    const unit = Number(suffix?.[1] || 0);
    if (Number(suffix?.[2] || 1) > 1) continue; // Alternate graphical representation, not additional pins.
    unitCount = Math.max(unitCount, unit);
    for (const pin of children(sub, 'pin')) {
      const at = child(pin, 'at')!;
      pins.push({ unit, number: atom(child(pin, 'number')?.[1]), name: atom(child(pin, 'name')?.[1]), type: atom(pin[1]) as PinDefinition['type'], position: { x: Number(at[1]), y: Number(at[2]) }, rotation: Number(at[3]) as PinDefinition['rotation'] });
    }
  }
  // Mechanical symbols such as mounting holes intentionally have no pins.
  // Their presence in the schematic still matters for PCB parity and the BOM.
  symbol[1] = JSON.stringify(`${ref.library}:${ref.symbol}`);
  const footprint = children(symbol, 'property').find(p => atom(p[1]) === 'Footprint');
  return { content: sexprText(symbol), pins, unitCount, footprint: footprint ? atom(footprint[2]) : undefined };
}
