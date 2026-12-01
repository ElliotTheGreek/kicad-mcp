/**
 * Symbol Builder
 *
 * Utilities for creating and managing custom symbol definitions.
 * Handles pin layout, symbol graphics generation, and library references.
 */

import {
  SymbolDefinition,
  PinDefinition,
  PinElectricalType,
  LibrarySymbolReference,
  ComponentInstance,
} from '../types/circuit-builder.js';
import { generateUUID, escapeKicadString } from '../utils/kicad-validator.js';
import { loadLibrarySymbol } from './library-loader.js';

// ============================================================================
// Constants
// ============================================================================

/**
 * Default reference prefixes for component types
 */
export const DEFAULT_REFERENCE_PREFIXES: Record<string, string> = {
  resistor: 'R',
  capacitor: 'C',
  inductor: 'L',
  diode: 'D',
  led: 'D',
  transistor: 'Q',
  mosfet: 'Q',
  ic: 'U',
  mcu: 'U',
  regulator: 'U',
  opamp: 'U',
  connector: 'J',
  crystal: 'Y',
  oscillator: 'Y',
  fuse: 'F',
  switch: 'SW',
  relay: 'K',
  transformer: 'T',
  sensor: 'U',
  default: 'U',
};

/**
 * Standard KiCad library symbols for common components
 */
export const STANDARD_LIBRARY_SYMBOLS: Record<string, LibrarySymbolReference> = {
  resistor: { library: 'Device', symbol: 'R' },
  resistor_small: { library: 'Device', symbol: 'R_Small' },
  capacitor: { library: 'Device', symbol: 'C' },
  capacitor_polarized: { library: 'Device', symbol: 'C_Polarized' },
  capacitor_small: { library: 'Device', symbol: 'C_Small' },
  inductor: { library: 'Device', symbol: 'L' },
  led: { library: 'Device', symbol: 'LED' },
  diode: { library: 'Device', symbol: 'D' },
  diode_schottky: { library: 'Device', symbol: 'D_Schottky' },
  diode_zener: { library: 'Device', symbol: 'D_Zener' },
  transistor_npn: { library: 'Transistor_BJT', symbol: 'Q_NPN_BCE' },
  transistor_pnp: { library: 'Transistor_BJT', symbol: 'Q_PNP_BCE' },
  mosfet_n: { library: 'Transistor_FET', symbol: 'Q_NMOS_GDS' },
  mosfet_p: { library: 'Transistor_FET', symbol: 'Q_PMOS_GDS' },
  opamp: { library: 'Amplifier_Operational', symbol: 'LM358' },
  opamp_single: { library: 'Amplifier_Operational', symbol: 'TLV9001IDCK' },
  regulator_78xx: { library: 'Regulator_Linear', symbol: 'L7805' },
  regulator_ldo: { library: 'Regulator_Linear', symbol: 'AMS1117-3.3' },
  regulator_lm317: { library: 'Regulator_Linear', symbol: 'LM317_TO-220' },
  connector_1pin: { library: 'Connector_Generic', symbol: 'Conn_01x01' },
  connector_2pin: { library: 'Connector_Generic', symbol: 'Conn_01x02' },
  connector_3pin: { library: 'Connector_Generic', symbol: 'Conn_01x03' },
  connector_4pin: { library: 'Connector_Generic', symbol: 'Conn_01x04' },
  connector_5pin: { library: 'Connector_Generic', symbol: 'Conn_01x05' },
  connector_6pin: { library: 'Connector_Generic', symbol: 'Conn_01x06' },
  connector_8pin: { library: 'Connector_Generic', symbol: 'Conn_01x08' },
  connector_10pin: { library: 'Connector_Generic', symbol: 'Conn_01x10' },
  crystal: { library: 'Device', symbol: 'Crystal' },
  fuse: { library: 'Device', symbol: 'Fuse' },
  button: { library: 'Switch', symbol: 'SW_Push' },
  switch_spst: { library: 'Switch', symbol: 'SW_SPST' },
  switch_spdt: { library: 'Switch', symbol: 'SW_SPDT' },
};

/**
 * Standard pin positions for common symbol types
 */
export const STANDARD_PIN_POSITIONS: Record<string, Record<string, { x: number; y: number; rotation: number }>> = {
  resistor: {
    '1': { x: -3.81, y: 0, rotation: 0 },
    '2': { x: 3.81, y: 0, rotation: 180 },
  },
  capacitor: {
    '1': { x: 0, y: 2.54, rotation: 270 },
    '2': { x: 0, y: -2.54, rotation: 90 },
  },
  led: {
    'A': { x: 0, y: 2.54, rotation: 270 },
    'K': { x: 0, y: -2.54, rotation: 90 },
  },
  diode: {
    'A': { x: -3.81, y: 0, rotation: 0 },
    'K': { x: 3.81, y: 0, rotation: 180 },
  },
  transistor_npn: {
    'B': { x: -2.54, y: 0, rotation: 0 },
    'C': { x: 2.54, y: 2.54, rotation: 270 },
    'E': { x: 2.54, y: -2.54, rotation: 90 },
  },
  regulator_3pin: {
    'IN': { x: -7.62, y: 0, rotation: 0 },
    'OUT': { x: 7.62, y: 0, rotation: 180 },
    'GND': { x: 0, y: -5.08, rotation: 90 },
  },
};

// ============================================================================
// Symbol Creation
// ============================================================================

/**
 * Create a symbol definition from pin list
 */
export function createSymbolDefinition(
  name: string,
  pins: PinDefinition[],
  options?: {
    description?: string;
    footprint?: string;
    referencePrefix?: string;
    properties?: Record<string, string>;
  }
): SymbolDefinition {
  // Calculate symbol size based on pin count
  const pinCount = pins.length;
  if (!pinCount || new Set(pins.map(p => String(p.number))).size !== pinCount) throw new Error('Symbol requires unique pin numbers');
  const height = Math.max(10.16, pinCount * 2.54 + 5.08);
  const width = 15.24;

  // Auto-position pins if not specified
  const positionedPins = autoPositionPins(pins, { width, height });

  return {
    id: generateUUID(),
    name,
    description: options?.description,
    pins: positionedPins,
    footprint: options?.footprint,
    referencePrefix: options?.referencePrefix || 'U',
    properties: options?.properties,
    size: { width, height },
  };
}

/**
 * Auto-position pins on a rectangular symbol
 */
export function autoPositionPins(
  pins: PinDefinition[],
  size: { width: number; height: number }
): PinDefinition[] {
  const positionedPins: PinDefinition[] = [];

  // Separate pins by type for placement
  const inputPins = pins.filter((p) => isInputPin(p.type));
  const outputPins = pins.filter((p) => isOutputPin(p.type));
  const powerInPins = pins.filter((p) => p.type === 'power_in');
  const powerOutPins = pins.filter((p) => p.type === 'power_out');
  const passivePins = pins.filter((p) => p.type === 'passive');
  const otherPins = pins.filter(
    (p) =>
      !isInputPin(p.type) &&
      !isOutputPin(p.type) &&
      p.type !== 'power_in' &&
      p.type !== 'power_out' &&
      p.type !== 'passive'
  );

  const halfWidth = size.width / 2;
  const halfHeight = size.height / 2;
  const pinSpacing = 2.54;
  const pinLength = 2.54;

  // Position input pins on the left
  let leftY = halfHeight - pinSpacing;
  for (const pin of inputPins) {
    if (pin.position) {
      positionedPins.push(pin);
    } else {
      positionedPins.push({
        ...pin,
        position: { x: -halfWidth - pinLength, y: leftY },
        rotation: 0,
      });
      leftY -= pinSpacing;
    }
  }

  // Add other non-output pins to left side
  for (const pin of [...otherPins, ...passivePins]) {
    if (pin.position) {
      positionedPins.push(pin);
    } else {
      positionedPins.push({
        ...pin,
        position: { x: -halfWidth - pinLength, y: leftY },
        rotation: 0,
      });
      leftY -= pinSpacing;
    }
  }

  // Position output pins on the right
  let rightY = halfHeight - pinSpacing;
  for (const pin of outputPins) {
    if (pin.position) {
      positionedPins.push(pin);
    } else {
      positionedPins.push({
        ...pin,
        position: { x: halfWidth + pinLength, y: rightY },
        rotation: 180,
      });
      rightY -= pinSpacing;
    }
  }

  // Position power pins on top (VCC) and bottom (GND)
  let topX = -halfWidth + pinSpacing;
  for (const pin of powerInPins) {
    if (pin.position) {
      positionedPins.push(pin);
    } else {
      const isGround = pin.name.toLowerCase().includes('gnd') ||
                       pin.name.toLowerCase().includes('vss') ||
                       pin.name.toLowerCase().includes('vee');
      if (isGround) {
        positionedPins.push({
          ...pin,
          position: { x: topX, y: -halfHeight - pinLength },
          rotation: 90,
        });
      } else {
        positionedPins.push({
          ...pin,
          position: { x: topX, y: halfHeight + pinLength },
          rotation: 270,
        });
      }
      topX += pinSpacing;
    }
  }

  // Power out pins
  for (const pin of powerOutPins) {
    if (pin.position) {
      positionedPins.push(pin);
    } else {
      positionedPins.push({
        ...pin,
        position: { x: halfWidth + pinLength, y: rightY },
        rotation: 180,
      });
      rightY -= pinSpacing;
    }
  }

  return positionedPins;
}

/**
 * Check if pin type is an input type
 */
function isInputPin(type: PinElectricalType): boolean {
  return type === 'input' || type === 'clock' as PinElectricalType;
}

/**
 * Check if pin type is an output type
 */
function isOutputPin(type: PinElectricalType): boolean {
  return type === 'output' || type === 'tri_state' || type === 'open_collector' || type === 'open_emitter';
}

// ============================================================================
// Symbol Graphics Generation
// ============================================================================

/**
 * Generate KiCad lib_symbols S-expression for a custom symbol
 */
export function generateLibSymbol(symbol: SymbolDefinition): string {
  const lines: string[] = [];
  const halfWidth = (symbol.size?.width || 15.24) / 2;
  const halfHeight = (symbol.size?.height || 10.16) / 2;

  // Symbol header
  lines.push(`    (symbol "${escapeKicadString(symbol.name)}" (pin_names (offset 1.016)) (in_bom yes) (on_board yes)`);

  // Symbol properties
  lines.push(`      (property "Reference" "${symbol.referencePrefix || 'U'}" (at 0 ${halfHeight + 2.54} 0)`);
  lines.push('        (effects (font (size 1.27 1.27)))');
  lines.push('      )');

  lines.push(`      (property "Value" "${escapeKicadString(symbol.name)}" (at 0 ${-halfHeight - 2.54} 0)`);
  lines.push('        (effects (font (size 1.27 1.27)))');
  lines.push('      )');

  if (symbol.footprint) {
    lines.push(`      (property "Footprint" "${escapeKicadString(symbol.footprint)}" (at 0 0 0)`);
    lines.push('        (effects (font (size 1.27 1.27)) hide)');
    lines.push('      )');
  }

  lines.push('      (property "Datasheet" "" (at 0 0 0)');
  lines.push('        (effects (font (size 1.27 1.27)) hide)');
  lines.push('      )');

  if (symbol.description) {
    lines.push(`      (property "Description" "${escapeKicadString(symbol.description)}" (at 0 0 0)`);
    lines.push('        (effects (font (size 1.27 1.27)) hide)');
    lines.push('      )');
  }

  // Add any custom properties
  if (symbol.properties) {
    for (const [key, value] of Object.entries(symbol.properties)) {
      lines.push(`      (property "${escapeKicadString(key)}" "${escapeKicadString(value)}" (at 0 0 0)`);
      lines.push('        (effects (font (size 1.27 1.27)) hide)');
      lines.push('      )');
    }
  }

  // Symbol graphics (unit 1)
  lines.push(`      (symbol "${escapeKicadString(symbol.name)}_1_1"`);

  // Rectangle body
  lines.push(`        (rectangle (start ${-halfWidth} ${halfHeight}) (end ${halfWidth} ${-halfHeight})`);
  lines.push('          (stroke (width 0.254) (type default))');
  lines.push('          (fill (type background))');
  lines.push('        )');

  // Pins
  for (const pin of symbol.pins) {
    const pinLine = generatePinDefinition(pin);
    lines.push(pinLine);
  }

  lines.push('      )');
  lines.push('    )');

  return lines.join('\n');
}

/**
 * Generate KiCad pin definition S-expression
 */
function generatePinDefinition(pin: PinDefinition): string {
  const x = pin.position?.x || 0;
  const y = pin.position?.y || 0;
  const rotation = pin.rotation || 0;
  const length = pin.length || 2.54;

  // Map pin type to KiCad type
  const kicadType = mapPinType(pin.type);

  // Map pin style
  const styleStr = ` ${pin.style || 'line'}`;

  // Hide options
  const hideName = pin.hideName ? ' hide' : '';
  const hideNumber = pin.hideNumber ? ' hide' : '';

  const lines = [
    `        (pin ${kicadType}${styleStr} (at ${x.toFixed(2)} ${y.toFixed(2)} ${rotation})`,
    `          (length ${length})`,
    `          (name "${escapeKicadString(pin.name)}" (effects (font (size 1.27 1.27))${hideName}))`,
    `          (number "${String(pin.number)}" (effects (font (size 1.27 1.27))${hideNumber}))`,
    '        )',
  ];

  return lines.join('\n');
}

/**
 * Map our pin type to KiCad pin type
 */
function mapPinType(type: PinElectricalType): string {
  const typeMap: Record<PinElectricalType, string> = {
    input: 'input',
    output: 'output',
    bidirectional: 'bidirectional',
    tri_state: 'tri_state',
    passive: 'passive',
    free: 'free',
    unspecified: 'unspecified',
    power_in: 'power_in',
    power_out: 'power_out',
    open_collector: 'open_collector',
    open_emitter: 'open_emitter',
    no_connect: 'no_connect',
  };

  return typeMap[type] || 'unspecified';
}

// ============================================================================
// Component Instance Creation
// ============================================================================

/**
 * Create a component instance from a library symbol
 */
export function createComponentFromLibrary(
  reference: string,
  libraryRef: LibrarySymbolReference | string,
  value: string,
  options?: {
    footprint?: string;
    position?: { x: number; y: number };
    rotation?: number;
    mirror?: boolean;
    properties?: Record<string, string>;
  }
): Omit<ComponentInstance, 'id'> {
  // Handle string shortcut (e.g., "resistor" -> library reference)
  const symbol = typeof libraryRef === 'string'
    ? STANDARD_LIBRARY_SYMBOLS[libraryRef] || { library: 'Device', symbol: libraryRef }
    : libraryRef;

  const definition = loadLibrarySymbol(symbol);

  return {
    reference,
    symbol,
    value,
    footprint: options?.footprint || definition.footprint,
    position: options?.position,
    rotation: options?.rotation,
    mirror: options?.mirror,
    properties: options?.properties,
  };
}

/**
 * Create a component instance from a custom symbol
 */
export function createComponentFromCustomSymbol(
  reference: string,
  symbolName: string,
  value: string,
  options?: {
    footprint?: string;
    position?: { x: number; y: number };
    rotation?: number;
    mirror?: boolean;
    properties?: Record<string, string>;
  }
): Omit<ComponentInstance, 'id'> {
  return {
    reference,
    symbol: symbolName,
    value,
    footprint: options?.footprint,
    position: options?.position,
    rotation: options?.rotation,
    mirror: options?.mirror,
    properties: options?.properties,
  };
}

/**
 * Get reference prefix for a component type
 */
export function getReferencePrefix(componentType: string): string {
  const type = componentType.toLowerCase();

  // Check direct match
  if (DEFAULT_REFERENCE_PREFIXES[type]) {
    return DEFAULT_REFERENCE_PREFIXES[type];
  }

  // Check partial matches
  for (const [key, prefix] of Object.entries(DEFAULT_REFERENCE_PREFIXES)) {
    if (type.includes(key)) {
      return prefix;
    }
  }

  return DEFAULT_REFERENCE_PREFIXES.default;
}

/**
 * Infer component type from symbol name
 */
export function inferComponentType(symbolName: string): string {
  const name = symbolName.toLowerCase();

  if (name.includes('resistor') || name === 'r' || name.startsWith('r_')) {
    return 'resistor';
  }
  if (name.includes('capacitor') || name === 'c' || name.startsWith('c_')) {
    return 'capacitor';
  }
  if (name.includes('inductor') || name === 'l' || name.startsWith('l_')) {
    return 'inductor';
  }
  if (name.includes('led')) {
    return 'led';
  }
  if (name.includes('diode') || name === 'd' || name.startsWith('d_')) {
    return 'diode';
  }
  if (name.includes('transistor') || name.includes('npn') || name.includes('pnp')) {
    return 'transistor';
  }
  if (name.includes('mosfet') || name.includes('nmos') || name.includes('pmos')) {
    return 'mosfet';
  }
  if (name.includes('regulator') || name.includes('lm78') || name.includes('lm317')) {
    return 'regulator';
  }
  if (name.includes('opamp') || name.includes('lm358') || name.includes('tl08')) {
    return 'opamp';
  }
  if (name.includes('conn') || name.includes('connector')) {
    return 'connector';
  }
  if (name.includes('crystal') || name.includes('xtal')) {
    return 'crystal';
  }
  if (name.includes('fuse')) {
    return 'fuse';
  }
  if (name.includes('switch') || name.includes('sw_')) {
    return 'switch';
  }

  return 'ic';
}

// ============================================================================
// Pin Lookup
// ============================================================================

/**
 * Get pin definition by number or name from a symbol
 */
export function getPinFromSymbol(
  symbol: SymbolDefinition,
  pinRef: string | number
): PinDefinition | undefined {
  const pinStr = String(pinRef);

  // First try exact match on number
  let pin = symbol.pins.find((p) => String(p.number) === pinStr);
  if (pin) return pin;

  // Then try exact match on name
  pin = symbol.pins.find((p) => p.name === pinStr);
  if (pin) return pin;

  // Try case-insensitive name match
  pin = symbol.pins.find((p) => p.name.toLowerCase() === pinStr.toLowerCase());
  return pin;
}

/**
 * Get standard pins for a library symbol type
 */
export function getStandardPins(symbolType: string): Record<string, { x: number; y: number; rotation: number }> {
  return STANDARD_PIN_POSITIONS[symbolType] || {};
}

/**
 * Check if a symbol is a library reference or custom
 */
export function isLibrarySymbol(symbol: string | LibrarySymbolReference): symbol is LibrarySymbolReference {
  return typeof symbol === 'object' && 'library' in symbol && 'symbol' in symbol;
}

/**
 * Format library symbol as string (Library:Symbol)
 */
export function formatLibrarySymbol(symbol: LibrarySymbolReference): string {
  return `${symbol.library}:${symbol.symbol}`;
}
