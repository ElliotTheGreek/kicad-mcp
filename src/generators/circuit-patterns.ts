/**
 * Circuit Pattern Templates
 *
 * Pre-defined templates for common circuit patterns that can be
 * generated from natural language descriptions.
 */

export interface CircuitPattern {
  id: string;
  name: string;
  description: string;
  category: PatternCategory;
  keywords: string[];
  components: PatternComponent[];
  connections: PatternConnection[];
  parameters: PatternParameter[];
  calculateValues?: (params: Record<string, number>) => Record<string, string>;
}

export type PatternCategory =
  | 'power_supply'
  | 'led_driver'
  | 'voltage_regulator'
  | 'amplifier'
  | 'filter'
  | 'digital_interface'
  | 'protection'
  | 'oscillator'
  | 'sensor_interface';

export interface PatternComponent {
  id: string;
  type: string;
  symbol: string;
  value?: string;
  valueFromParam?: string;
  valueFormula?: string;
  footprint?: string;
  package?: string;
  required: boolean;
  description: string;
  position?: { x: number; y: number };
  rotation?: number;
}

export interface PatternConnection {
  from: { component: string; pin: string };
  to: { component: string; pin: string };
  netName?: string;
}

export interface PatternParameter {
  name: string;
  description: string;
  type: 'number' | 'string' | 'enum';
  unit?: string;
  default?: number | string;
  options?: string[];
  min?: number;
  max?: number;
}

// =============================================================================
// LED Driver Patterns
// =============================================================================

export const LED_DRIVER_RESISTOR: CircuitPattern = {
  id: 'led_driver_resistor',
  name: 'Simple LED with Resistor',
  description: 'Basic LED circuit with current-limiting resistor',
  category: 'led_driver',
  keywords: ['led', 'simple', 'resistor', 'indicator', 'basic'],
  parameters: [
    { name: 'supplyVoltage', description: 'Supply voltage', type: 'number', unit: 'V', default: 5 },
    { name: 'ledVf', description: 'LED forward voltage', type: 'number', unit: 'V', default: 2.0 },
    { name: 'ledCurrent', description: 'LED current', type: 'number', unit: 'mA', default: 20 },
    { name: 'ledColor', description: 'LED color', type: 'enum', options: ['red', 'green', 'blue', 'white', 'yellow'], default: 'red' },
  ],
  components: [
    { id: 'R1', type: 'resistor', symbol: 'Device:R', valueFromParam: 'resistorValue', required: true, description: 'Current limiting resistor' },
    { id: 'D1', type: 'led', symbol: 'Device:LED', value: 'LED', required: true, description: 'LED' },
  ],
  connections: [
    { from: { component: 'VCC', pin: '1' }, to: { component: 'R1', pin: '1' }, netName: 'VCC' },
    { from: { component: 'R1', pin: '2' }, to: { component: 'D1', pin: 'A' }, netName: 'LED_ANODE' },
    { from: { component: 'D1', pin: 'K' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
  ],
  calculateValues: (params) => {
    const vSupply = params.supplyVoltage || 5;
    const vLed = params.ledVf || 2.0;
    const iLed = (params.ledCurrent || 20) / 1000; // Convert mA to A
    const resistance = (vSupply - vLed) / iLed;
    // Round to nearest standard value
    const standardValues = [10, 22, 33, 47, 68, 100, 150, 220, 330, 470, 680, 1000, 1500, 2200, 3300, 4700];
    const nearest = standardValues.reduce((prev, curr) =>
      Math.abs(curr - resistance) < Math.abs(prev - resistance) ? curr : prev
    );
    return { resistorValue: `${nearest}` };
  },
};

export const LED_DRIVER_LM317: CircuitPattern = {
  id: 'led_driver_lm317',
  name: 'Constant Current LED Driver (LM317)',
  description: 'High-power LED driver using LM317 as constant current source',
  category: 'led_driver',
  keywords: ['led', 'constant current', 'lm317', 'high power', 'driver', '350ma', '700ma'],
  parameters: [
    { name: 'ledCurrent', description: 'LED current', type: 'number', unit: 'mA', default: 350, min: 10, max: 1500 },
    { name: 'inputVoltage', description: 'Input voltage', type: 'number', unit: 'V', default: 12 },
  ],
  components: [
    { id: 'U1', type: 'regulator', symbol: 'Regulator_Linear:LM317_TO-220', value: 'LM317', required: true, description: 'LM317 voltage regulator' },
    { id: 'R1', type: 'resistor', symbol: 'Device:R', valueFromParam: 'senseResistor', required: true, description: 'Current sense resistor' },
    { id: 'C1', type: 'capacitor', symbol: 'Device:C', value: '10uF', required: true, description: 'Input capacitor' },
    { id: 'D1', type: 'led', symbol: 'Device:LED', value: 'LED', required: true, description: 'High power LED' },
  ],
  connections: [
    { from: { component: 'VIN', pin: '1' }, to: { component: 'C1', pin: '1' }, netName: 'VIN' },
    { from: { component: 'C1', pin: '1' }, to: { component: 'U1', pin: 'VI' }, netName: 'VIN' },
    { from: { component: 'C1', pin: '2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
    // TI LM317 current regulator: OUT -> sense resistor -> ADJ/load -> ground.
    { from: { component: 'U1', pin: 'VO' }, to: { component: 'R1', pin: '1' }, netName: 'REG_OUT' },
    { from: { component: 'R1', pin: '2' }, to: { component: 'U1', pin: 'ADJ' }, netName: 'LED_ANODE' },
    { from: { component: 'R1', pin: '2' }, to: { component: 'D1', pin: 'A' }, netName: 'LED_ANODE' },
    { from: { component: 'D1', pin: 'K' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
  ],
  calculateValues: (params) => {
    const iLed = (params.ledCurrent || 350) / 1000; // mA to A
    // LM317 maintains 1.25V between OUT and ADJ
    const resistance = 1.25 / iLed;
    // Round to practical value
    const rounded = Math.round(resistance * 10) / 10;
    return { senseResistor: `${rounded}` };
  },
};

// =============================================================================
// Voltage Regulator Patterns
// =============================================================================

export const LINEAR_REGULATOR_78XX: CircuitPattern = {
  id: 'linear_regulator_78xx',
  name: 'Linear Voltage Regulator (78xx)',
  description: 'Fixed voltage linear regulator using 78xx series',
  category: 'voltage_regulator',
  keywords: ['regulator', 'linear', '7805', '7812', '7833', 'fixed', 'voltage'],
  parameters: [
    { name: 'outputVoltage', description: 'Output voltage', type: 'enum', options: ['5', '9', '12'], default: '5' },
    { name: 'inputVoltage', description: 'Input voltage', type: 'number', unit: 'V', default: 12 },
  ],
  components: [
    { id: 'U1', type: 'regulator', symbol: 'Regulator_Linear:L7805', valueFromParam: 'regulatorPart', required: true, description: 'Voltage regulator IC' },
    { id: 'C1', type: 'capacitor', symbol: 'Device:C', value: '100nF', required: true, description: 'Input capacitor' },
    { id: 'C2', type: 'capacitor', symbol: 'Device:C', value: '100nF', required: true, description: 'Output capacitor' },
    { id: 'C3', type: 'capacitor', symbol: 'Device:CP', value: '10uF', required: false, description: 'Bulk input capacitor' },
    { id: 'C4', type: 'capacitor', symbol: 'Device:CP', value: '10uF', required: false, description: 'Bulk output capacitor' },
  ],
  connections: [
    { from: { component: 'VIN', pin: '1' }, to: { component: 'C1', pin: '1' }, netName: 'VIN' },
    { from: { component: 'C1', pin: '1' }, to: { component: 'C3', pin: '1' }, netName: 'VIN' },
    { from: { component: 'C3', pin: '1' }, to: { component: 'U1', pin: 'IN' }, netName: 'VIN' },
    { from: { component: 'C1', pin: '2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
    { from: { component: 'C3', pin: '2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
    { from: { component: 'U1', pin: 'GND' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
    { from: { component: 'U1', pin: 'OUT' }, to: { component: 'C2', pin: '1' }, netName: 'VOUT' },
    { from: { component: 'C2', pin: '1' }, to: { component: 'C4', pin: '1' }, netName: 'VOUT' },
    { from: { component: 'C2', pin: '2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
    { from: { component: 'C4', pin: '2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
  ],
  calculateValues: (params) => {
    const voltage = params.outputVoltage || '5';
    const partMap: Record<string, string> = {
      '5': 'L7805',
      '9': 'L7809',
      '12': 'L7812',
    };
    return { regulatorPart: partMap[voltage] || 'L7805' };
  },
};

export const LDO_REGULATOR: CircuitPattern = {
  id: 'ldo_regulator',
  name: 'Low Dropout Regulator (LDO)',
  description: 'Low dropout voltage regulator for efficient power conversion',
  category: 'voltage_regulator',
  keywords: ['ldo', 'low dropout', 'regulator', 'efficient', 'ams1117', '3.3v'],
  parameters: [
    { name: 'outputVoltage', description: 'Output voltage', type: 'number', unit: 'V', default: 3.3 },
    { name: 'outputCurrent', description: 'Max output current', type: 'number', unit: 'mA', default: 800 },
  ],
  components: [
    { id: 'U1', type: 'regulator', symbol: 'Regulator_Linear:AMS1117-3.3', value: 'AMS1117-3.3', required: true, description: 'LDO regulator' },
    { id: 'C1', type: 'capacitor', symbol: 'Device:C', value: '10uF', required: true, description: 'Input capacitor' },
    { id: 'C2', type: 'capacitor', symbol: 'Device:C', value: '22uF', required: true, description: 'Output capacitor' },
  ],
  connections: [
    { from: { component: 'VIN', pin: '1' }, to: { component: 'C1', pin: '1' }, netName: 'VIN' },
    { from: { component: 'C1', pin: '1' }, to: { component: 'U1', pin: 'VI' }, netName: 'VIN' },
    { from: { component: 'C1', pin: '2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
    { from: { component: 'U1', pin: 'GND' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
    { from: { component: 'U1', pin: 'VO' }, to: { component: 'C2', pin: '1' }, netName: 'VOUT' },
    { from: { component: 'C2', pin: '2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
  ],
  calculateValues: () => ({}),
};

// =============================================================================
// Protection Circuits
// =============================================================================

export const REVERSE_POLARITY_PROTECTION: CircuitPattern = {
  id: 'reverse_polarity_diode',
  name: 'Reverse Polarity Protection (Diode)',
  description: 'Simple reverse polarity protection using a diode',
  category: 'protection',
  keywords: ['protection', 'reverse', 'polarity', 'diode'],
  parameters: [
    { name: 'maxCurrent', description: 'Maximum current', type: 'number', unit: 'A', default: 1 },
  ],
  components: [
    { id: 'D1', type: 'diode', symbol: 'Device:D_Schottky', value: '1N5819', required: true, description: 'Schottky diode for low voltage drop' },
  ],
  connections: [
    { from: { component: 'VIN', pin: '1' }, to: { component: 'D1', pin: 'A' }, netName: 'VIN_RAW' },
    { from: { component: 'D1', pin: 'K' }, to: { component: 'VOUT', pin: '1' }, netName: 'VIN_PROTECTED' },
  ],
  calculateValues: () => ({}),
};

export const ESD_PROTECTION: CircuitPattern = {
  id: 'esd_protection',
  name: 'ESD Protection',
  description: 'Electrostatic discharge protection for signal lines',
  category: 'protection',
  keywords: ['esd', 'protection', 'tvs', 'transient'],
  parameters: [
    { name: 'signalVoltage', description: 'Signal voltage', type: 'number', unit: 'V', default: 3.3 },
  ],
  components: [
    { id: 'D1', type: 'tvs', symbol: 'Device:D_TVS', value: 'PESD5V0', required: true, description: 'TVS diode' },
    { id: 'R1', type: 'resistor', symbol: 'Device:R', value: '33', required: false, description: 'Series resistor' },
  ],
  connections: [
    { from: { component: 'SIG_IN', pin: '1' }, to: { component: 'R1', pin: '1' }, netName: 'SIG_IN' },
    { from: { component: 'R1', pin: '2' }, to: { component: 'D1', pin: 'A1' }, netName: 'SIG_PROTECTED' },
    { from: { component: 'D1', pin: 'A2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
  ],
  calculateValues: () => ({}),
};

// =============================================================================
// Filter Circuits
// =============================================================================

export const RC_LOW_PASS_FILTER: CircuitPattern = {
  id: 'rc_low_pass',
  name: 'RC Low Pass Filter',
  description: 'Simple first-order low pass filter',
  category: 'filter',
  keywords: ['filter', 'low pass', 'rc', 'noise'],
  parameters: [
    { name: 'cutoffFrequency', description: 'Cutoff frequency', type: 'number', unit: 'Hz', default: 1000 },
  ],
  components: [
    { id: 'R1', type: 'resistor', symbol: 'Device:R', valueFromParam: 'resistorValue', required: true, description: 'Filter resistor' },
    { id: 'C1', type: 'capacitor', symbol: 'Device:C', valueFromParam: 'capacitorValue', required: true, description: 'Filter capacitor' },
  ],
  connections: [
    { from: { component: 'IN', pin: '1' }, to: { component: 'R1', pin: '1' }, netName: 'IN' },
    { from: { component: 'R1', pin: '2' }, to: { component: 'C1', pin: '1' }, netName: 'OUT' },
    { from: { component: 'C1', pin: '2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
  ],
  calculateValues: (params) => {
    const fc = params.cutoffFrequency || 1000;
    // Use R = 10k as standard, calculate C
    const R = 10000;
    const C = 1 / (2 * Math.PI * fc * R);
    // Format capacitor value
    let capValue: string;
    if (C >= 1e-6) {
      capValue = `${(C * 1e6).toFixed(1)}uF`;
    } else if (C >= 1e-9) {
      capValue = `${(C * 1e9).toFixed(0)}nF`;
    } else {
      capValue = `${(C * 1e12).toFixed(0)}pF`;
    }
    return { resistorValue: '10k', capacitorValue: capValue };
  },
};

export const DECOUPLING_CAPACITOR: CircuitPattern = {
  id: 'decoupling',
  name: 'Decoupling Capacitors',
  description: 'Standard decoupling capacitor arrangement for ICs',
  category: 'filter',
  keywords: ['decoupling', 'bypass', 'capacitor', 'noise', 'ic'],
  parameters: [
    { name: 'voltage', description: 'Supply voltage', type: 'number', unit: 'V', default: 3.3 },
  ],
  components: [
    { id: 'C1', type: 'capacitor', symbol: 'Device:C', value: '100nF', required: true, description: 'High frequency decoupling' },
    { id: 'C2', type: 'capacitor', symbol: 'Device:CP', value: '10uF', required: true, description: 'Bulk decoupling' },
  ],
  connections: [
    { from: { component: 'VCC', pin: '1' }, to: { component: 'C1', pin: '1' }, netName: 'VCC' },
    { from: { component: 'C1', pin: '1' }, to: { component: 'C2', pin: '1' }, netName: 'VCC' },
    { from: { component: 'C1', pin: '2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
    { from: { component: 'C2', pin: '2' }, to: { component: 'GND', pin: '1' }, netName: 'GND' },
  ],
  calculateValues: () => ({}),
};

// =============================================================================
// Digital Interface Patterns
// =============================================================================

export const PULL_UP_RESISTOR: CircuitPattern = {
  id: 'pull_up',
  name: 'Pull-up Resistor',
  description: 'Pull-up resistor for digital signals (I2C, buttons, etc.)',
  category: 'digital_interface',
  keywords: ['pull-up', 'pullup', 'resistor', 'i2c', 'button', 'digital'],
  parameters: [
    { name: 'voltage', description: 'Logic voltage', type: 'number', unit: 'V', default: 3.3 },
    { name: 'application', description: 'Application type', type: 'enum', options: ['i2c', 'button', 'general'], default: 'general' },
  ],
  components: [
    { id: 'R1', type: 'resistor', symbol: 'Device:R', valueFromParam: 'pullupValue', required: true, description: 'Pull-up resistor' },
  ],
  connections: [
    { from: { component: 'VCC', pin: '1' }, to: { component: 'R1', pin: '1' }, netName: 'VCC' },
    { from: { component: 'R1', pin: '2' }, to: { component: 'SIG', pin: '1' }, netName: 'SIGNAL' },
  ],
  calculateValues: (params) => {
    const app = params.application || 'general';
    const values: Record<string, string> = {
      'i2c': '4.7k',
      'button': '10k',
      'general': '10k',
    };
    return { pullupValue: values[app] || '10k' };
  },
};

export const LEVEL_SHIFTER: CircuitPattern = {
  id: 'level_shifter',
  name: 'Bidirectional Level Shifter',
  description: 'Bidirectional level shifter using BSS138 MOSFET',
  category: 'digital_interface',
  keywords: ['level shifter', 'voltage translator', 'bss138', '3.3v', '5v', 'i2c'],
  parameters: [
    { name: 'lowVoltage', description: 'Low side voltage', type: 'number', unit: 'V', default: 3.3 },
    { name: 'highVoltage', description: 'High side voltage', type: 'number', unit: 'V', default: 5 },
  ],
  components: [
    { id: 'Q1', type: 'mosfet', symbol: 'Transistor_FET:BSS138', value: 'BSS138', required: true, description: 'N-channel MOSFET' },
    { id: 'R1', type: 'resistor', symbol: 'Device:R', value: '10k', required: true, description: 'Low side pull-up' },
    { id: 'R2', type: 'resistor', symbol: 'Device:R', value: '10k', required: true, description: 'High side pull-up' },
  ],
  connections: [
    { from: { component: 'VCC_LOW', pin: '1' }, to: { component: 'R1', pin: '1' }, netName: 'VCC_LOW' },
    { from: { component: 'R1', pin: '2' }, to: { component: 'Q1', pin: 'S' }, netName: 'SIG_LOW' },
    // Nexperia AN10441: gate stays at the lower supply, not the signal/source.
    { from: { component: 'VCC_LOW', pin: '1' }, to: { component: 'Q1', pin: 'G' }, netName: 'VCC_LOW' },
    { from: { component: 'VCC_HIGH', pin: '1' }, to: { component: 'R2', pin: '1' }, netName: 'VCC_HIGH' },
    { from: { component: 'R2', pin: '2' }, to: { component: 'Q1', pin: 'D' }, netName: 'SIG_HIGH' },
  ],
  calculateValues: () => ({}),
};

// =============================================================================
// Pattern Registry
// =============================================================================

export const CIRCUIT_PATTERNS: CircuitPattern[] = [
  LED_DRIVER_RESISTOR,
  LED_DRIVER_LM317,
  LINEAR_REGULATOR_78XX,
  LDO_REGULATOR,
  REVERSE_POLARITY_PROTECTION,
  ESD_PROTECTION,
  RC_LOW_PASS_FILTER,
  DECOUPLING_CAPACITOR,
  PULL_UP_RESISTOR,
  LEVEL_SHIFTER,
];

/**
 * Find matching patterns for a description
 */
export function findMatchingPatterns(description: string): Array<{ pattern: CircuitPattern; score: number }> {
  const descLower = description.toLowerCase();
  const results: Array<{ pattern: CircuitPattern; score: number }> = [];

  for (const pattern of CIRCUIT_PATTERNS) {
    let score = 0;

    // Check keywords
    for (const keyword of pattern.keywords) {
      if (descLower.includes(keyword.toLowerCase())) {
        score += 10;
      }
    }

    // Check name match
    if (descLower.includes(pattern.name.toLowerCase())) {
      score += 20;
    }

    // Check category match
    if (descLower.includes(pattern.category.replace('_', ' '))) {
      score += 5;
    }

    if (score > 0) {
      results.push({ pattern, score });
    }
  }

  // Sort by score descending
  results.sort((a, b) => b.score - a.score);

  return results;
}

/**
 * Get pattern by ID
 */
export function getPatternById(id: string): CircuitPattern | undefined {
  return CIRCUIT_PATTERNS.find(p => p.id === id);
}

/**
 * List all available patterns
 */
export function listPatterns(): Array<{ id: string; name: string; category: string; description: string }> {
  return CIRCUIT_PATTERNS.map(p => ({
    id: p.id,
    name: p.name,
    category: p.category,
    description: p.description,
  }));
}
