/**
 * Schematic Export
 *
 * Converts a circuit session to KiCad schematic format (.kicad_sch)
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { createHash } from 'node:crypto';
import { parseSExpr, sexprText, children, child, atom, type SExpr } from '../utils/sexpr.js';
import {
  CircuitSession,
  ExportOptions,
  ExportResult,
  ValidationResult,
  ValidationIssue,
} from '../types/circuit-builder.js';
import { getSymbol, getSessionStats } from './session.js';
import { generateLibSymbol, isLibrarySymbol, formatLibrarySymbol } from './symbol-builder.js';
import { mergeConnectionsIntoNets, validateNetlist, isPowerNetName, resolvePin } from './netlist-builder.js';
import { autoLayoutComponents, getPinPosition, DEFAULT_GRID_SPACING } from './layout-engine.js';
import {
  generateUUID,
  escapeKicadString,
  formatCoordinate,
  validateKicadContent,
} from '../utils/kicad-validator.js';
import { loadLibrarySymbol, unitOffset } from './library-loader.js';
import { logger } from '../utils/logger.js';

function customLibraryName(session: CircuitSession, outputPath?: string): string {
  return 'MCP_' + (outputPath ? path.basename(outputPath, '.kicad_sch') : session.name).replace(/[^A-Za-z0-9_-]/g, '_');
}

async function writeProjectSymbols(session: CircuitSession, outputPath: string): Promise<void> {
  if (!session.symbols.size) return;
  const directory = path.dirname(outputPath);
  const name = customLibraryName(session, outputPath);
  const filename = name + '.kicad_sym';
  const library = `(kicad_symbol_lib (version 20231120) (generator "kicad-mcp-server")\n${[...session.symbols.values()].map(generateLibSymbol).join('\n')}\n)`;
  const tablePath = path.join(directory, 'sym-lib-table');
  let table: SExpr[];
  try { table = parseSExpr(await fs.readFile(tablePath, 'utf8')); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; table = ['sym_lib_table', ['version', '7']]; }
  const existing = children(table, 'lib').find(lib => atom(child(lib, 'name')?.[1]) === name);
  if (existing) table.splice(table.indexOf(existing), 1);
  table.push(['lib', ['name', JSON.stringify(name)], ['type', 'KiCad'], ['uri', JSON.stringify('${KIPRJMOD}/' + filename)], ['options', '""'], ['descr', '"Circuit builder symbols"']]);
  await fs.writeFile(path.join(directory, filename), library);
  await fs.writeFile(tablePath, sexprText(table));
  // KiCad loads project-local library tables only when a project file exists.
  const project = outputPath.replace(/\.kicad_sch$/i, '.kicad_pro');
  try { await fs.writeFile(project, '{}\n', { flag: 'wx' }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
}

// ============================================================================
// Export Functions
// ============================================================================

/**
 * Export a circuit session to a KiCad schematic file
 */
export async function exportSchematic(
  session: CircuitSession,
  options: ExportOptions
): Promise<ExportResult> {
  logger.info('Exporting schematic', {
    sessionId: session.id,
    outputPath: options.outputPath,
  });

  try {
    if (path.extname(options.outputPath).toLowerCase() !== '.kicad_sch') throw new Error('Schematic output must have a .kicad_sch extension');
    // Validate the circuit
    const validation = validateCircuit(session);
    if (!validation.valid && validation.issues.some((i) => i.severity === 'error')) {
      return {
        success: false,
        error: 'Circuit validation failed with errors',
        validation,
      };
    }

    // Auto-layout if needed or requested
    if (options.autoLayout !== false) {
      const unplaced = Array.from(session.components.values()).filter((c) => !c.position);
      if (unplaced.length > 0) {
        logger.info('Auto-laying out components', { count: unplaced.length });
        const placed = [...session.components.values()].filter(c => c.position).map(c => ({ component: c, position: c.position, rotation: c.rotation }));
        autoLayoutComponents(session, {
          gridSpacing: options.gridSpacing || DEFAULT_GRID_SPACING,
        });
        for (const entry of placed) { entry.component.position = entry.position; entry.component.rotation = entry.rotation; }
      }
    }

    // Generate the schematic content
    const content = generateSchematicContent(session, options);

    // Validate the generated content
    const contentValidation = validateKicadContent(content, 'schematic');
    if (!contentValidation.valid) {
      throw new Error(contentValidation.errors.map(e => e.message).join('; '));
    }

    // Ensure output directory exists
    const outputDir = path.dirname(options.outputPath);
    await fs.mkdir(outputDir, { recursive: true });
    await writeProjectSymbols(session, options.outputPath);

    // Write the file
    await fs.writeFile(options.outputPath, content, 'utf-8');

    logger.info('Schematic exported successfully', {
      outputPath: options.outputPath,
    });

    return {
      success: true,
      outputPath: options.outputPath,
      validation,
      stats: {
        symbolCount: session.components.size,
        wireCount: session.wires.length,
        labelCount: session.labels.length,
      },
    };
  } catch (error) {
    logger.error('Failed to export schematic', {
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Generate schematic content without writing to file
 */
export function generateSchematicContent(
  session: CircuitSession,
  options: Partial<ExportOptions> = {}
): string {
  const q = (value: string) => `"${escapeKicadString(value)}"`;
  const xy = (value: number) => formatCoordinate(value);
  const projectName = options.outputPath ? path.basename(options.outputPath, '.kicad_sch') : session.name;
  const lines = [`(kicad_sch (version 20250114) (generator "kicad-mcp-server") (uuid ${q(session.id)}) (paper ${q(options.paperSize || 'A4')})`];
  lines.push(`(title_block (title ${q(options.title || session.name)}) (rev ${q(options.revision || '')}) (company ${q(options.company || '')}))`);
  lines.push('(lib_symbols');
  for (const symbol of session.symbols.values()) {
    const embedded = parseSExpr(generateLibSymbol(symbol));
    embedded[1] = q(`${customLibraryName(session, options.outputPath)}:${symbol.name}`);
    lines.push(sexprText(embedded));
  }
  const used = new Set<string>();
  for (const component of session.components.values()) {
    if (isLibrarySymbol(component.symbol)) {
      const id = formatLibrarySymbol(component.symbol);
      if (!used.has(id)) { lines.push(loadLibrarySymbol(component.symbol).content); used.add(id); }
    }
    if (!component.position) throw new Error(`Component ${component.reference} has no position; enable autoLayout or place it first`);
  }
  lines.push(')');
  // Label each exact pin endpoint. Direct star-routing can inadvertently short unrelated nets.
  session.wires = [];
  session.labels = [];
  const occupied = new Map<string, string>();
  for (const net of mergeConnectionsIntoNets(session).values()) {
    for (const node of net.nodes) {
      const position = getPinPosition(session, node);
      if (!position) throw new Error(`Cannot locate ${node.component}.${node.pin}`);
      const point = `${xy(position.x)},${xy(position.y)}`;
      if (occupied.has(point) && occupied.get(point) !== net.name) throw new Error(`Different nets overlap at ${point}`);
      occupied.set(point, net.name);
      const id = generateUUID();
      let labelPosition = position, rotation = 0, justify = 'left';
      if (options.labelStubs) {
        const component = session.components.get(node.component)!;
        const pin = resolvePin(session, node)!.pin;
        const angle = ((pin.rotation || 0) + (component.rotation || 0)) * Math.PI / 180;
        const dx = -Math.cos(angle) * (component.mirror ? -1 : 1), dy = Math.sin(angle);
        labelPosition = { x: position.x + dx * 2.54, y: position.y + dy * 2.54 };
        rotation = Math.abs(dy) > 0.5 ? 90 : 0;
        justify = dx < -0.5 || dy > 0.5 ? 'right' : 'left';
        session.wires.push({ id: generateUUID(), start: position, end: labelPosition, netName: net.name });
        lines.push(`(wire (pts (xy ${xy(position.x)} ${xy(position.y)}) (xy ${xy(labelPosition.x)} ${xy(labelPosition.y)})) (stroke (width 0) (type default)) (uuid ${q(generateUUID())}))`);
      }
      session.labels.push({ id, text: net.name, position: labelPosition, type: 'local', rotation: rotation as 0 | 90 });
      lines.push(`(label ${q(net.name)} (at ${xy(labelPosition.x)} ${xy(labelPosition.y)} ${rotation}) (effects (font (size 1.27 1.27)) (justify ${justify} bottom)) (uuid ${q(id)}))`);
    }
  }
  for (const component of session.components.values()) {
    const libId = typeof component.symbol === 'string' ? `${customLibraryName(session, options.outputPath)}:${component.symbol}` : formatLibrarySymbol(component.symbol);
    const library = typeof component.symbol === 'string' ? undefined : loadLibrarySymbol(component.symbol);
    const allPins = library?.pins || getSymbol(session, component.symbol as string)!.pins;
    for (let unit = 1; unit <= (library?.unitCount || 1); unit++) {
      const pins = allPins.filter(p => !p.unit || p.unit === unit);
      const x = component.position!.x + unitOffset(unit).x;
      const y = component.position!.y + unitOffset(unit).y;
      // Keep every package unit stable across exports; unit 1 retains the component ID.
      const hash = createHash('sha256').update(`${component.id}:${unit}`).digest('hex');
      const id = unit === 1 ? component.id : `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
      lines.push(`(symbol (lib_id ${q(libId)}) (at ${xy(x)} ${xy(y)} ${component.rotation || 0}) ${component.mirror ? '(mirror y)' : ''} (unit ${unit}) (in_bom ${component.excludeFromBom ? 'no' : 'yes'}) (on_board yes) (dnp no) (uuid ${q(id)})`);
      const properties = { Reference: component.reference, Value: component.value, Footprint: component.footprint || '', Datasheet: '', ...component.properties };
      const pinYs = pins.map(p => getPinPosition(session, { component: component.reference, pin: p.number })!.y);
      for (const [name, value] of Object.entries(properties)) {
        const visible = (name === 'Reference' || name === 'Value') && !(options.labelStubs && component.reference.startsWith('#'));
        let propertyX = x;
        let propertyY = name === 'Reference' ? Math.min(y, ...pinYs) - 5.08 : name === 'Value' ? Math.max(y, ...pinYs) + 5.08 : y;
        if (options.labelStubs && visible && pins.length) {
          if (pins.length <= 2) {
            propertyX += 6.35;
            propertyY = y + (name === 'Reference' ? -1.27 : 1.27);
          } else {
            propertyY = Math.min(y, ...pinYs) - (name === 'Reference' ? 12.7 : 10.16);
          }
        }
        lines.push(`(property ${q(name)} ${q(value)} (at ${xy(propertyX)} ${xy(propertyY)} 0) (effects (font (size 1.27 1.27)) ${visible ? '' : 'hide'}))`);
      }
      for (const pin of pins) lines.push(`(pin ${q(String(pin.number))} (uuid ${q(generateUUID())}))`);
      lines.push(`(instances (project ${q(projectName)} (path ${q('/' + session.id)} (reference ${q(component.reference)}) (unit ${unit}))))`);
      lines.push(')');
      for (const pin of pins.filter(p => p.type === 'no_connect')) {
        const at = getPinPosition(session, { component: component.reference, pin: pin.number })!;
        lines.push(`(no_connect (at ${xy(at.x)} ${xy(at.y)}) (uuid ${q(generateUUID())}))`);
      }
    }
  }
  lines.push('(sheet_instances (path "/" (page "1")))', ')');
  return lines.join('\n');
}

// ============================================================================
// Validation
// ============================================================================

/**
 * Validate a circuit session before export
 */
export function validateCircuit(session: CircuitSession): ValidationResult {
  const issues: ValidationIssue[] = [];

  // Check for empty circuit
  if (session.components.size === 0) {
    issues.push({
      severity: 'error',
      code: 'EMPTY_CIRCUIT',
      message: 'Circuit has no components',
    });
  }

  // Check for components without symbols
  for (const component of session.components.values()) {
    if (typeof component.symbol === 'string') {
      const symbol = getSymbol(session, component.symbol);
      if (!symbol) {
        issues.push({
          severity: 'error',
          code: 'MISSING_SYMBOL',
          message: `Component ${component.reference} references undefined symbol "${component.symbol}"`,
          component: component.reference,
        });
      }
    }
  }

  // Check for duplicate references
  const references = new Set<string>();
  for (const component of session.components.values()) {
    if (references.has(component.reference)) {
      issues.push({
        severity: 'error',
        code: 'DUPLICATE_REFERENCE',
        message: `Duplicate reference designator: ${component.reference}`,
        component: component.reference,
      });
    }
    references.add(component.reference);
  }

  // Add netlist validation
  const netlistIssues = validateNetlist(session);
  issues.push(...netlistIssues);

  // Get stats
  const stats = getSessionStats(session);

  // Count unconnected pins
  const unconnectedPins = issues.filter((i) => i.code === 'UNCONNECTED_PIN').length;

  return {
    valid: !issues.some((i) => i.severity === 'error'),
    issues,
    stats: {
      componentCount: stats.components,
      netCount: stats.nets,
      connectionCount: stats.connections,
      unconnectedPins,
    },
  };
}

/**
 * Get a summary of the circuit for display
 */
export function getCircuitSummary(session: CircuitSession): {
  name: string;
  componentCount: number;
  netCount: number;
  customSymbolCount: number;
  components: Array<{ reference: string; value: string; symbol: string }>;
  nets: Array<{ name: string; nodeCount: number; isPower: boolean }>;
} {
  const nets = mergeConnectionsIntoNets(session);

  return {
    name: session.name,
    componentCount: session.components.size,
    netCount: nets.size,
    customSymbolCount: session.symbols.size,
    components: Array.from(session.components.values()).map((c) => ({
      reference: c.reference,
      value: c.value,
      symbol: typeof c.symbol === 'string' ? c.symbol : formatLibrarySymbol(c.symbol),
    })),
    nets: Array.from(nets.values()).map((n) => ({
      name: n.name,
      nodeCount: n.nodes.length,
      isPower: n.isPower || isPowerNetName(n.name),
    })),
  };
}
