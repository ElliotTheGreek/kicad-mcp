/**
 * Natural Language Circuit Description Parser
 *
 * Parses natural language descriptions of circuits and extracts:
 * - Component requirements
 * - Electrical specifications
 * - Circuit topology hints
 * - Matching patterns
 */

import { findMatchingPatterns, CircuitPattern } from '../generators/circuit-patterns.js';
import { logger } from '../utils/logger.js';

export interface ParsedCircuit {
  description: string;
  confidence: number;
  detectedPurpose: string;
  components: DetectedComponent[];
  specifications: DetectedSpecs;
  matchingPatterns: Array<{ pattern: CircuitPattern; score: number }>;
  suggestedPattern?: CircuitPattern;
  parameterValues: Record<string, number | string>;
  warnings: string[];
}

export interface DetectedComponent {
  type: ComponentType;
  value?: string;
  quantity: number;
  rawText: string;
  confidence: number;
}

export type ComponentType =
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'led'
  | 'diode'
  | 'transistor'
  | 'mosfet'
  | 'regulator'
  | 'opamp'
  | 'mcu'
  | 'connector'
  | 'switch'
  | 'crystal'
  | 'unknown';

export interface DetectedSpecs {
  inputVoltage?: number;
  outputVoltage?: number;
  current?: number;
  frequency?: number;
  power?: number;
}

// Regex patterns for extracting information
const PATTERNS = {
  // Voltage patterns: "5V", "3.3 V", "12 volts", "5-volt"
  voltage: /(\d+(?:\.\d+)?)\s*(?:v(?:olts?)?|V)/gi,

  // Current patterns: "20mA", "350 mA", "1A", "500 milliamps"
  current: /(\d+(?:\.\d+)?)\s*(?:(m|u|µ)?a(?:mps?)?|A)/gi,

  // Resistance patterns: "100 ohms", "4.7k", "10kΩ", "1M"
  resistance: /(\d+(?:\.\d+)?)\s*(?:(k|K|m|M)?(?:Ω|ohms?)?|[kKmM])/gi,

  // Capacitance patterns: "100nF", "10uF", "100pF"
  capacitance: /(\d+(?:\.\d+)?)\s*(?:(p|n|u|µ|m)?f(?:arads?)?)/gi,

  // Frequency patterns: "1kHz", "16MHz", "32.768 kHz"
  frequency: /(\d+(?:\.\d+)?)\s*(?:(k|K|m|M|g|G)?hz)/gi,

  // Component counts: "3 LEDs", "two resistors", "a capacitor"
  quantity: /(?:(\d+)|a|an|one|two|three|four|five|six)\s+/gi,

  // Color: "red LED", "blue LED", "green"
  color: /\b(red|green|blue|yellow|white|orange|amber|rgb)\b/gi,
};

// Component type detection patterns
const COMPONENT_PATTERNS: Array<{ pattern: RegExp; type: ComponentType }> = [
  { pattern: /\b(?:led|light[\s-]?emitting[\s-]?diode)s?\b/i, type: 'led' },
  { pattern: /\b(?:resistor|res|r\d+)s?\b/i, type: 'resistor' },
  { pattern: /\b(?:capacitor|cap|c\d+)s?\b/i, type: 'capacitor' },
  { pattern: /\b(?:inductor|coil|l\d+)s?\b/i, type: 'inductor' },
  { pattern: /\b(?:diode|d\d+|rectifier)s?\b/i, type: 'diode' },
  { pattern: /\b(?:transistor|bjt|npn|pnp)s?\b/i, type: 'transistor' },
  { pattern: /\b(?:mosfet|fet|nmos|pmos)s?\b/i, type: 'mosfet' },
  { pattern: /\b(?:regulator|vreg|ldo|7805|78\d\d|lm317|ams1117)s?\b/i, type: 'regulator' },
  { pattern: /\b(?:op[\s-]?amp|opamp|operational[\s-]?amplifier|lm358|lm324)s?\b/i, type: 'opamp' },
  { pattern: /\b(?:mcu|microcontroller|arduino|stm32|esp32|atmega|pic)s?\b/i, type: 'mcu' },
  { pattern: /\b(?:connector|header|pin[\s-]?header|usb|barrel[\s-]?jack)s?\b/i, type: 'connector' },
  { pattern: /\b(?:switch|button|push[\s-]?button|toggle)(?:es)?\b/i, type: 'switch' },
  { pattern: /\b(?:crystal|xtal|oscillator)s?\b/i, type: 'crystal' },
];

// Purpose detection patterns
const PURPOSE_PATTERNS: Array<{ pattern: RegExp; purpose: string }> = [
  { pattern: /\b(?:led[\s-]?driver|drive[\s-]?(?:an?\s+)?led|led[\s-]?circuit)\b/i, purpose: 'led_driver' },
  { pattern: /\b(?:power[\s-]?supply|voltage[\s-]?regulator|regulate[\s-]?voltage)\b/i, purpose: 'power_supply' },
  { pattern: /\b(?:constant[\s-]?current)\b/i, purpose: 'constant_current' },
  { pattern: /\b(?:filter|low[\s-]?pass|high[\s-]?pass|band[\s-]?pass)\b/i, purpose: 'filter' },
  { pattern: /\b(?:amplifier|amplify|gain)\b/i, purpose: 'amplifier' },
  { pattern: /\b(?:protection|protect|reverse[\s-]?polarity|esd)\b/i, purpose: 'protection' },
  { pattern: /\b(?:level[\s-]?shift|voltage[\s-]?translat)\b/i, purpose: 'level_shifter' },
  { pattern: /\b(?:oscillator|clock|timer|555)\b/i, purpose: 'oscillator' },
  { pattern: /\b(?:sensor|temperature|humidity|pressure|accelerometer)\b/i, purpose: 'sensor_interface' },
  { pattern: /\b(?:i2c|spi|uart|serial|communication)\b/i, purpose: 'digital_interface' },
];

/**
 * Parse a natural language circuit description
 */
export function parseCircuitDescription(description: string): ParsedCircuit {
  logger.info('Parsing circuit description', { description });

  const result: ParsedCircuit = {
    description,
    confidence: 0,
    detectedPurpose: 'unknown',
    components: [],
    specifications: {},
    matchingPatterns: [],
    parameterValues: {},
    warnings: [],
  };

  // Extract specifications
  result.specifications = extractSpecifications(description);

  // Detect components
  result.components = detectComponents(description);

  // Detect purpose
  result.detectedPurpose = detectPurpose(description);

  // Find matching patterns
  result.matchingPatterns = findMatchingPatterns(description);

  // Select best pattern
  if (result.matchingPatterns.length > 0) {
    result.suggestedPattern = result.matchingPatterns[0].pattern;
    result.confidence = Math.min(result.matchingPatterns[0].score / 50, 1);

    // Extract parameter values for the pattern
    result.parameterValues = extractParameterValues(description, result.suggestedPattern, result.specifications);
  }

  // Add warnings
  if (result.matchingPatterns.length === 0) {
    result.warnings.push('No matching circuit patterns found. Consider using a template or providing more details.');
  }

  if (!result.specifications.inputVoltage && !result.specifications.outputVoltage) {
    result.warnings.push('No voltage specifications detected. Please specify input/output voltage.');
  }

  logger.info('Circuit parsing complete', {
    purpose: result.detectedPurpose,
    patternCount: result.matchingPatterns.length,
    confidence: result.confidence,
  });

  return result;
}

/**
 * Extract electrical specifications from description
 */
function extractSpecifications(description: string): DetectedSpecs {
  const specs: DetectedSpecs = {};

  // Extract voltages
  const voltages: number[] = [];
  const voltageMatches = description.matchAll(PATTERNS.voltage);
  for (const match of voltageMatches) {
    voltages.push(parseFloat(match[1]));
  }

  // Heuristic: larger voltage is input, smaller is output (for regulators)
  if (voltages.length >= 2) {
    voltages.sort((a, b) => b - a);
    specs.inputVoltage = voltages[0];
    specs.outputVoltage = voltages[1];
  } else if (voltages.length === 1) {
    // Check context
    if (description.toLowerCase().includes('input')) {
      specs.inputVoltage = voltages[0];
    } else if (description.toLowerCase().includes('output')) {
      specs.outputVoltage = voltages[0];
    } else {
      // Default to input voltage
      specs.inputVoltage = voltages[0];
    }
  }

  // Extract current
  const currentMatches = description.matchAll(PATTERNS.current);
  for (const match of currentMatches) {
    let value = parseFloat(match[1]);
    const prefix = match[2]?.toLowerCase();
    if (prefix === 'm') value *= 0.001;
    else if (prefix === 'u' || prefix === 'µ') value *= 0.000001;
    specs.current = value;
    break; // Take first match
  }

  // Extract frequency
  const freqMatches = description.matchAll(PATTERNS.frequency);
  for (const match of freqMatches) {
    let value = parseFloat(match[1]);
    const prefix = match[2]?.toLowerCase();
    if (prefix === 'k') value *= 1000;
    else if (prefix === 'm') value *= 1000000;
    else if (prefix === 'g') value *= 1000000000;
    specs.frequency = value;
    break;
  }

  return specs;
}

/**
 * Detect components mentioned in description
 */
function detectComponents(description: string): DetectedComponent[] {
  const components: DetectedComponent[] = [];

  for (const { pattern, type } of COMPONENT_PATTERNS) {
    const matches = description.matchAll(new RegExp(pattern.source, 'gi'));

    for (const match of matches) {
      // Try to find quantity before the component
      const beforeText = description.slice(0, match.index);
      const quantityMatch = beforeText.match(/(?:(\d+)|one|two|three|four|five|six)\s*$/i);

      let quantity = 1;
      if (quantityMatch) {
        const qText = quantityMatch[1] || quantityMatch[0];
        const wordToNum: Record<string, number> = {
          'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6
        };
        quantity = wordToNum[qText.toLowerCase()] || parseInt(qText, 10) || 1;
      }

      // Try to extract value
      let value: string | undefined;
      const afterText = description.slice((match.index || 0) + match[0].length, (match.index || 0) + match[0].length + 20);

      if (type === 'resistor') {
        const resMatch = afterText.match(/(\d+(?:\.\d+)?)\s*(?:(k|K|m|M)?(?:Ω|ohms?)?|[kKmM])/);
        if (resMatch) {
          value = resMatch[0].trim();
        }
      } else if (type === 'capacitor') {
        const capMatch = afterText.match(/(\d+(?:\.\d+)?)\s*(?:(p|n|u|µ|m)?f)/i);
        if (capMatch) {
          value = capMatch[0].trim();
        }
      }

      components.push({
        type,
        value,
        quantity,
        rawText: match[0],
        confidence: 0.8,
      });
    }
  }

  return components;
}

/**
 * Detect the primary purpose of the circuit
 */
function detectPurpose(description: string): string {
  for (const { pattern, purpose } of PURPOSE_PATTERNS) {
    if (pattern.test(description)) {
      return purpose;
    }
  }
  return 'unknown';
}

/**
 * Extract parameter values for a specific pattern
 */
function extractParameterValues(
  description: string,
  pattern: CircuitPattern,
  specs: DetectedSpecs
): Record<string, number | string> {
  const values: Record<string, number | string> = {};

  for (const param of pattern.parameters) {
    // Check specs first
    if (param.name === 'inputVoltage' && specs.inputVoltage) {
      values[param.name] = specs.inputVoltage;
    } else if (param.name === 'outputVoltage' && specs.outputVoltage) {
      values[param.name] = specs.outputVoltage;
    } else if (param.name === 'supplyVoltage' && (specs.inputVoltage || specs.outputVoltage)) {
      values[param.name] = specs.inputVoltage || specs.outputVoltage!;
    } else if ((param.name === 'ledCurrent' || param.name === 'maxCurrent') && specs.current) {
      // Convert to mA if the param expects mA
      if (param.unit === 'mA') {
        values[param.name] = specs.current * 1000;
      } else {
        values[param.name] = specs.current;
      }
    } else if (param.name === 'cutoffFrequency' && specs.frequency) {
      values[param.name] = specs.frequency;
    } else if (param.type === 'enum' && param.options) {
      // Try to find enum value in description
      for (const option of param.options) {
        if (description.toLowerCase().includes(option.toLowerCase())) {
          values[param.name] = option;
          break;
        }
      }
    }

    // Use default if not found
    if (values[param.name] === undefined && param.default !== undefined) {
      values[param.name] = param.default;
    }
  }

  return values;
}

/**
 * Get a human-readable summary of parsed circuit
 */
export function summarizeParsedCircuit(parsed: ParsedCircuit): string {
  const lines: string[] = [];

  lines.push(`**Purpose**: ${parsed.detectedPurpose.replace('_', ' ')}`);
  lines.push(`**Confidence**: ${(parsed.confidence * 100).toFixed(0)}%`);

  if (Object.keys(parsed.specifications).length > 0) {
    lines.push('\n**Detected Specifications:**');
    if (parsed.specifications.inputVoltage) {
      lines.push(`- Input voltage: ${parsed.specifications.inputVoltage}V`);
    }
    if (parsed.specifications.outputVoltage) {
      lines.push(`- Output voltage: ${parsed.specifications.outputVoltage}V`);
    }
    if (parsed.specifications.current) {
      lines.push(`- Current: ${parsed.specifications.current * 1000}mA`);
    }
  }

  if (parsed.components.length > 0) {
    lines.push('\n**Detected Components:**');
    for (const comp of parsed.components) {
      lines.push(`- ${comp.quantity}x ${comp.type}${comp.value ? ` (${comp.value})` : ''}`);
    }
  }

  if (parsed.suggestedPattern) {
    lines.push(`\n**Suggested Pattern**: ${parsed.suggestedPattern.name}`);
    lines.push(`${parsed.suggestedPattern.description}`);
  }

  if (parsed.warnings.length > 0) {
    lines.push('\n**Warnings:**');
    for (const warning of parsed.warnings) {
      lines.push(`- ${warning}`);
    }
  }

  return lines.join('\n');
}
