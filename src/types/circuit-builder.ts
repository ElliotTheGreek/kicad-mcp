/**
 * Circuit Builder Type Definitions
 *
 * Types for the semantic circuit definition API that provides
 * programmatic control over schematic generation.
 */

// ============================================================================
// Pin Types
// ============================================================================

/**
 * Pin electrical type - defines how the pin behaves electrically
 */
export type PinElectricalType =
  | 'input'
  | 'output'
  | 'bidirectional'
  | 'tri_state'
  | 'passive'
  | 'free'
  | 'unspecified'
  | 'power_in'
  | 'power_out'
  | 'open_collector'
  | 'open_emitter'
  | 'no_connect';

/**
 * Pin graphical style
 */
export type PinStyle =
  | 'line'
  | 'inverted'
  | 'clock'
  | 'inverted_clock'
  | 'input_low'
  | 'clock_low'
  | 'output_low'
  | 'edge_clock_high'
  | 'non_logic';

/**
 * Pin definition for custom symbols
 */
export interface PinDefinition {
  /** Library unit containing this package pin (0 means common to all units). */
  unit?: number;
  /** Pin number (as shown on footprint) */
  number: string | number;
  /** Pin name (functional name) */
  name: string;
  /** Electrical type */
  type: PinElectricalType;
  /** Pin graphical style */
  style?: PinStyle;
  /** Position relative to symbol origin (in mm) */
  position?: { x: number; y: number };
  /** Pin length in mm (default 2.54) */
  length?: number;
  /** Rotation in degrees (0, 90, 180, 270) */
  rotation?: 0 | 90 | 180 | 270;
  /** Hide pin name */
  hideName?: boolean;
  /** Hide pin number */
  hideNumber?: boolean;
}

// ============================================================================
// Symbol Types
// ============================================================================

/**
 * Custom symbol definition
 */
export interface SymbolDefinition {
  /** Unique identifier for this symbol definition */
  id: string;
  /** Symbol name (e.g., "AS72651") */
  name: string;
  /** Optional description */
  description?: string;
  /** Pin definitions */
  pins: PinDefinition[];
  /** Default footprint (e.g., "Package_LGA:LGA-20_4.5x4.7mm") */
  footprint?: string;
  /** Symbol properties */
  properties?: Record<string, string>;
  /** Symbol bounding box size in mm */
  size?: { width: number; height: number };
  /** Reference prefix (e.g., "U", "R", "C") */
  referencePrefix?: string;
  /** Number of units (for multi-unit symbols like op-amps) */
  units?: number;
}

/**
 * Reference to a KiCad library symbol
 */
export interface LibrarySymbolReference {
  /** Library name (e.g., "Device", "Regulator_Linear") */
  library: string;
  /** Symbol name in library (e.g., "R", "LM7805") */
  symbol: string;
}

// ============================================================================
// Component Instance Types
// ============================================================================

/**
 * Component instance in the circuit
 */
export interface ComponentInstance {
  /** Unique identifier for this instance */
  id: string;
  /** Reference designator (e.g., "U1", "R1", "C1") */
  reference: string;
  /** Symbol source - either custom or library reference */
  symbol: string | LibrarySymbolReference;
  /** Component value (e.g., "10k", "100nF", "AS72651") */
  value: string;
  /** Footprint override */
  footprint?: string;
  excludeFromBom?: boolean;
  /** Position on schematic (in mm) */
  position?: { x: number; y: number };
  /** Rotation in degrees */
  rotation?: number;
  /** Mirror horizontally */
  mirror?: boolean;
  /** Unit number (for multi-unit symbols) */
  unit?: number;
  /** Additional properties */
  properties?: Record<string, string>;
  /** Pin map overrides (pin number -> net name) */
  pinConnections?: Map<string, string>;
}

// ============================================================================
// Connection Types
// ============================================================================

/**
 * Reference to a specific pin on a component
 */
export interface PinReference {
  /** Component reference (e.g., "U1") or ID */
  component: string;
  /** Pin identifier - can be number or name */
  pin: string | number;
}

/**
 * Connection between two pins
 */
export interface Connection {
  /** Source pin */
  from: PinReference;
  /** Destination pin */
  to: PinReference;
  /** Optional net name (auto-generated if not provided) */
  netName?: string;
}

/**
 * Named net with multiple connected pins
 */
export interface NetDefinition {
  /** Net name (e.g., "VCC_3V3", "SDA", "GND") */
  name: string;
  /** All pins connected to this net */
  nodes: PinReference[];
  /** Net class (for design rules) */
  netClass?: string;
  /** Is this a power net */
  isPower?: boolean;
  /** Power net voltage (if applicable) */
  voltage?: number;
}

// ============================================================================
// Layout Types
// ============================================================================

/**
 * Placement instruction for a component
 */
export interface PlacementInstruction {
  /** Component reference */
  reference: string;
  /** X position in mm */
  x: number;
  /** Y position in mm */
  y: number;
  /** Rotation in degrees */
  rotation?: number;
  /** Mirror horizontally */
  mirror?: boolean;
}

/**
 * Wire routing point
 */
export interface WirePoint {
  x: number;
  y: number;
}

/**
 * Wire segment in schematic
 */
export interface WireSegment {
  /** Unique identifier */
  id: string;
  /** Start point */
  start: WirePoint;
  /** End point */
  end: WirePoint;
  /** Associated net name */
  netName?: string;
}

/**
 * Junction point (where wires connect)
 */
export interface JunctionPoint {
  /** Unique identifier */
  id: string;
  /** Position */
  position: WirePoint;
}

/**
 * Label on schematic
 */
export interface SchematicLabel {
  /** Unique identifier */
  id: string;
  /** Label text */
  text: string;
  /** Position */
  position: WirePoint;
  /** Rotation */
  rotation?: number;
  /** Label type */
  type: 'local' | 'global' | 'hierarchical';
}

// ============================================================================
// Session Types
// ============================================================================

/**
 * Circuit builder session - holds all state for building a circuit
 */
export interface CircuitSession {
  /** Unique session identifier */
  id: string;
  /** Session name */
  name: string;
  /** Optional description */
  description?: string;
  /** Creation timestamp */
  createdAt: Date;
  /** Last modified timestamp */
  modifiedAt: Date;

  /** Custom symbol definitions */
  symbols: Map<string, SymbolDefinition>;

  /** Component instances */
  components: Map<string, ComponentInstance>;

  /** Named nets */
  nets: Map<string, NetDefinition>;

  /** Point-to-point connections (will be merged into nets) */
  connections: Connection[];

  /** Wire segments */
  wires: WireSegment[];

  /** Junction points */
  junctions: JunctionPoint[];

  /** Labels */
  labels: SchematicLabel[];

  /** Reference designator counters */
  refCounters: Map<string, number>;
}

/**
 * Session summary for listing
 */
export interface SessionSummary {
  id: string;
  name: string;
  description?: string;
  createdAt: Date;
  modifiedAt: Date;
  componentCount: number;
  netCount: number;
  connectionCount: number;
}

// ============================================================================
// Validation Types
// ============================================================================

/**
 * Validation issue
 */
export interface ValidationIssue {
  /** Issue severity */
  severity: 'error' | 'warning' | 'info';
  /** Issue code */
  code: string;
  /** Human-readable message */
  message: string;
  /** Related component reference */
  component?: string;
  /** Related pin */
  pin?: string;
  /** Related net */
  net?: string;
}

/**
 * Validation result
 */
export interface ValidationResult {
  /** Whether the circuit is valid */
  valid: boolean;
  /** List of issues found */
  issues: ValidationIssue[];
  /** Statistics */
  stats: {
    componentCount: number;
    netCount: number;
    connectionCount: number;
    unconnectedPins: number;
  };
}

// ============================================================================
// Export Types
// ============================================================================

/**
 * Options for schematic export
 */
export interface ExportOptions {
  /** Output file path */
  outputPath: string;
  /** Auto-layout components */
  autoLayout?: boolean;
  labelStubs?: boolean;
  /** Grid spacing for auto-layout (mm) */
  gridSpacing?: number;
  /** Paper size */
  paperSize?: 'A4' | 'A3' | 'A2' | 'A1' | 'A0' | 'Letter' | 'Legal';
  /** Title for title block */
  title?: string;
  /** Revision string */
  revision?: string;
  /** Company name */
  company?: string;
}

/**
 * Export result
 */
export interface ExportResult {
  /** Whether export succeeded */
  success: boolean;
  /** Output file path */
  outputPath?: string;
  /** Error message if failed */
  error?: string;
  /** Validation result */
  validation?: ValidationResult;
  /** Statistics */
  stats?: {
    symbolCount: number;
    wireCount: number;
    labelCount: number;
  };
}

// ============================================================================
// Tool Response Types
// ============================================================================

/**
 * Standard response for circuit builder tools
 */
export interface CircuitBuilderResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  hint?: string;
  sessionId?: string;
}

/**
 * Pin resolution result
 */
export interface ResolvedPin {
  component: ComponentInstance;
  pin: PinDefinition;
  pinNumber: string;
  pinName: string;
}

/**
 * Component resolution result
 */
export interface ResolvedComponent {
  instance: ComponentInstance;
  symbol: SymbolDefinition | LibrarySymbolReference;
  pins: PinDefinition[];
}
