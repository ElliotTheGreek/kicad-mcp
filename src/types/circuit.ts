/**
 * Circuit description types for natural language processing
 */

export interface CircuitDescription {
  purpose: string;
  components: ComponentRequirement[];
  connections: ConnectionRequirement[];
  constraints?: CircuitConstraints;
  powerRails?: PowerRail[];
}

export interface ComponentRequirement {
  id: string;  // Temporary ID for reference
  type: ComponentType;
  value?: string;
  quantity: number;
  specifications?: ComponentSpecifications;
  preferredPart?: string;  // MPN if known
}

export type ComponentType =
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'diode'
  | 'led'
  | 'zener'
  | 'schottky'
  | 'transistor_npn'
  | 'transistor_pnp'
  | 'mosfet_n'
  | 'mosfet_p'
  | 'ic'
  | 'mcu'
  | 'connector'
  | 'crystal'
  | 'oscillator'
  | 'regulator_linear'
  | 'regulator_switching'
  | 'opamp'
  | 'comparator'
  | 'switch'
  | 'button'
  | 'relay'
  | 'fuse'
  | 'transformer'
  | 'sensor'
  | 'custom';

export interface ComponentSpecifications {
  // Electrical
  voltage?: ValueRange;
  current?: ValueRange;
  power?: ValueRange;
  resistance?: ValueRange;
  capacitance?: ValueRange;
  inductance?: ValueRange;
  frequency?: ValueRange;

  // Physical
  package?: string;
  temperature?: ValueRange;
  tolerance?: string;

  // Other
  pinCount?: number;
  features?: string[];
}

export interface ValueRange {
  min?: number;
  max?: number;
  typical?: number;
  unit: string;
}

export interface ConnectionRequirement {
  from: PinReference;
  to: PinReference;
  netName?: string;
  type?: ConnectionType;
  constraints?: ConnectionConstraints;
}

export interface PinReference {
  componentId: string;
  pin: string;
}

export type ConnectionType =
  | 'signal'
  | 'power'
  | 'ground'
  | 'differential_positive'
  | 'differential_negative'
  | 'high_speed'
  | 'analog'
  | 'clock';

export interface ConnectionConstraints {
  maxLength?: number;  // mm
  impedance?: number;  // ohms
  shielded?: boolean;
  matched?: string[];  // Other net names to match length with
}

export interface CircuitConstraints {
  voltage?: ValueRange;
  current?: ValueRange;
  power?: ValueRange;
  temperature?: ValueRange;
  size?: BoardSizeConstraint;
  layerCount?: number;
  costTarget?: CostTarget;
}

export interface BoardSizeConstraint {
  maxWidth?: number;   // mm
  maxHeight?: number;  // mm
  maxArea?: number;    // mm²
  shape?: 'rectangle' | 'square' | 'circle' | 'custom';
}

export interface CostTarget {
  maxBomCost?: number;
  maxPcbCost?: number;
  currency: string;
  quantity: number;
}

export interface PowerRail {
  name: string;
  voltage: number;
  tolerance?: number;  // percentage
  maxCurrent?: number;
  type: 'supply' | 'ground' | 'reference';
}

// Circuit patterns for common designs
export interface CircuitPattern {
  name: string;
  description: string;
  category: PatternCategory;
  components: ComponentTemplate[];
  connections: ConnectionTemplate[];
  parameters: PatternParameter[];
}

export type PatternCategory =
  | 'power_supply'
  | 'voltage_regulator'
  | 'led_driver'
  | 'motor_driver'
  | 'amplifier'
  | 'filter'
  | 'oscillator'
  | 'digital_interface'
  | 'sensor_interface'
  | 'protection'
  | 'connector';

export interface ComponentTemplate {
  id: string;
  type: ComponentType;
  valueExpression?: string;  // Expression using parameters
  required: boolean;
}

export interface ConnectionTemplate {
  from: string;  // "componentId.pin"
  to: string;
  netNameExpression?: string;
}

export interface PatternParameter {
  name: string;
  type: 'number' | 'string' | 'boolean' | 'enum';
  default?: string | number | boolean;
  required: boolean;
  description: string;
  unit?: string;
  options?: string[];  // For enum type
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
  };
}

// Natural language parsing results
export interface ParsedCircuitIntent {
  confidence: number;
  purpose: string;
  detectedComponents: DetectedComponent[];
  detectedConnections: DetectedConnection[];
  suggestedPatterns: SuggestedPattern[];
  ambiguities: Ambiguity[];
}

export interface DetectedComponent {
  rawText: string;
  type: ComponentType;
  value?: string;
  quantity: number;
  confidence: number;
}

export interface DetectedConnection {
  rawText: string;
  from: string;
  to: string;
  type?: ConnectionType;
  confidence: number;
}

export interface SuggestedPattern {
  pattern: CircuitPattern;
  matchScore: number;
  parameterValues: Record<string, string | number | boolean>;
}

export interface Ambiguity {
  type: 'component' | 'connection' | 'value' | 'purpose';
  description: string;
  options: string[];
  context: string;
}

// Adjustment command types
export interface AdjustmentCommand {
  type: AdjustmentType;
  targets: AdjustmentTarget[];
  parameters: Record<string, string | number | boolean>;
}

export type AdjustmentType =
  | 'move'
  | 'rotate'
  | 'flip'
  | 'align'
  | 'distribute'
  | 'space'
  | 'group'
  | 'swap'
  | 'reroute'
  | 'resize';

export interface AdjustmentTarget {
  type: 'component' | 'net' | 'trace' | 'zone' | 'group' | 'all';
  references?: string[];
  filter?: AdjustmentFilter;
}

export interface AdjustmentFilter {
  near?: string;  // Near component reference
  layer?: string;
  type?: string;
  value?: string;
}

export interface ParsedAdjustment {
  command: AdjustmentCommand;
  confidence: number;
  rawText: string;
  interpretation: string;
}
