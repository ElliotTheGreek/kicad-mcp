/**
 * Netlist Builder
 *
 * Manages connections and nets in circuit sessions.
 * Handles pin reference resolution, connection merging, and net validation.
 */

import {
  CircuitSession,
  PinReference,
  Connection,
  NetDefinition,
  ResolvedPin,
  ValidationIssue,
} from '../types/circuit-builder.js';
import { getSymbol, getComponent } from './session.js';
import { getPinFromSymbol } from './symbol-builder.js';
import { logger } from '../utils/logger.js';

// ============================================================================
// Pin Reference Parsing
// ============================================================================

/**
 * Parse a pin reference string (e.g., "U1.VCC", "R1.1", "U2.pin3")
 */
export function parsePinReference(ref: string): PinReference | null {
  // Format: "Component.Pin" or "Component.PinNumber"
  const match = ref.match(/^([A-Za-z]+\d*)\.(.+)$/);
  if (!match) {
    logger.warn('Invalid pin reference format', { ref });
    return null;
  }

  const [, component, pin] = match;

  // Try to parse pin as number
  const pinNum = parseInt(pin, 10);
  const pinValue = isNaN(pinNum) ? pin : pinNum;

  return {
    component,
    pin: pinValue,
  };
}

/**
 * Format a pin reference as a string
 */
export function formatPinReference(ref: PinReference): string {
  return `${ref.component}.${ref.pin}`;
}

/**
 * Parse multiple pin references from an array of strings
 */
export function parsePinReferences(refs: string[]): PinReference[] {
  const parsed: PinReference[] = [];

  for (const ref of refs) {
    const pinRef = parsePinReference(ref);
    if (pinRef) {
      parsed.push(pinRef);
    }
  }

  return parsed;
}

// ============================================================================
// Pin Resolution
// ============================================================================

/**
 * Resolve a pin reference to actual component and pin
 */
export function resolvePin(
  session: CircuitSession,
  ref: PinReference
): ResolvedPin | null {
  // Get the component
  const component = getComponent(session, ref.component);
  if (!component) {
    logger.debug('Component not found for pin resolution', { component: ref.component });
    return null;
  }

  // Get the symbol definition
  let pinDef = null;
  let pinNumber = String(ref.pin);
  let pinName = String(ref.pin);

  if (typeof component.symbol === 'string') {
    // Custom symbol
    const symbol = getSymbol(session, component.symbol);
    if (symbol) {
      pinDef = getPinFromSymbol(symbol, ref.pin);
      if (pinDef) {
        pinNumber = String(pinDef.number);
        pinName = pinDef.name;
      }
    }
  } else {
    // Library symbol - we don't have full pin info, but we can track the reference
    // For library symbols, pin is used as-is
    pinNumber = String(ref.pin);
    pinName = String(ref.pin);
  }

  return {
    component,
    pin: pinDef || {
      number: ref.pin,
      name: String(ref.pin),
      type: 'passive',
    },
    pinNumber,
    pinName,
  };
}

/**
 * Check if a pin reference is valid
 */
export function validatePinReference(
  session: CircuitSession,
  ref: PinReference
): { valid: boolean; error?: string } {
  const component = getComponent(session, ref.component);
  if (!component) {
    return { valid: false, error: `Component "${ref.component}" not found` };
  }

  // For custom symbols, verify the pin exists
  if (typeof component.symbol === 'string') {
    const symbol = getSymbol(session, component.symbol);
    if (symbol) {
      const pin = getPinFromSymbol(symbol, ref.pin);
      if (!pin) {
        return {
          valid: false,
          error: `Pin "${ref.pin}" not found on component "${ref.component}"`,
        };
      }
    }
  }

  return { valid: true };
}

// ============================================================================
// Connection Management
// ============================================================================

/**
 * Create a connection between two pins
 * Supports string format "U1.VCC" or PinReference objects
 */
export function connect(
  session: CircuitSession,
  from: string | PinReference,
  to: string | PinReference,
  netName?: string
): Connection | null {
  // Parse references if strings
  const fromRef = typeof from === 'string' ? parsePinReference(from) : from;
  const toRef = typeof to === 'string' ? parsePinReference(to) : to;

  if (!fromRef || !toRef) {
    logger.error('Invalid pin reference in connect', { from, to });
    return null;
  }

  // Validate both references
  const fromValidation = validatePinReference(session, fromRef);
  if (!fromValidation.valid) {
    logger.error('Invalid from pin', { ref: formatPinReference(fromRef), error: fromValidation.error });
    return null;
  }

  const toValidation = validatePinReference(session, toRef);
  if (!toValidation.valid) {
    logger.error('Invalid to pin', { ref: formatPinReference(toRef), error: toValidation.error });
    return null;
  }

  // Create the connection
  const connection: Connection = {
    from: fromRef,
    to: toRef,
    netName,
  };

  session.connections.push(connection);

  // If netName is provided, also add to the named net
  if (netName) {
    let net = session.nets.get(netName);
    if (!net) {
      net = {
        name: netName,
        nodes: [],
      };
      session.nets.set(netName, net);
    }

    // Add both pins to the net if not already present
    addPinToNet(net, fromRef);
    addPinToNet(net, toRef);
  }

  logger.debug('Connection created', {
    from: formatPinReference(fromRef),
    to: formatPinReference(toRef),
    netName,
  });

  return connection;
}

/**
 * Add a pin to a net's node list if not already present
 */
function addPinToNet(net: NetDefinition, pin: PinReference): void {
  const exists = net.nodes.some(
    (n) => n.component === pin.component && String(n.pin) === String(pin.pin)
  );
  if (!exists) {
    net.nodes.push(pin);
  }
}

/**
 * Create a named net with multiple pins
 */
export function createNamedNet(
  session: CircuitSession,
  name: string,
  pins: (string | PinReference)[],
  options?: { isPower?: boolean; voltage?: number; netClass?: string }
): NetDefinition | null {
  // Parse all pin references
  const nodes: PinReference[] = [];

  for (const pin of pins) {
    const ref = typeof pin === 'string' ? parsePinReference(pin) : pin;
    if (!ref) {
      logger.warn('Invalid pin in net definition', { pin, netName: name });
      continue;
    }

    const validation = validatePinReference(session, ref);
    if (!validation.valid) {
      logger.warn('Invalid pin reference in net', { ref: formatPinReference(ref), error: validation.error });
      continue;
    }

    nodes.push(ref);
  }

  if (nodes.length === 0) {
    logger.error('No valid pins for net', { name });
    return null;
  }

  // Create or update the net
  let net = session.nets.get(name);
  if (net) {
    // Merge nodes
    for (const node of nodes) {
      addPinToNet(net, node);
    }
  } else {
    net = {
      name,
      nodes,
      isPower: options?.isPower,
      voltage: options?.voltage,
      netClass: options?.netClass,
    };
    session.nets.set(name, net);
  }

  logger.debug('Named net created/updated', { name, nodeCount: net.nodes.length });

  return net;
}

// ============================================================================
// Net Merging and Analysis
// ============================================================================

/**
 * Merge all point-to-point connections into named nets
 * This converts Connection[] into complete NetDefinition entries
 */
export function mergeConnectionsIntoNets(session: CircuitSession): Map<string, NetDefinition> {
  const netMap = new Map<string, NetDefinition>();
  let autoNetCounter = 1;

  // Start with existing named nets
  for (const [name, net] of session.nets) {
    netMap.set(name, { ...net, nodes: [...net.nodes] });
  }

  // Process each connection
  for (const conn of session.connections) {
    const fromKey = formatPinReference(conn.from);
    const toKey = formatPinReference(conn.to);

    // Find existing nets for these pins
    let fromNet: string | null = null;
    let toNet: string | null = null;

    for (const [netName, net] of netMap) {
      for (const node of net.nodes) {
        const nodeKey = formatPinReference(node);
        if (nodeKey === fromKey) fromNet = netName;
        if (nodeKey === toKey) toNet = netName;
      }
    }

    if (conn.netName) {
      // Use specified net name
      let net = netMap.get(conn.netName);
      if (!net) {
        net = { name: conn.netName, nodes: [] };
        netMap.set(conn.netName, net);
      }
      addPinToNet(net, conn.from);
      addPinToNet(net, conn.to);
    } else if (fromNet && toNet && fromNet !== toNet) {
      // Both pins already in different nets - merge them
      const keepNet = netMap.get(fromNet)!;
      const mergeNet = netMap.get(toNet)!;

      for (const node of mergeNet.nodes) {
        addPinToNet(keepNet, node);
      }
      netMap.delete(toNet);
    } else if (fromNet) {
      // Add 'to' pin to existing net
      addPinToNet(netMap.get(fromNet)!, conn.to);
    } else if (toNet) {
      // Add 'from' pin to existing net
      addPinToNet(netMap.get(toNet)!, conn.from);
    } else {
      // Create new auto-named net
      const netName = `Net_${autoNetCounter++}`;
      const net: NetDefinition = {
        name: netName,
        nodes: [conn.from, conn.to],
      };
      netMap.set(netName, net);
    }
  }

  return netMap;
}

/**
 * Get all pins connected to a specific pin
 */
export function getConnectedPins(
  session: CircuitSession,
  pin: string | PinReference
): PinReference[] {
  const ref = typeof pin === 'string' ? parsePinReference(pin) : pin;
  if (!ref) return [];

  const pinKey = formatPinReference(ref);
  const connected: PinReference[] = [];

  // Check named nets
  for (const net of session.nets.values()) {
    const inNet = net.nodes.some((n) => formatPinReference(n) === pinKey);
    if (inNet) {
      for (const node of net.nodes) {
        if (formatPinReference(node) !== pinKey) {
          connected.push(node);
        }
      }
    }
  }

  // Check connections
  for (const conn of session.connections) {
    if (formatPinReference(conn.from) === pinKey) {
      connected.push(conn.to);
    } else if (formatPinReference(conn.to) === pinKey) {
      connected.push(conn.from);
    }
  }

  // Deduplicate
  const unique = new Map<string, PinReference>();
  for (const p of connected) {
    unique.set(formatPinReference(p), p);
  }

  return Array.from(unique.values());
}

/**
 * Find the net that a pin belongs to
 */
export function findNetForPin(
  session: CircuitSession,
  pin: string | PinReference
): NetDefinition | null {
  const ref = typeof pin === 'string' ? parsePinReference(pin) : pin;
  if (!ref) return null;

  const pinKey = formatPinReference(ref);

  for (const net of session.nets.values()) {
    const inNet = net.nodes.some((n) => formatPinReference(n) === pinKey);
    if (inNet) {
      return net;
    }
  }

  return null;
}

// ============================================================================
// Validation
// ============================================================================

/**
 * Find unconnected pins in the circuit
 */
export function findUnconnectedPins(session: CircuitSession): PinReference[] {
  const connectedPins = new Set<string>();

  // Collect all connected pins from nets
  for (const net of session.nets.values()) {
    for (const node of net.nodes) {
      connectedPins.add(formatPinReference(node));
    }
  }

  // Collect from connections
  for (const conn of session.connections) {
    connectedPins.add(formatPinReference(conn.from));
    connectedPins.add(formatPinReference(conn.to));
  }

  // Find unconnected pins
  const unconnected: PinReference[] = [];

  for (const component of session.components.values()) {
    if (typeof component.symbol === 'string') {
      const symbol = getSymbol(session, component.symbol);
      if (symbol) {
        for (const pin of symbol.pins) {
          // Skip no-connect pins
          if (pin.type === 'no_connect') continue;

          const pinRef: PinReference = {
            component: component.reference,
            pin: pin.number,
          };
          if (!connectedPins.has(formatPinReference(pinRef))) {
            unconnected.push(pinRef);
          }
        }
      }
    }
    // For library symbols, we can't enumerate pins without more info
  }

  return unconnected;
}

/**
 * Validate netlist integrity
 */
export function validateNetlist(session: CircuitSession): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // Check for unconnected pins
  const unconnected = findUnconnectedPins(session);
  for (const pin of unconnected) {
    issues.push({
      severity: 'warning',
      code: 'UNCONNECTED_PIN',
      message: `Pin ${formatPinReference(pin)} is not connected`,
      component: pin.component,
      pin: String(pin.pin),
    });
  }

  // Check for single-node nets (useless)
  for (const net of session.nets.values()) {
    if (net.nodes.length === 1) {
      issues.push({
        severity: 'warning',
        code: 'SINGLE_NODE_NET',
        message: `Net "${net.name}" has only one connection`,
        net: net.name,
      });
    }
  }

  // Check for power pins without power connections
  for (const component of session.components.values()) {
    if (typeof component.symbol === 'string') {
      const symbol = getSymbol(session, component.symbol);
      if (symbol) {
        for (const pin of symbol.pins) {
          if (pin.type === 'power_in') {
            const pinRef: PinReference = {
              component: component.reference,
              pin: pin.number,
            };
            const net = findNetForPin(session, pinRef);

            if (!net) {
              issues.push({
                severity: 'error',
                code: 'UNCONNECTED_POWER_PIN',
                message: `Power input pin ${formatPinReference(pinRef)} (${pin.name}) is not connected`,
                component: component.reference,
                pin: String(pin.number),
              });
            } else if (!net.isPower) {
              issues.push({
                severity: 'warning',
                code: 'POWER_PIN_NOT_ON_POWER_NET',
                message: `Power pin ${formatPinReference(pinRef)} connected to non-power net "${net.name}"`,
                component: component.reference,
                pin: String(pin.number),
                net: net.name,
              });
            }
          }
        }
      }
    }
  }

  // Check for duplicate connections
  const connectionKeys = new Set<string>();
  for (const conn of session.connections) {
    const key1 = `${formatPinReference(conn.from)}-${formatPinReference(conn.to)}`;
    const key2 = `${formatPinReference(conn.to)}-${formatPinReference(conn.from)}`;

    if (connectionKeys.has(key1) || connectionKeys.has(key2)) {
      issues.push({
        severity: 'info',
        code: 'DUPLICATE_CONNECTION',
        message: `Duplicate connection between ${formatPinReference(conn.from)} and ${formatPinReference(conn.to)}`,
      });
    }
    connectionKeys.add(key1);
  }

  return issues;
}

// ============================================================================
// Power Net Utilities
// ============================================================================

/**
 * Standard power net names and their voltages
 */
export const STANDARD_POWER_NETS: Record<string, number> = {
  'VCC': 5.0,
  'VDD': 3.3,
  '+5V': 5.0,
  '+3V3': 3.3,
  '+3.3V': 3.3,
  '+12V': 12.0,
  '+9V': 9.0,
  '+24V': 24.0,
  '-5V': -5.0,
  '-12V': -12.0,
  'GND': 0,
  'GNDA': 0,
  'GNDPWR': 0,
  'VSS': 0,
  'VEE': 0,
};

/**
 * Check if a net name is a standard power net
 */
export function isPowerNetName(name: string): boolean {
  const upperName = name.toUpperCase();
  return upperName in STANDARD_POWER_NETS ||
         upperName.startsWith('VCC') ||
         upperName.startsWith('VDD') ||
         upperName.startsWith('GND') ||
         upperName.startsWith('+') ||
         upperName.startsWith('-');
}

/**
 * Get voltage for a power net name
 */
export function getPowerNetVoltage(name: string): number | null {
  const upperName = name.toUpperCase();

  if (upperName in STANDARD_POWER_NETS) {
    return STANDARD_POWER_NETS[upperName];
  }

  // Try to parse voltage from name (e.g., "+3V3" -> 3.3)
  const voltageMatch = name.match(/([+-]?\d+(?:\.\d+)?)\s*[vV]/);
  if (voltageMatch) {
    let voltage = parseFloat(voltageMatch[1]);
    // Handle V3 format (3V3 = 3.3V)
    const v3Match = name.match(/(\d+)[vV](\d+)/);
    if (v3Match) {
      voltage = parseFloat(`${v3Match[1]}.${v3Match[2]}`);
    }
    return name.startsWith('-') ? -voltage : voltage;
  }

  return null;
}

/**
 * Create standard power nets for the circuit
 */
export function createStandardPowerNets(
  session: CircuitSession,
  voltages: number[]
): void {
  // Always create GND
  if (!session.nets.has('GND')) {
    session.nets.set('GND', {
      name: 'GND',
      nodes: [],
      isPower: true,
      voltage: 0,
    });
  }

  // Create power rails for specified voltages
  for (const voltage of voltages) {
    const netName = voltage === 5 ? '+5V' :
                    voltage === 3.3 ? '+3V3' :
                    voltage === 12 ? '+12V' :
                    voltage === 9 ? '+9V' :
                    `+${voltage}V`;

    if (!session.nets.has(netName)) {
      session.nets.set(netName, {
        name: netName,
        nodes: [],
        isPower: true,
        voltage,
      });
    }
  }
}
