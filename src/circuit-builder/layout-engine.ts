/**
 * Layout Engine
 *
 * Handles automatic placement of components and wire routing
 * for schematic generation.
 */

import {
  CircuitSession,
  ComponentInstance,
  PlacementInstruction,
  WireSegment,
  WirePoint,
  PinReference,
} from '../types/circuit-builder.js';
import { getSymbol } from './session.js';
import { mergeConnectionsIntoNets, resolvePin } from './netlist-builder.js';
import { generateUUID } from '../utils/kicad-validator.js';
import { logger } from '../utils/logger.js';
import { loadLibrarySymbol, unitOffset } from './library-loader.js';

// ============================================================================
// Constants
// ============================================================================

/**
 * Default grid spacing in mm (KiCad standard)
 */
export const DEFAULT_GRID_SPACING = 2.54;

/**
 * Default component spacing in mm
 */
export const DEFAULT_COMPONENT_SPACING = 25.4; // 1 inch

/**
 * Default margin from edge in mm
 */
export const DEFAULT_MARGIN = 20;

/**
 * Default symbol size estimation in mm
 */
export const DEFAULT_SYMBOL_SIZE = { width: 15.24, height: 10.16 };

// ============================================================================
// Position Calculation
// ============================================================================

/**
 * Snap a coordinate to the nearest grid point
 */
export function snapToGrid(value: number, gridSpacing: number = DEFAULT_GRID_SPACING): number {
  return Math.round(value / gridSpacing) * gridSpacing;
}

/**
 * Get the bounding box for a component
 */
export function getComponentBounds(
  session: CircuitSession,
  component: ComponentInstance
): { width: number; height: number } {
  if (typeof component.symbol === 'string') {
    const symbol = getSymbol(session, component.symbol);
    if (symbol?.size) {
      return { width: symbol.size.width, height: symbol.size.height };
    }
  }

  if (typeof component.symbol !== 'string') {
    const pins = loadLibrarySymbol(component.symbol).pins;
    const angle = (component.rotation || 0) * Math.PI / 180;
    const points = pins.map(p => ({
      x: unitOffset(p.unit).x + (p.position!.x * Math.cos(angle) - p.position!.y * Math.sin(angle)) * (component.mirror ? -1 : 1),
      y: unitOffset(p.unit).y - (p.position!.x * Math.sin(angle) + p.position!.y * Math.cos(angle)),
    }));
    return { width: Math.max(DEFAULT_SYMBOL_SIZE.width, ...points.map(p => 2 * Math.abs(p.x) + 10.16)), height: Math.max(DEFAULT_SYMBOL_SIZE.height, ...points.map(p => 2 * Math.abs(p.y) + 15.24)) };
  }
  return { ...DEFAULT_SYMBOL_SIZE };
}

/**
 * Calculate position for a component based on index
 */
export function calculateGridPosition(
  index: number,
  options: {
    columns?: number;
    startX?: number;
    startY?: number;
    spacingX?: number;
    spacingY?: number;
  } = {}
): { x: number; y: number } {
  const columns = options.columns || 4;
  const startX = options.startX || DEFAULT_MARGIN + DEFAULT_COMPONENT_SPACING;
  const startY = options.startY || DEFAULT_MARGIN + DEFAULT_COMPONENT_SPACING;
  const spacingX = options.spacingX || DEFAULT_COMPONENT_SPACING * 2;
  const spacingY = options.spacingY || DEFAULT_COMPONENT_SPACING * 1.5;

  const col = index % columns;
  const row = Math.floor(index / columns);

  return {
    x: snapToGrid(startX + col * spacingX),
    y: snapToGrid(startY + row * spacingY),
  };
}

// ============================================================================
// Auto Layout Algorithm
// ============================================================================

/**
 * Auto-layout options
 */
export interface AutoLayoutOptions {
  /** Grid spacing in mm */
  gridSpacing?: number;
  /** Component spacing in mm */
  componentSpacing?: number;
  /** Starting X position */
  startX?: number;
  /** Starting Y position */
  startY?: number;
  /** Maximum width before wrapping */
  maxWidth?: number;
  /** Layout style */
  style?: 'grid' | 'flow' | 'hierarchical';
}

/**
 * Auto-layout components in the session
 */
export function autoLayoutComponents(
  session: CircuitSession,
  options: AutoLayoutOptions = {}
): PlacementInstruction[] {
  const gridSpacing = options.gridSpacing || DEFAULT_GRID_SPACING;
  const componentSpacing = options.componentSpacing || DEFAULT_COMPONENT_SPACING;
  const startX = options.startX || DEFAULT_MARGIN + componentSpacing;
  const startY = options.startY || DEFAULT_MARGIN + componentSpacing;
  const maxWidth = options.maxWidth || 300;
  const style = options.style || 'flow';

  switch (style) {
    case 'grid':
      return gridLayout(session, { gridSpacing, componentSpacing, startX, startY });
    case 'hierarchical':
      return hierarchicalLayout(session, { gridSpacing, componentSpacing, startX, startY, maxWidth });
    case 'flow':
    default:
      return flowLayout(session, { gridSpacing, componentSpacing, startX, startY, maxWidth });
  }
}

/**
 * Simple grid layout - place components in rows and columns
 */
function gridLayout(
  session: CircuitSession,
  options: { gridSpacing: number; componentSpacing: number; startX: number; startY: number }
): PlacementInstruction[] {
  const placements: PlacementInstruction[] = [];
  const components = Array.from(session.components.values());

  // Calculate optimal column count
  const columnCount = Math.ceil(Math.sqrt(components.length));

  for (let i = 0; i < components.length; i++) {
    const component = components[i];
    const position = calculateGridPosition(i, {
      columns: columnCount,
      startX: options.startX,
      startY: options.startY,
      spacingX: options.componentSpacing * 2,
      spacingY: options.componentSpacing * 1.5,
    });

    // Update component position
    component.position = position;

    placements.push({
      reference: component.reference,
      x: position.x,
      y: position.y,
      rotation: component.rotation || 0,
      mirror: component.mirror,
    });
  }

  return placements;
}

/**
 * Flow layout - place components left to right, wrapping at max width
 */
function flowLayout(
  session: CircuitSession,
  options: { gridSpacing: number; componentSpacing: number; startX: number; startY: number; maxWidth: number }
): PlacementInstruction[] {
  const placements: PlacementInstruction[] = [];
  const components = Array.from(session.components.values());

  let currentX = options.startX;
  let currentY = options.startY;
  let rowHeight = 0;

  for (const component of components) {
    const bounds = getComponentBounds(session, component);

    // Check if we need to wrap to next row
    if (currentX + bounds.width > options.maxWidth) {
      currentX = options.startX;
      currentY += rowHeight + options.componentSpacing;
      rowHeight = 0;
    }

    const position = {
      x: snapToGrid(currentX + bounds.width / 2, options.gridSpacing),
      y: snapToGrid(currentY + bounds.height / 2, options.gridSpacing),
    };

    component.position = position;

    placements.push({
      reference: component.reference,
      x: position.x,
      y: position.y,
      rotation: component.rotation || 0,
      mirror: component.mirror,
    });

    currentX += bounds.width + options.componentSpacing;
    rowHeight = Math.max(rowHeight, bounds.height);
  }

  return placements;
}

/**
 * Hierarchical layout - group connected components together
 */
function hierarchicalLayout(
  session: CircuitSession,
  options: { gridSpacing: number; componentSpacing: number; startX: number; startY: number; maxWidth: number }
): PlacementInstruction[] {
  const placements: PlacementInstruction[] = [];

  // Build connectivity graph
  const nets = mergeConnectionsIntoNets(session);
  const componentConnections = new Map<string, Set<string>>();

  for (const component of session.components.values()) {
    componentConnections.set(component.reference, new Set());
  }

  for (const net of nets.values()) {
    const componentRefs = [...new Set(net.nodes.map((n) => n.component))];
    for (let i = 0; i < componentRefs.length; i++) {
      for (let j = i + 1; j < componentRefs.length; j++) {
        componentConnections.get(componentRefs[i])?.add(componentRefs[j]);
        componentConnections.get(componentRefs[j])?.add(componentRefs[i]);
      }
    }
  }

  // Find groups of connected components
  const visited = new Set<string>();
  const groups: string[][] = [];

  function dfs(ref: string, group: string[]): void {
    if (visited.has(ref)) return;
    visited.add(ref);
    group.push(ref);

    const connections = componentConnections.get(ref);
    if (connections) {
      for (const connected of connections) {
        dfs(connected, group);
      }
    }
  }

  for (const component of session.components.values()) {
    if (!visited.has(component.reference)) {
      const group: string[] = [];
      dfs(component.reference, group);
      groups.push(group);
    }
  }

  // Layout each group
  let groupY = options.startY;

  for (const group of groups) {
    let groupX = options.startX;
    let maxHeight = 0;

    for (const ref of group) {
      const component = session.components.get(ref);
      if (!component) continue;

      const bounds = getComponentBounds(session, component);

      // Wrap if needed
      if (groupX + bounds.width > options.maxWidth) {
        groupX = options.startX;
        groupY += maxHeight + options.componentSpacing;
        maxHeight = 0;
      }

      const position = {
        x: snapToGrid(groupX + bounds.width / 2, options.gridSpacing),
        y: snapToGrid(groupY + bounds.height / 2, options.gridSpacing),
      };

      component.position = position;

      placements.push({
        reference: component.reference,
        x: position.x,
        y: position.y,
        rotation: component.rotation || 0,
        mirror: component.mirror,
      });

      groupX += bounds.width + options.componentSpacing;
      maxHeight = Math.max(maxHeight, bounds.height);
    }

    // Add extra spacing between groups
    groupY += maxHeight + options.componentSpacing * 2;
  }

  return placements;
}

// ============================================================================
// Wire Routing
// ============================================================================

/**
 * Wire routing options
 */
export interface WireRoutingOptions {
  /** Grid spacing for wire vertices */
  gridSpacing?: number;
  /** Routing style */
  style?: 'direct' | 'orthogonal' | 'manhattan';
}

/**
 * Get the position of a pin on a placed component
 */
export function getPinPosition(
  session: CircuitSession,
  ref: PinReference
): WirePoint | null {
  const component = session.components.get(ref.component);
  if (!component || !component.position) {
    return null;
  }

  const pin = resolvePin(session, ref)?.pin;
  if (!pin?.position) return null;
  const offset = { ...pin.position };
  const unit = unitOffset(pin.unit);
  const rotation = (component.rotation || 0) * Math.PI / 180;
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  return {
    x: component.position.x + unit.x + (offset.x * cos - offset.y * sin) * (component.mirror ? -1 : 1),
    y: component.position.y + unit.y - (offset.x * sin + offset.y * cos),
  };
}

/**
 * Generate wires for all connections
 */
export function generateWires(
  session: CircuitSession,
  options: WireRoutingOptions = {}
): WireSegment[] {
  const style = options.style || 'orthogonal';
  const gridSpacing = options.gridSpacing || DEFAULT_GRID_SPACING;
  const wires: WireSegment[] = [];

  // Get merged nets
  const nets = mergeConnectionsIntoNets(session);

  for (const net of nets.values()) {
    if (net.nodes.length < 2) continue;

    // For each net, create wires connecting all nodes
    // Use a simple star topology with first node as center
    const positions = net.nodes.map((node) => ({
      node,
      position: getPinPosition(session, node),
    })).filter((p) => p.position !== null);

    if (positions.length < 2) continue;

    // Connect each subsequent node to the first
    const center = positions[0].position!;

    for (let i = 1; i < positions.length; i++) {
      const target = positions[i].position!;

      switch (style) {
        case 'direct':
          wires.push(createDirectWire(center, target, net.name));
          break;
        case 'manhattan':
          wires.push(...createManhattanWire(center, target, net.name, gridSpacing));
          break;
        case 'orthogonal':
        default:
          wires.push(...createOrthogonalWire(center, target, net.name, gridSpacing));
          break;
      }
    }
  }

  return wires;
}

/**
 * Create a direct wire between two points
 */
function createDirectWire(start: WirePoint, end: WirePoint, netName?: string): WireSegment {
  return {
    id: generateUUID(),
    start: { ...start },
    end: { ...end },
    netName,
  };
}

/**
 * Create orthogonal wire (one bend)
 */
function createOrthogonalWire(
  start: WirePoint,
  end: WirePoint,
  netName: string | undefined,
  gridSpacing: number
): WireSegment[] {
  const midY = snapToGrid(end.y, gridSpacing);

  // If start and end are aligned, just one segment
  if (Math.abs(start.x - end.x) < gridSpacing) {
    return [createDirectWire(start, end, netName)];
  }
  if (Math.abs(start.y - end.y) < gridSpacing) {
    return [createDirectWire(start, end, netName)];
  }

  // Otherwise, two segments with one bend
  return [
    createDirectWire(start, { x: start.x, y: midY }, netName),
    createDirectWire({ x: start.x, y: midY }, end, netName),
  ];
}

/**
 * Create Manhattan-style wire (only horizontal/vertical, multiple bends)
 */
function createManhattanWire(
  start: WirePoint,
  end: WirePoint,
  netName: string | undefined,
  gridSpacing: number
): WireSegment[] {
  const segments: WireSegment[] = [];

  // Go horizontal first, then vertical
  const midX = snapToGrid((start.x + end.x) / 2, gridSpacing);

  if (Math.abs(start.x - end.x) < gridSpacing && Math.abs(start.y - end.y) < gridSpacing) {
    // Points are very close
    segments.push(createDirectWire(start, end, netName));
  } else if (Math.abs(start.y - end.y) < gridSpacing) {
    // Horizontal only
    segments.push(createDirectWire(start, end, netName));
  } else if (Math.abs(start.x - end.x) < gridSpacing) {
    // Vertical only
    segments.push(createDirectWire(start, end, netName));
  } else {
    // Need bends: start -> mid (horizontal) -> end (vertical)
    segments.push(createDirectWire(start, { x: midX, y: start.y }, netName));
    segments.push(createDirectWire({ x: midX, y: start.y }, { x: midX, y: end.y }, netName));
    segments.push(createDirectWire({ x: midX, y: end.y }, end, netName));
  }

  return segments;
}

// ============================================================================
// Manual Placement
// ============================================================================

/**
 * Place a component at a specific position
 */
export function placeComponent(
  session: CircuitSession,
  reference: string,
  x: number,
  y: number,
  options?: { rotation?: number; mirror?: boolean; snapToGrid?: boolean }
): boolean {
  const component = session.components.get(reference);
  if (!component) {
    logger.warn('Component not found for placement', { reference });
    return false;
  }

  const gridSpacing = DEFAULT_GRID_SPACING;
  const finalX = options?.snapToGrid !== false ? snapToGrid(x, gridSpacing) : x;
  const finalY = options?.snapToGrid !== false ? snapToGrid(y, gridSpacing) : y;

  component.position = { x: finalX, y: finalY };

  if (options?.rotation !== undefined) {
    component.rotation = options.rotation;
  }

  if (options?.mirror !== undefined) {
    component.mirror = options.mirror;
  }

  logger.debug('Component placed', { reference, x: finalX, y: finalY });

  return true;
}

/**
 * Move a component relative to its current position
 */
export function moveComponent(
  session: CircuitSession,
  reference: string,
  deltaX: number,
  deltaY: number
): boolean {
  const component = session.components.get(reference);
  if (!component || !component.position) {
    logger.warn('Component not found or not placed', { reference });
    return false;
  }

  const newX = snapToGrid(component.position.x + deltaX);
  const newY = snapToGrid(component.position.y + deltaY);

  component.position = { x: newX, y: newY };

  return true;
}

/**
 * Rotate a component
 */
export function rotateComponent(
  session: CircuitSession,
  reference: string,
  angle: number
): boolean {
  const component = session.components.get(reference);
  if (!component) {
    logger.warn('Component not found for rotation', { reference });
    return false;
  }

  component.rotation = ((component.rotation || 0) + angle) % 360;

  return true;
}

/**
 * Align multiple components
 */
export function alignComponents(
  session: CircuitSession,
  references: string[],
  alignment: 'left' | 'right' | 'top' | 'bottom' | 'center-h' | 'center-v'
): boolean {
  const components = references
    .map((ref) => session.components.get(ref))
    .filter((c): c is ComponentInstance => c !== undefined && c.position !== undefined);

  if (components.length < 2) {
    return false;
  }

  const positions = components.map((c) => c.position!);

  switch (alignment) {
    case 'left': {
      const minX = Math.min(...positions.map((p) => p.x));
      for (const c of components) {
        c.position!.x = minX;
      }
      break;
    }
    case 'right': {
      const maxX = Math.max(...positions.map((p) => p.x));
      for (const c of components) {
        c.position!.x = maxX;
      }
      break;
    }
    case 'top': {
      const minY = Math.min(...positions.map((p) => p.y));
      for (const c of components) {
        c.position!.y = minY;
      }
      break;
    }
    case 'bottom': {
      const maxY = Math.max(...positions.map((p) => p.y));
      for (const c of components) {
        c.position!.y = maxY;
      }
      break;
    }
    case 'center-h': {
      const avgX = positions.reduce((sum, p) => sum + p.x, 0) / positions.length;
      const centerX = snapToGrid(avgX);
      for (const c of components) {
        c.position!.x = centerX;
      }
      break;
    }
    case 'center-v': {
      const avgY = positions.reduce((sum, p) => sum + p.y, 0) / positions.length;
      const centerY = snapToGrid(avgY);
      for (const c of components) {
        c.position!.y = centerY;
      }
      break;
    }
  }

  return true;
}

/**
 * Distribute components evenly
 */
export function distributeComponents(
  session: CircuitSession,
  references: string[],
  direction: 'horizontal' | 'vertical'
): boolean {
  const components = references
    .map((ref) => session.components.get(ref))
    .filter((c): c is ComponentInstance => c !== undefined && c.position !== undefined);

  if (components.length < 3) {
    return false;
  }

  // Sort by position
  if (direction === 'horizontal') {
    components.sort((a, b) => a.position!.x - b.position!.x);
    const minX = components[0].position!.x;
    const maxX = components[components.length - 1].position!.x;
    const spacing = (maxX - minX) / (components.length - 1);

    for (let i = 1; i < components.length - 1; i++) {
      components[i].position!.x = snapToGrid(minX + i * spacing);
    }
  } else {
    components.sort((a, b) => a.position!.y - b.position!.y);
    const minY = components[0].position!.y;
    const maxY = components[components.length - 1].position!.y;
    const spacing = (maxY - minY) / (components.length - 1);

    for (let i = 1; i < components.length - 1; i++) {
      components[i].position!.y = snapToGrid(minY + i * spacing);
    }
  }

  return true;
}
