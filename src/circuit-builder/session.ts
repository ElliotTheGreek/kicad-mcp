/**
 * Circuit Builder Session Management
 *
 * Manages circuit building sessions - each session holds the state
 * for building a circuit incrementally.
 */

import { randomUUID as uuidv4 } from 'node:crypto';
import {
  CircuitSession,
  SessionSummary,
  ComponentInstance,
  SymbolDefinition,
  NetDefinition,
  Connection,
  WireSegment,
  JunctionPoint,
  SchematicLabel,
  PinReference,
} from '../types/circuit-builder.js';
import { logger } from '../utils/logger.js';

// ============================================================================
// Session Store
// ============================================================================

/**
 * Global session store - maps session IDs to sessions
 */
const sessionStore: Map<string, CircuitSession> = new Map();

/**
 * Currently active session ID
 */
let activeSessionId: string | null = null;

// ============================================================================
// Session Lifecycle
// ============================================================================

/**
 * Create a new circuit building session
 */
export function createSession(name: string, description?: string): CircuitSession {
  const session: CircuitSession = {
    id: uuidv4(),
    name,
    description,
    createdAt: new Date(),
    modifiedAt: new Date(),
    symbols: new Map(),
    components: new Map(),
    nets: new Map(),
    connections: [],
    wires: [],
    junctions: [],
    labels: [],
    refCounters: new Map(),
  };

  sessionStore.set(session.id, session);
  activeSessionId = session.id;

  logger.info('Circuit session created', { sessionId: session.id, name });

  return session;
}

/**
 * Get a session by ID
 */
export function getSession(sessionId: string): CircuitSession | undefined {
  return sessionStore.get(sessionId);
}

/**
 * Get the currently active session
 */
export function getActiveSession(): CircuitSession | undefined {
  if (!activeSessionId) return undefined;
  return sessionStore.get(activeSessionId);
}

/**
 * Set the active session
 */
export function setActiveSession(sessionId: string): boolean {
  if (!sessionStore.has(sessionId)) {
    logger.warn('Attempted to activate non-existent session', { sessionId });
    return false;
  }
  activeSessionId = sessionId;
  return true;
}

/**
 * Get the active session ID
 */
export function getActiveSessionId(): string | null {
  return activeSessionId;
}

/**
 * List all sessions
 */
export function listSessions(): SessionSummary[] {
  const summaries: SessionSummary[] = [];

  for (const session of sessionStore.values()) {
    summaries.push({
      id: session.id,
      name: session.name,
      description: session.description,
      createdAt: session.createdAt,
      modifiedAt: session.modifiedAt,
      componentCount: session.components.size,
      netCount: session.nets.size,
      connectionCount: session.connections.length,
    });
  }

  return summaries.sort((a, b) => b.modifiedAt.getTime() - a.modifiedAt.getTime());
}

/**
 * Delete a session
 */
export function deleteSession(sessionId: string): boolean {
  if (!sessionStore.has(sessionId)) {
    return false;
  }

  sessionStore.delete(sessionId);

  if (activeSessionId === sessionId) {
    activeSessionId = null;
  }

  logger.info('Circuit session deleted', { sessionId });

  return true;
}

/**
 * Clear all sessions
 */
export function clearAllSessions(): void {
  sessionStore.clear();
  activeSessionId = null;
  logger.info('All circuit sessions cleared');
}

// ============================================================================
// Session Modification Helpers
// ============================================================================

/**
 * Touch session to update modified timestamp
 */
export function touchSession(session: CircuitSession): void {
  session.modifiedAt = new Date();
}

/**
 * Get next reference designator for a given prefix
 */
export function getNextReference(session: CircuitSession, prefix: string): string {
  const current = session.refCounters.get(prefix) || 0;
  const next = current + 1;
  session.refCounters.set(prefix, next);
  return `${prefix}${next}`;
}

/**
 * Reserve a specific reference designator
 */
export function reserveReference(session: CircuitSession, reference: string): boolean {
  // Parse reference into prefix and number
  const match = reference.match(/^(#?[A-Za-z]+)(\d+)$/);
  if (!match) {
    logger.warn('Invalid reference format', { reference });
    return false;
  }

  const [, prefix, numStr] = match;
  const num = parseInt(numStr, 10);

  const current = session.refCounters.get(prefix) || 0;
  if (num > current) {
    session.refCounters.set(prefix, num);
  }

  return true;
}

// ============================================================================
// Component Management
// ============================================================================

/**
 * Add a component to the session
 */
export function addComponent(
  session: CircuitSession,
  component: Omit<ComponentInstance, 'id'>
): ComponentInstance {
  if (session.components.has(component.reference)) throw new Error(`Duplicate reference: ${component.reference}`);
  if (!/^#?[A-Za-z]+[0-9]+$/.test(component.reference)) throw new Error(`Invalid reference: ${component.reference}`);
  const instance: ComponentInstance = {
    ...component,
    id: uuidv4(),
  };

  // Reserve the reference
  reserveReference(session, component.reference);

  session.components.set(instance.reference, instance);
  touchSession(session);

  logger.debug('Component added', {
    sessionId: session.id,
    reference: instance.reference,
    value: instance.value,
  });

  return instance;
}

/**
 * Get a component by reference
 */
export function getComponent(
  session: CircuitSession,
  reference: string
): ComponentInstance | undefined {
  return session.components.get(reference);
}

/**
 * Remove a component
 */
export function removeComponent(session: CircuitSession, reference: string): boolean {
  const existed = session.components.delete(reference);

  if (existed) {
    // Remove connections involving this component
    session.connections = session.connections.filter(
      (c) => c.from.component !== reference && c.to.component !== reference
    );

    // Remove from nets
    for (const net of session.nets.values()) {
      net.nodes = net.nodes.filter((n) => n.component !== reference);
    }

    touchSession(session);
    logger.debug('Component removed', { sessionId: session.id, reference });
  }

  return existed;
}

/**
 * Update a component
 */
export function updateComponent(
  session: CircuitSession,
  reference: string,
  updates: Partial<Omit<ComponentInstance, 'id' | 'reference'>>
): boolean {
  const component = session.components.get(reference);
  if (!component) return false;

  Object.assign(component, updates);
  touchSession(session);

  return true;
}

// ============================================================================
// Symbol Management
// ============================================================================

/**
 * Add a custom symbol definition
 */
export function addSymbol(
  session: CircuitSession,
  symbol: Omit<SymbolDefinition, 'id'>
): SymbolDefinition {
  if (session.symbols.has(symbol.name)) throw new Error(`Symbol already defined: ${symbol.name}`);
  const definition: SymbolDefinition = {
    ...symbol,
    id: uuidv4(),
  };

  session.symbols.set(symbol.name, definition);
  touchSession(session);

  logger.debug('Symbol defined', {
    sessionId: session.id,
    name: symbol.name,
    pinCount: symbol.pins.length,
  });

  return definition;
}

/**
 * Get a symbol definition by name
 */
export function getSymbol(
  session: CircuitSession,
  name: string
): SymbolDefinition | undefined {
  return session.symbols.get(name);
}

/**
 * Remove a symbol definition
 */
export function removeSymbol(session: CircuitSession, name: string): boolean {
  const existed = session.symbols.delete(name);
  if (existed) {
    touchSession(session);
  }
  return existed;
}

// ============================================================================
// Connection Management
// ============================================================================

/**
 * Add a connection between two pins
 */
export function addConnection(
  session: CircuitSession,
  from: PinReference,
  to: PinReference,
  netName?: string
): Connection {
  const connection: Connection = {
    from,
    to,
    netName,
  };

  session.connections.push(connection);
  touchSession(session);

  logger.debug('Connection added', {
    sessionId: session.id,
    from: `${from.component}.${from.pin}`,
    to: `${to.component}.${to.pin}`,
    netName,
  });

  return connection;
}

/**
 * Remove connections involving a specific component/pin
 */
export function removeConnections(
  session: CircuitSession,
  component: string,
  pin?: string | number
): number {
  const originalCount = session.connections.length;

  session.connections = session.connections.filter((c) => {
    const matchesFrom =
      c.from.component === component && (pin === undefined || c.from.pin === pin);
    const matchesTo =
      c.to.component === component && (pin === undefined || c.to.pin === pin);
    return !matchesFrom && !matchesTo;
  });

  const removedCount = originalCount - session.connections.length;

  if (removedCount > 0) {
    touchSession(session);
  }

  return removedCount;
}

// ============================================================================
// Net Management
// ============================================================================

/**
 * Create or update a named net
 */
export function createNet(
  session: CircuitSession,
  name: string,
  nodes: PinReference[],
  options?: { netClass?: string; isPower?: boolean; voltage?: number }
): NetDefinition {
  let net = session.nets.get(name);

  if (net) {
    // Merge nodes
    for (const node of nodes) {
      const exists = net.nodes.some(
        (n) => n.component === node.component && n.pin === node.pin
      );
      if (!exists) {
        net.nodes.push(node);
      }
    }
    if (options?.netClass) net.netClass = options.netClass;
    if (options?.isPower !== undefined) net.isPower = options.isPower;
    if (options?.voltage !== undefined) net.voltage = options.voltage;
  } else {
    net = {
      name,
      nodes: [...nodes],
      netClass: options?.netClass,
      isPower: options?.isPower,
      voltage: options?.voltage,
    };
    session.nets.set(name, net);
  }

  touchSession(session);

  logger.debug('Net created/updated', {
    sessionId: session.id,
    name,
    nodeCount: net.nodes.length,
  });

  return net;
}

/**
 * Get a net by name
 */
export function getNet(session: CircuitSession, name: string): NetDefinition | undefined {
  return session.nets.get(name);
}

/**
 * Add a pin to an existing net
 */
export function addToNet(
  session: CircuitSession,
  netName: string,
  node: PinReference
): boolean {
  const net = session.nets.get(netName);
  if (!net) return false;

  const exists = net.nodes.some(
    (n) => n.component === node.component && n.pin === node.pin
  );

  if (!exists) {
    net.nodes.push(node);
    touchSession(session);
  }

  return true;
}

/**
 * Remove a pin from a net
 */
export function removeFromNet(
  session: CircuitSession,
  netName: string,
  node: PinReference
): boolean {
  const net = session.nets.get(netName);
  if (!net) return false;

  const originalLength = net.nodes.length;
  net.nodes = net.nodes.filter(
    (n) => !(n.component === node.component && n.pin === node.pin)
  );

  if (net.nodes.length !== originalLength) {
    touchSession(session);
    return true;
  }

  return false;
}

/**
 * Delete a net
 */
export function deleteNet(session: CircuitSession, name: string): boolean {
  const existed = session.nets.delete(name);
  if (existed) {
    touchSession(session);
  }
  return existed;
}

// ============================================================================
// Wire Management
// ============================================================================

/**
 * Add a wire segment
 */
export function addWire(
  session: CircuitSession,
  start: { x: number; y: number },
  end: { x: number; y: number },
  netName?: string
): WireSegment {
  const wire: WireSegment = {
    id: uuidv4(),
    start,
    end,
    netName,
  };

  session.wires.push(wire);
  touchSession(session);

  return wire;
}

/**
 * Add a junction point
 */
export function addJunction(
  session: CircuitSession,
  position: { x: number; y: number }
): JunctionPoint {
  const junction: JunctionPoint = {
    id: uuidv4(),
    position,
  };

  session.junctions.push(junction);
  touchSession(session);

  return junction;
}

/**
 * Add a label
 */
export function addLabel(
  session: CircuitSession,
  text: string,
  position: { x: number; y: number },
  type: 'local' | 'global' | 'hierarchical' = 'local',
  rotation: number = 0
): SchematicLabel {
  const label: SchematicLabel = {
    id: uuidv4(),
    text,
    position,
    rotation,
    type,
  };

  session.labels.push(label);
  touchSession(session);

  return label;
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Clone a session (for undo/redo or branching)
 */
export function cloneSession(
  session: CircuitSession,
  newName?: string
): CircuitSession {
  const clone: CircuitSession = {
    id: uuidv4(),
    name: newName || `${session.name} (copy)`,
    description: session.description,
    createdAt: new Date(),
    modifiedAt: new Date(),
    symbols: new Map(session.symbols),
    components: new Map(session.components),
    nets: new Map(session.nets),
    connections: [...session.connections],
    wires: [...session.wires],
    junctions: [...session.junctions],
    labels: [...session.labels],
    refCounters: new Map(session.refCounters),
  };

  sessionStore.set(clone.id, clone);
  logger.info('Session cloned', { originalId: session.id, cloneId: clone.id });

  return clone;
}

/**
 * Get session statistics
 */
export function getSessionStats(session: CircuitSession): {
  components: number;
  symbols: number;
  nets: number;
  connections: number;
  wires: number;
  junctions: number;
  labels: number;
} {
  return {
    components: session.components.size,
    symbols: session.symbols.size,
    nets: session.nets.size,
    connections: session.connections.length,
    wires: session.wires.length,
    junctions: session.junctions.length,
    labels: session.labels.length,
  };
}

/**
 * Export session state to JSON (for debugging/persistence)
 */
export function exportSessionToJSON(session: CircuitSession): string {
  const exportable = {
    id: session.id,
    name: session.name,
    description: session.description,
    createdAt: session.createdAt.toISOString(),
    modifiedAt: session.modifiedAt.toISOString(),
    symbols: Array.from(session.symbols.entries()),
    components: Array.from(session.components.entries()),
    nets: Array.from(session.nets.entries()),
    connections: session.connections,
    wires: session.wires,
    junctions: session.junctions,
    labels: session.labels,
    refCounters: Array.from(session.refCounters.entries()),
  };

  return JSON.stringify(exportable, null, 2);
}

/**
 * Import session state from JSON
 */
export function importSessionFromJSON(json: string): CircuitSession {
  const data = JSON.parse(json);

  const session: CircuitSession = {
    id: data.id || uuidv4(),
    name: data.name,
    description: data.description,
    createdAt: new Date(data.createdAt),
    modifiedAt: new Date(data.modifiedAt),
    symbols: new Map(data.symbols),
    components: new Map(data.components),
    nets: new Map(data.nets),
    connections: data.connections,
    wires: data.wires || [],
    junctions: data.junctions || [],
    labels: data.labels || [],
    refCounters: new Map(data.refCounters),
  };

  sessionStore.set(session.id, session);
  logger.info('Session imported', { sessionId: session.id, name: session.name });

  return session;
}
