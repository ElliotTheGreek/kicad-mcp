import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { getConfig, getKiCadCliPath } from '../../config.js';

const execute = promisify(execFile);

export async function fingerprintInputs(files: string[]): Promise<Record<string, string>> {
  return Object.fromEntries(await Promise.all(files.map(async file => {
    try { return [file, createHash('sha256').update(await fs.readFile(file)).digest('hex')]; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; return [file, 'missing']; }
  })));
}

export async function runKiCadCli(args: string[], timeout = 120000): Promise<string> {
  const { stdout } = await execute(getKiCadCliPath(getConfig()), args, {
    timeout, windowsHide: true, maxBuffer: 16 * 1024 * 1024,
  });
  return stdout;
}

export interface RuleViolation {
  type: string;
  severity: string;
  description: string;
  items?: unknown[];
  category?: string;
}

/** Reject unrecognized reports: missing data must never imply a clean design. */
export function summarizeReport(report: Record<string, unknown>, kind: 'pcb' | 'sch') {
  const violations: RuleViolation[] = [];
  const add = (items: unknown, category: string) => {
    if (!Array.isArray(items)) throw new Error(`Invalid KiCad report: missing ${category}`);
    for (const item of items) {
      if (!item || typeof item !== 'object' || typeof item.severity !== 'string') {
        throw new Error(`Invalid KiCad report entry in ${category}`);
      }
      violations.push({ ...item, category });
    }
  };
  if (kind === 'pcb') {
    add(report.violations, 'violations');
    add(report.unconnected_items, 'unconnected_items');
    add(report.schematic_parity, 'schematic_parity');
  } else {
    if (!Array.isArray(report.sheets)) throw new Error('Invalid ERC report: missing sheets');
    for (const sheet of report.sheets) add(sheet.violations, 'erc');
  }
  const errors = violations.filter(v => v.severity === 'error').length;
  const warnings = violations.filter(v => v.severity === 'warning').length;
  return { passed: violations.length === 0, summary: { errors, warnings, total: violations.length }, violations };
}

export async function runRuleCheck(kind: 'pcb' | 'sch', input: string, output?: string, options: { schematicParity?: boolean } = {}) {
  const inputPath = path.resolve(input);
  const extension = kind === 'pcb' ? '.kicad_pcb' : '.kicad_sch';
  if (path.extname(inputPath).toLowerCase() !== extension) throw new Error(`Expected ${extension} file`);
  const reportPath = output ? path.resolve(output) : inputPath.slice(0, -extension.length) + `_${kind === 'pcb' ? 'drc' : 'erc'}.json`;
  if (path.relative(inputPath, reportPath) === '') throw new Error('Report path must differ from input');
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  // Never read a stale report if KiCad fails.
  const siblingSchematic = inputPath.slice(0, -extension.length) + '.kicad_sch';
  const schematicParity = kind === 'pcb' && (options.schematicParity ?? await fs.access(siblingSchematic).then(() => true, () => false));
  const extra = kind === 'pcb' ? ['--refill-zones', ...(schematicParity ? ['--schematic-parity'] : [])] : [];
  const base = inputPath.slice(0, -extension.length);
  const files = [inputPath, base + '.kicad_pro', base + '.kicad_dru', ...(kind === 'pcb' ? [siblingSchematic] : [])];
  const inputs = await fingerprintInputs(files);
  const stdout = await runKiCadCli([kind, kind === 'pcb' ? 'drc' : 'erc', '--format', 'json', '--severity-all', ...extra, '--output', reportPath, inputPath]);
  const report = JSON.parse(await fs.readFile(reportPath, 'utf8'));
  const stale = JSON.stringify(inputs) !== JSON.stringify(await fingerprintInputs(files));
  await fs.writeFile(reportPath + '.inputs.json', JSON.stringify(inputs, null, 2));
  const summary = summarizeReport(report, kind);
  return { ...summary, passed: !stale && summary.passed, stale, reportPath, inputPath, schematicParityChecked: schematicParity, stdout };
}
