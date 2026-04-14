/**
 * Circuit Builder Module
 *
 * Provides a semantic circuit definition API for building KiCad schematics
 * programmatically with full control over components, connections, and layout.
 *
 * Usage:
 *   1. Create a session with createSession()
 *   2. Define custom symbols with addSymbol() or use library symbols
 *   3. Add components with addComponent()
 *   4. Create connections with connect() or createNamedNet()
 *   5. Optionally place components with placeComponent() or autoLayoutComponents()
 *   6. Export with exportSchematic()
 */

// Session Management
export {
  createSession,
  getSession,
  getActiveSession,
  setActiveSession,
  getActiveSessionId,
  listSessions,
  deleteSession,
  clearAllSessions,
  touchSession,
  getNextReference,
  reserveReference,
  addComponent,
  getComponent,
  removeComponent,
  updateComponent,
  addSymbol,
  getSymbol,
  removeSymbol,
  addConnection,
  removeConnections,
  createNet,
  getNet,
  addToNet,
  removeFromNet,
  deleteNet,
  addWire,
  addJunction,
  addLabel,
  cloneSession,
  getSessionStats,
  exportSessionToJSON,
  importSessionFromJSON,
} from './session.js';

// Symbol Building
export {
  createSymbolDefinition,
  autoPositionPins,
  generateLibSymbol,
  createComponentFromLibrary,
  createComponentFromCustomSymbol,
  getReferencePrefix,
  inferComponentType,
  getPinFromSymbol,
  getStandardPins,
  isLibrarySymbol,
  formatLibrarySymbol,
  DEFAULT_REFERENCE_PREFIXES,
  STANDARD_LIBRARY_SYMBOLS,
  STANDARD_PIN_POSITIONS,
} from './symbol-builder.js';

// Netlist Building
export {
  parsePinReference,
  formatPinReference,
  parsePinReferences,
  resolvePin,
  validatePinReference,
  connect,
  createNamedNet,
  mergeConnectionsIntoNets,
  getConnectedPins,
  findNetForPin,
  findUnconnectedPins,
  validateNetlist,
  isPowerNetName,
  getPowerNetVoltage,
  createStandardPowerNets,
  STANDARD_POWER_NETS,
} from './netlist-builder.js';

// Layout Engine
export {
  snapToGrid,
  getComponentBounds,
  calculateGridPosition,
  autoLayoutComponents,
  generateWires,
  getPinPosition,
  placeComponent,
  moveComponent,
  rotateComponent,
  alignComponents,
  distributeComponents,
  DEFAULT_GRID_SPACING,
  DEFAULT_COMPONENT_SPACING,
  DEFAULT_MARGIN,
  DEFAULT_SYMBOL_SIZE,
} from './layout-engine.js';
export type { AutoLayoutOptions, WireRoutingOptions } from './layout-engine.js';

// Schematic Export
export {
  exportSchematic,
  generateSchematicContent,
  validateCircuit,
  getCircuitSummary,
} from './schematic-export.js';

// Re-export types
export type {
  CircuitSession,
  SessionSummary,
  SymbolDefinition,
  PinDefinition,
  PinElectricalType,
  PinStyle,
  LibrarySymbolReference,
  ComponentInstance,
  PinReference,
  Connection,
  NetDefinition,
  PlacementInstruction,
  WireSegment,
  WirePoint,
  JunctionPoint,
  SchematicLabel,
  ValidationIssue,
  ValidationResult,
  ExportOptions,
  ExportResult,
  CircuitBuilderResponse,
  ResolvedPin,
  ResolvedComponent,
} from '../types/circuit-builder.js';
