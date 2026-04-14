/**
 * KiCad-related type definitions
 */

export interface KiCadProject {
  name: string;
  path: string;
  schematicPath: string;
  boardPath: string;
  libraries: LibraryReference[];
  createdAt?: Date;
  modifiedAt?: Date;
}

export interface LibraryReference {
  name: string;
  type: 'symbol' | 'footprint' | '3d';
  path: string;
  isGlobal: boolean;
}

export interface Position {
  x: number;  // mm
  y: number;  // mm
}

export interface Position3D extends Position {
  z: number;  // mm
}

export interface Component {
  reference: string;
  value: string;
  footprint: string;
  symbol: string;
  position: Position;
  rotation: number;
  layer: Layer;
  locked: boolean;
  properties: Record<string, string>;
}

export interface SchematicSymbol {
  reference: string;
  value: string;
  libraryId: string;
  position: Position;
  rotation: number;
  mirror: 'none' | 'x' | 'y';
  unit: number;
  pins: SchematicPin[];
  properties: Record<string, string>;
}

export interface SchematicPin {
  name: string;
  number: string;
  position: Position;
  direction: 'input' | 'output' | 'bidirectional' | 'passive' | 'power';
  connected: boolean;
  netName?: string;
}

export interface Net {
  name: string;
  id?: number;
  code: number;
  nodes: NetNode[];
  pads?: string[];
  class?: string;
}

export interface NetNode {
  reference: string;
  pin: string;
}

export interface Track {
  net: string;
  netCode: number;
  layer: Layer;
  width: number;
  start: Position;
  end: Position;
}

export interface Via {
  position: Position;
  net: string;
  netCode: number;
  drill: number;
  size: number;
  layers: [Layer, Layer];
  type: 'through' | 'blind' | 'buried' | 'micro';
}

export interface Zone {
  net: string;
  netCode: number;
  layer: Layer;
  outline: Position[];
  priority: number;
  fillType: 'solid' | 'hatched' | 'none';
  minThickness: number;
  clearance: number;
  filled: boolean;
}

export interface DesignRules {
  trackWidth: {
    min: number;
    default: number;
    max?: number;
  };
  clearance: {
    min: number;
    default: number;
  };
  viaDrill: {
    min: number;
    default: number;
  };
  viaSize: {
    min: number;
    default: number;
  };
  diffPairGap: number;
  diffPairWidth: number;
  minHoleToHole: number;
  copperToEdge: number;
}

export interface NetClass {
  name: string;
  description?: string;
  clearance: number;
  trackWidth: number;
  viaDiameter: number;
  viaDrill: number;
  diffPairWidth?: number;
  diffPairGap?: number;
  nets: string[];
}

export interface BoardSetup {
  width: number;
  height: number;
  layerCount: number;
  layers: LayerDefinition[];
  designRules: DesignRules;
  netClasses: NetClass[];
  stackup?: BoardStackup;
}

export interface LayerDefinition {
  name: Layer;
  type: 'signal' | 'power' | 'mixed' | 'jumper';
  enabled: boolean;
  visible: boolean;
}

export interface BoardStackup {
  layers: StackupLayer[];
  totalThickness: number;
}

export interface StackupLayer {
  name: string;
  type: 'copper' | 'prepreg' | 'core' | 'soldermask' | 'silkscreen' | 'paste';
  thickness: number;
  material?: string;
  dielectricConstant?: number;
}

export interface MountingHole {
  position: Position;
  diameter: number;
  padDiameter?: number;
  plated: boolean;
}

export interface DrcViolation {
  type: DrcViolationType;
  severity: 'error' | 'warning' | 'info';
  message: string;
  items: DrcItem[];
  position?: Position;
}

export interface DrcItem {
  type: 'track' | 'via' | 'pad' | 'zone' | 'footprint' | 'text' | 'graphic';
  reference?: string;
  net?: string;
  layer?: Layer;
  position?: Position;
}

export type DrcViolationType =
  | 'clearance'
  | 'track_width'
  | 'via_drill'
  | 'unconnected'
  | 'short_circuit'
  | 'copper_edge'
  | 'hole_to_hole'
  | 'courtyard_overlap'
  | 'silk_over_pad'
  | 'missing_footprint'
  | 'duplicate_footprint'
  | 'malformed_courtyard';

export interface ErcViolation {
  type: ErcViolationType;
  severity: 'error' | 'warning' | 'info';
  message: string;
  sheet: string;
  items: ErcItem[];
}

export interface ErcItem {
  reference: string;
  pin?: string;
  position?: Position;
}

export type ErcViolationType =
  | 'unconnected_pin'
  | 'no_driver'
  | 'multiple_drivers'
  | 'pin_type_conflict'
  | 'missing_power_pin'
  | 'duplicate_reference'
  | 'missing_value'
  | 'similar_labels';

export type Layer =
  | 'F.Cu' | 'B.Cu'
  | 'In1.Cu' | 'In2.Cu' | 'In3.Cu' | 'In4.Cu'
  | 'In5.Cu' | 'In6.Cu' | 'In7.Cu' | 'In8.Cu'
  | 'F.SilkS' | 'B.SilkS'
  | 'F.Mask' | 'B.Mask'
  | 'F.Paste' | 'B.Paste'
  | 'F.Adhes' | 'B.Adhes'
  | 'F.CrtYd' | 'B.CrtYd'
  | 'F.Fab' | 'B.Fab'
  | 'Edge.Cuts'
  | 'Margin'
  | 'Dwgs.User' | 'Cmts.User' | 'Eco1.User' | 'Eco2.User';

export interface Wire {
  start: Position;
  end: Position;
  netName?: string;
}

export interface Junction {
  position: Position;
}

export interface Label {
  text: string;
  position: Position;
  rotation: number;
  type: 'local' | 'global' | 'hierarchical';
}

export interface PowerSymbol {
  type: PowerType;
  position: Position;
  netName: string;
}

export type PowerType =
  | 'VCC' | 'VDD' | 'V+' | '+5V' | '+3V3' | '+12V'
  | 'GND' | 'GNDA' | 'GNDPWR' | 'GNDREF'
  | 'PWR_FLAG';
