/**
 * KiCad Schematic Generator
 *
 * Generates KiCad .kicad_sch files from parsed circuit descriptions
 * and circuit pattern templates.
 *
 * IMPORTANT: This generator follows strict KiCad file format rules:
 * - No comments (;;, //, #, etc.) in output
 * - No 'center' justify value (use left, right, top, bottom, mirror)
 * - Valid 8-4-4-4-12 UUIDs only
 * - Proper string quoting for values with spaces
 *
 * See KICAD_FORMAT_SPEC.md for full documentation.
 */

import { ParsedCircuit } from '../nlp/circuit-parser.js';
import { CircuitPattern, PatternComponent, PatternConnection } from './circuit-patterns.js';
import { logger } from '../utils/logger.js';
import {
  generateUUID,
  escapeKicadString,
  formatCoordinate,
  validateKicadContent,
} from '../utils/kicad-validator.js';

export interface SchematicSymbol {
  uuid: string;
  reference: string;
  value: string;
  library: string;
  symbol: string;
  x: number;
  y: number;
  rotation: number;
  mirror: boolean;
  unit: number;
  pins: Map<string, { x: number; y: number; name: string }>;
}

export interface SchematicWire {
  uuid: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface SchematicLabel {
  uuid: string;
  text: string;
  x: number;
  y: number;
  rotation: number;
  type: 'local' | 'global' | 'hierarchical';
}

export interface SchematicPowerSymbol {
  uuid: string;
  type: 'VCC' | 'GND' | 'VDD' | 'VSS' | '+3V3' | '+5V' | '+12V';
  x: number;
  y: number;
  rotation: number;
}

export interface GeneratedSchematic {
  filename: string;
  content: string;
  symbols: SchematicSymbol[];
  wires: SchematicWire[];
  labels: SchematicLabel[];
  powerSymbols: SchematicPowerSymbol[];
  metadata: {
    title: string;
    description: string;
    generatedAt: string;
    patternUsed?: string;
  };
}

// Default symbol library mappings for common components
const SYMBOL_LIBRARY_MAP: Record<string, { library: string; symbol: string }> = {
  resistor: { library: 'Device', symbol: 'R' },
  capacitor: { library: 'Device', symbol: 'C' },
  capacitor_polarized: { library: 'Device', symbol: 'C_Polarized' },
  inductor: { library: 'Device', symbol: 'L' },
  led: { library: 'Device', symbol: 'LED' },
  diode: { library: 'Device', symbol: 'D' },
  diode_schottky: { library: 'Device', symbol: 'D_Schottky' },
  diode_zener: { library: 'Device', symbol: 'D_Zener' },
  transistor_npn: { library: 'Device', symbol: 'Q_NPN_BCE' },
  transistor_pnp: { library: 'Device', symbol: 'Q_PNP_BCE' },
  mosfet_n: { library: 'Device', symbol: 'Q_NMOS_GDS' },
  mosfet_p: { library: 'Device', symbol: 'Q_PMOS_GDS' },
  opamp: { library: 'Amplifier_Operational', symbol: 'LM358' },
  regulator_78xx: { library: 'Regulator_Linear', symbol: 'L7805' },
  regulator_ldo: { library: 'Regulator_Linear', symbol: 'AMS1117-3.3' },
  regulator_lm317: { library: 'Regulator_Linear', symbol: 'LM317_TO-220' },
  connector_2pin: { library: 'Connector', symbol: 'Conn_01x02' },
  connector_3pin: { library: 'Connector', symbol: 'Conn_01x03' },
  connector_4pin: { library: 'Connector', symbol: 'Conn_01x04' },
  crystal: { library: 'Device', symbol: 'Crystal' },
  fuse: { library: 'Device', symbol: 'Fuse' },
};

// Pin positions for common symbols (relative to symbol origin)
const SYMBOL_PIN_POSITIONS: Record<string, Record<string, { x: number; y: number }>> = {
  resistor: { '1': { x: -2.54, y: 0 }, '2': { x: 2.54, y: 0 } },
  capacitor: { '1': { x: 0, y: 1.27 }, '2': { x: 0, y: -1.27 } },
  led: { A: { x: 0, y: 1.27 }, K: { x: 0, y: -1.27 } },
  diode: { A: { x: -2.54, y: 0 }, K: { x: 2.54, y: 0 } },
  regulator_78xx: { IN: { x: -5.08, y: 0 }, OUT: { x: 5.08, y: 0 }, GND: { x: 0, y: -5.08 } },
  regulator_lm317: { IN: { x: -5.08, y: 0 }, OUT: { x: 5.08, y: 0 }, ADJ: { x: 0, y: -5.08 } },
};

// Reference prefix mapping
const REFERENCE_PREFIX: Record<string, string> = {
  resistor: 'R',
  capacitor: 'C',
  inductor: 'L',
  led: 'D',
  diode: 'D',
  transistor: 'Q',
  mosfet: 'Q',
  regulator: 'U',
  opamp: 'U',
  connector: 'J',
  crystal: 'Y',
  fuse: 'F',
};

/**
 * Generate a KiCad schematic from a parsed circuit description
 */
export function generateSchematic(
  parsed: ParsedCircuit,
  outputPath: string
): GeneratedSchematic {
  logger.info('Generating schematic', {
    pattern: parsed.suggestedPattern?.name,
    componentCount: parsed.components.length,
  });

  const symbols: SchematicSymbol[] = [];
  const wires: SchematicWire[] = [];
  const labels: SchematicLabel[] = [];
  const powerSymbols: SchematicPowerSymbol[] = [];

  // Track reference designators
  const refCounts: Record<string, number> = {};

  // Base position for layout
  let currentX = 100;
  let currentY = 100;

  if (parsed.suggestedPattern) {
    // Generate from pattern template
    const pattern = parsed.suggestedPattern;
    const paramValues = parsed.parameterValues;

    // Calculate component values based on parameters
    const calculatedValues = pattern.calculateValues?.(
      paramValues as Record<string, number>
    ) || {};

    // Place pattern components
    for (const patternComp of pattern.components) {
      const symbolInfo = getSymbolInfo(patternComp.type, patternComp.package);
      const ref = getNextReference(patternComp.type, refCounts);

      // Determine value
      let value = patternComp.value || calculatedValues[patternComp.id] || '';
      if (patternComp.valueFormula && !value) {
        value = evaluateFormula(patternComp.valueFormula, paramValues);
      }

      const symbol: SchematicSymbol = {
        uuid: generateUUID(),
        reference: ref,
        value: value,
        library: symbolInfo.library,
        symbol: symbolInfo.symbol,
        x: currentX + (patternComp.position?.x || 0) * 25.4,
        y: currentY + (patternComp.position?.y || 0) * 25.4,
        rotation: patternComp.rotation || 0,
        mirror: false,
        unit: 1,
        pins: new Map(),
      };

      // Add pin positions
      const pinPos = SYMBOL_PIN_POSITIONS[patternComp.type] || {};
      for (const [pinName, pos] of Object.entries(pinPos)) {
        symbol.pins.set(pinName, {
          x: symbol.x + pos.x,
          y: symbol.y + pos.y,
          name: pinName,
        });
      }

      symbols.push(symbol);
    }

    // Create wires for connections
    for (const conn of pattern.connections) {
      const wire = createWireForConnection(conn, symbols, pattern.components);
      if (wire) {
        wires.push(wire);
      }
    }

    // Add power symbols
    addPowerSymbols(pattern, symbols, powerSymbols, parsed.specifications);
  } else {
    // Generate from detected components (simpler layout)
    for (const comp of parsed.components) {
      const symbolInfo = getSymbolInfo(comp.type, undefined);
      const ref = getNextReference(comp.type, refCounts);

      for (let i = 0; i < comp.quantity; i++) {
        const symbol: SchematicSymbol = {
          uuid: generateUUID(),
          reference: `${ref}${i > 0 ? i + 1 : ''}`,
          value: comp.value || '',
          library: symbolInfo.library,
          symbol: symbolInfo.symbol,
          x: currentX,
          y: currentY,
          rotation: 0,
          mirror: false,
          unit: 1,
          pins: new Map(),
        };

        symbols.push(symbol);
        currentX += 50.8; // 2 inches spacing

        if (currentX > 250) {
          currentX = 100;
          currentY += 50.8;
        }
      }
    }
  }

  // Generate the schematic file content
  const content = generateKicadSchematicContent(
    symbols,
    wires,
    labels,
    powerSymbols,
    parsed.description
  );

  return {
    filename: outputPath,
    content,
    symbols,
    wires,
    labels,
    powerSymbols,
    metadata: {
      title: parsed.suggestedPattern?.name || 'Generated Circuit',
      description: parsed.description,
      generatedAt: new Date().toISOString(),
      patternUsed: parsed.suggestedPattern?.id,
    },
  };
}

/**
 * Get symbol library info for a component type
 */
function getSymbolInfo(
  type: string,
  packageHint?: string
): { library: string; symbol: string } {
  // Check for specific package variants
  if (type === 'capacitor' && packageHint?.toLowerCase().includes('electrolytic')) {
    return SYMBOL_LIBRARY_MAP.capacitor_polarized;
  }
  if (type === 'diode' && packageHint?.toLowerCase().includes('schottky')) {
    return SYMBOL_LIBRARY_MAP.diode_schottky;
  }
  if (type === 'diode' && packageHint?.toLowerCase().includes('zener')) {
    return SYMBOL_LIBRARY_MAP.diode_zener;
  }

  return (
    SYMBOL_LIBRARY_MAP[type] || { library: 'Device', symbol: 'R' }
  );
}

/**
 * Get next reference designator
 */
function getNextReference(type: string, counts: Record<string, number>): string {
  const prefix = REFERENCE_PREFIX[type] || 'U';
  counts[prefix] = (counts[prefix] || 0) + 1;
  return `${prefix}${counts[prefix]}`;
}

/**
 * Create a wire for a pattern connection
 */
function createWireForConnection(
  conn: PatternConnection,
  symbols: SchematicSymbol[],
  patternComponents: PatternComponent[]
): SchematicWire | null {
  // Find source component and pin
  const sourceCompIndex = patternComponents.findIndex((c) => c.id === conn.from.component);
  const targetCompIndex = patternComponents.findIndex((c) => c.id === conn.to.component);

  if (sourceCompIndex === -1 || targetCompIndex === -1) {
    return null;
  }

  const sourceSymbol = symbols[sourceCompIndex];
  const targetSymbol = symbols[targetCompIndex];

  if (!sourceSymbol || !targetSymbol) {
    return null;
  }

  // Get pin positions (simplified - uses symbol center if pin not found)
  const sourcePin = sourceSymbol.pins.get(conn.from.pin);
  const targetPin = targetSymbol.pins.get(conn.to.pin);

  return {
    uuid: generateUUID(),
    startX: sourcePin?.x || sourceSymbol.x,
    startY: sourcePin?.y || sourceSymbol.y,
    endX: targetPin?.x || targetSymbol.x,
    endY: targetPin?.y || targetSymbol.y,
  };
}

/**
 * Add power symbols based on pattern and specifications
 */
function addPowerSymbols(
  _pattern: CircuitPattern,
  _symbols: SchematicSymbol[],
  powerSymbols: SchematicPowerSymbol[],
  specs: { inputVoltage?: number; outputVoltage?: number }
): void {
  // Add VCC symbol if pattern has input voltage
  if (specs.inputVoltage) {
    const vccType =
      specs.inputVoltage === 3.3
        ? '+3V3'
        : specs.inputVoltage === 5
        ? '+5V'
        : specs.inputVoltage === 12
        ? '+12V'
        : 'VCC';

    powerSymbols.push({
      uuid: generateUUID(),
      type: vccType as SchematicPowerSymbol['type'],
      x: 80,
      y: 60,
      rotation: 0,
    });
  }

  // Always add GND
  powerSymbols.push({
    uuid: generateUUID(),
    type: 'GND',
    x: 80,
    y: 180,
    rotation: 0,
  });
}

/**
 * Evaluate a simple formula with parameters
 */
function evaluateFormula(
  formula: string,
  params: Record<string, number | string>
): string {
  try {
    // Simple formula evaluation for common patterns
    // e.g., "(inputVoltage - outputVoltage) / ledCurrent"
    let result = formula;

    for (const [key, value] of Object.entries(params)) {
      result = result.replace(new RegExp(key, 'g'), String(value));
    }

    // Safely evaluate numeric expressions
    const numResult = Function(`"use strict"; return (${result})`)();

    if (typeof numResult === 'number' && !isNaN(numResult)) {
      return formatComponentValue(numResult);
    }

    return formula;
  } catch {
    return formula;
  }
}

/**
 * Format a numeric value as a component value string
 */
function formatComponentValue(value: number): string {
  if (value >= 1e6) {
    return `${(value / 1e6).toFixed(1)}M`;
  } else if (value >= 1e3) {
    return `${(value / 1e3).toFixed(1)}k`;
  } else if (value >= 1) {
    return `${value.toFixed(1)}`;
  } else if (value >= 1e-3) {
    return `${(value * 1e3).toFixed(1)}m`;
  } else if (value >= 1e-6) {
    return `${(value * 1e6).toFixed(1)}u`;
  } else if (value >= 1e-9) {
    return `${(value * 1e9).toFixed(1)}n`;
  } else {
    return `${(value * 1e12).toFixed(1)}p`;
  }
}

/**
 * Generate KiCad schematic file content (S-expression format)
 *
 * IMPORTANT: This function generates valid KiCad S-expression content.
 * It follows strict rules:
 * - NO comments (;;, //, #) anywhere in output
 * - NO 'center' justify value
 * - Valid UUIDs in 8-4-4-4-12 format
 * - Proper string escaping
 */
function generateKicadSchematicContent(
  symbols: SchematicSymbol[],
  wires: SchematicWire[],
  labels: SchematicLabel[],
  powerSymbols: SchematicPowerSymbol[],
  description: string
): string {
  const lines: string[] = [];

  // File header - NO comments allowed in KiCad files!
  lines.push('(kicad_sch (version 20230121) (generator "kicad-mcp-server")');
  lines.push('');

  // UUID - must be valid 8-4-4-4-12 format
  lines.push(`  (uuid "${generateUUID()}")`);
  lines.push('');

  // Paper size
  lines.push('  (paper "A4")');
  lines.push('');

  // Title block - use (comment N ...) for notes, NOT ;; or // style comments
  lines.push('  (title_block');
  lines.push(`    (title "Generated Circuit")`);
  lines.push(`    (date "${new Date().toISOString().split('T')[0]}")`);
  lines.push(`    (comment 1 "${escapeKicadString(description.slice(0, 100))}")`);
  lines.push('  )');
  lines.push('');

  // Library symbols section
  lines.push('  (lib_symbols');
  const usedLibraries = new Set<string>();
  for (const symbol of symbols) {
    const libKey = `${symbol.library}:${symbol.symbol}`;
    if (!usedLibraries.has(libKey)) {
      usedLibraries.add(libKey);
      lines.push(generateLibSymbol(symbol.library, symbol.symbol));
    }
  }
  lines.push('  )');
  lines.push('');

  // Wires - coordinates in mm, 2 decimal places
  for (const wire of wires) {
    lines.push('  (wire (pts');
    lines.push(`    (xy ${formatCoordinate(wire.startX)} ${formatCoordinate(wire.startY)})`);
    lines.push(`    (xy ${formatCoordinate(wire.endX)} ${formatCoordinate(wire.endY)})`);
    lines.push('  )');
    lines.push('    (stroke (width 0) (type default))');
    lines.push(`    (uuid "${wire.uuid}")`);
    lines.push('  )');
    lines.push('');
  }

  // Labels - NO 'center' justify allowed! Use left, right, top, bottom, or mirror
  for (const label of labels) {
    const labelType = label.type === 'global' ? 'global_label' : 'label';
    lines.push(`  (${labelType} "${escapeKicadString(label.text)}"`);
    lines.push(`    (at ${formatCoordinate(label.x)} ${formatCoordinate(label.y)} ${label.rotation})`);
    // Note: omit justify for default (left) alignment - 'center' is NOT valid!
    lines.push('    (effects (font (size 1.27 1.27)))');
    lines.push(`    (uuid "${label.uuid}")`);
    lines.push('  )');
    lines.push('');
  }

  // Power symbols
  for (const power of powerSymbols) {
    lines.push(`  (symbol (lib_id "power:${power.type}")`);
    lines.push(`    (at ${formatCoordinate(power.x)} ${formatCoordinate(power.y)} ${power.rotation})`);
    lines.push('    (unit 1)');
    lines.push(`    (uuid "${power.uuid}")`);
    lines.push('    (property "Reference" "#PWR?" (at 0 0 0)');
    lines.push('      (effects (font (size 1.27 1.27)) hide)');
    lines.push('    )');
    lines.push(`    (property "Value" "${power.type}" (at 0 -2.54 0)`);
    lines.push('      (effects (font (size 1.27 1.27)))');
    lines.push('    )');
    lines.push('  )');
    lines.push('');
  }

  // Component symbols - all coordinates in mm
  for (const symbol of symbols) {
    lines.push(`  (symbol (lib_id "${symbol.library}:${symbol.symbol}")`);
    lines.push(`    (at ${formatCoordinate(symbol.x)} ${formatCoordinate(symbol.y)} ${symbol.rotation})`);
    if (symbol.mirror) {
      lines.push('    (mirror y)');
    }
    lines.push(`    (unit ${symbol.unit})`);
    lines.push(`    (uuid "${symbol.uuid}")`);

    // Properties - NO 'center' justify allowed, omit for default (left)
    lines.push(`    (property "Reference" "${symbol.reference}"`);
    lines.push(`      (at ${formatCoordinate(symbol.x)} ${formatCoordinate(symbol.y - 5.08)} 0)`);
    lines.push('      (effects (font (size 1.27 1.27)))');
    lines.push('    )');

    lines.push(`    (property "Value" "${escapeKicadString(symbol.value)}"`);
    lines.push(`      (at ${formatCoordinate(symbol.x)} ${formatCoordinate(symbol.y + 5.08)} 0)`);
    lines.push('      (effects (font (size 1.27 1.27)))');
    lines.push('    )');

    lines.push(`    (property "Footprint" ""`);
    lines.push(`      (at ${formatCoordinate(symbol.x)} ${formatCoordinate(symbol.y)} 0)`);
    lines.push('      (effects (font (size 1.27 1.27)) hide)');
    lines.push('    )');

    lines.push(`    (property "Datasheet" ""`);
    lines.push(`      (at ${formatCoordinate(symbol.x)} ${formatCoordinate(symbol.y)} 0)`);
    lines.push('      (effects (font (size 1.27 1.27)) hide)');
    lines.push('    )');

    // Pin instances - each needs unique UUID
    for (const [pinName] of symbol.pins) {
      lines.push(`    (pin "${pinName}")`);
      lines.push(`      (uuid "${generateUUID()}")`);
      lines.push('    )');
    }

    lines.push('  )');
    lines.push('');
  }

  // Sheet instances
  lines.push('  (sheet_instances');
  lines.push('    (path "/"');
  lines.push('      (page "1")');
  lines.push('    )');
  lines.push('  )');
  lines.push('');

  // Symbol instances
  lines.push('  (symbol_instances');
  for (const symbol of symbols) {
    lines.push(`    (path "/${symbol.uuid}"`);
    lines.push(`      (reference "${symbol.reference}")`);
    lines.push('      (unit 1)');
    lines.push(`      (value "${escapeKicadString(symbol.value)}")`);
    lines.push('      (footprint "")');
    lines.push('    )');
  }
  lines.push('  )');

  lines.push(')');

  const content = lines.join('\n');

  // Validate the generated content before returning
  const validation = validateKicadContent(content, 'schematic');
  if (!validation.valid) {
    logger.error('Generated schematic failed validation', {
      errors: validation.errors,
    });
    // Log errors but still return content - let KiCad report the actual error
    for (const error of validation.errors) {
      logger.warn(`Validation: ${error.code} - ${error.message}`);
    }
  }

  return content;
}

/**
 * Generate a library symbol definition (simplified)
 */
function generateLibSymbol(library: string, symbol: string): string {
  // This is a simplified stub - in production, we'd read actual KiCad library files
  // or use the KiCad Python API to get proper symbol definitions
  return `    (symbol "${library}:${symbol}" (pin_names (offset 0)) (in_bom yes) (on_board yes)
      (symbol "${library}:${symbol}_1_1"
        (rectangle (start -2.54 2.54) (end 2.54 -2.54)
          (stroke (width 0.254) (type default))
          (fill (type background))
        )
      )
    )`;
}

// Note: escapeKicadString is imported from kicad-validator.ts
// It handles proper escaping of backslashes and quotes for KiCad S-expression format

/**
 * Generate schematic from a circuit pattern directly
 */
export function generateSchematicFromPattern(
  pattern: CircuitPattern,
  parameters: Record<string, number | string>,
  outputPath: string
): GeneratedSchematic {
  // Create a minimal parsed circuit to pass to the generator
  const parsed: ParsedCircuit = {
    description: pattern.description,
    confidence: 1.0,
    detectedPurpose: pattern.category,
    components: [],
    specifications: {},
    matchingPatterns: [{ pattern, score: 100 }],
    suggestedPattern: pattern,
    parameterValues: parameters,
    warnings: [],
  };

  // Extract specifications from parameters
  if (parameters.inputVoltage) {
    parsed.specifications.inputVoltage = parameters.inputVoltage as number;
  }
  if (parameters.outputVoltage) {
    parsed.specifications.outputVoltage = parameters.outputVoltage as number;
  }
  if (parameters.ledCurrent || parameters.maxCurrent) {
    parsed.specifications.current =
      ((parameters.ledCurrent || parameters.maxCurrent) as number) / 1000;
  }

  return generateSchematic(parsed, outputPath);
}
