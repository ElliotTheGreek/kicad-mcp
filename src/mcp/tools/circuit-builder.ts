/**
 * Circuit Builder MCP Tools
 *
 * Provides semantic circuit definition tools for programmatic schematic generation.
 * These tools form the "missing middle layer" between natural language generation
 * and raw file format manipulation.
 */

import { ToolDefinition, ToolHandler } from './index.js';
import {
  // Session management
  createSession,
  getSession,
  getActiveSession,
  setActiveSession,
  listSessions,
  deleteSession,
  getSessionStats,
  addComponent,
  getComponent,
  removeComponent,
  addSymbol,
  getSymbol,
  // Symbol building
  createSymbolDefinition,
  createComponentFromLibrary,
  createComponentFromCustomSymbol,
  getReferencePrefix,
  getNextReference,
  STANDARD_LIBRARY_SYMBOLS,
  // Netlist building
  connect,
  createNamedNet,
  formatPinReference,
  mergeConnectionsIntoNets,
  // Layout
  placeComponent,
  autoLayoutComponents,
  // Export
  exportSchematic,
  validateCircuit,
  getCircuitSummary,
} from '../../circuit-builder/index.js';
import { PinDefinition, PinElectricalType } from '../../types/circuit-builder.js';

// ============================================================================
// Tool Definitions
// ============================================================================

/**
 * circuit_start_session - Initialize a new circuit building session
 */
export const circuitStartSessionTool: ToolDefinition = {
  name: 'circuit_start_session',
  description: 'Start a new circuit building session. All subsequent circuit_* commands will operate on this session until a new one is created.',
  inputSchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Name for the circuit session (e.g., "AS7265x_SpectralSensor")',
      },
      description: {
        type: 'string',
        description: 'Optional description of the circuit',
      },
    },
    required: ['name'],
  },
};

export const circuitStartSessionHandler: ToolHandler = async (args) => {
  const name = args.name as string;
  const description = args.description as string | undefined;

  const session = createSession(name, description);

  return {
    success: true,
    data: {
      message: `Circuit session "${name}" created`,
      sessionId: session.id,
      name: session.name,
      description: session.description,
      hint: 'Use circuit_define_symbol to create custom symbols, or circuit_add_component to add library components',
    },
  };
};

/**
 * circuit_list_sessions - List all active sessions
 */
export const circuitListSessionsTool: ToolDefinition = {
  name: 'circuit_list_sessions',
  description: 'List all active circuit building sessions',
  inputSchema: {
    type: 'object',
    properties: {},
  },
};

export const circuitListSessionsHandler: ToolHandler = async () => {
  const sessions = listSessions();

  return {
    success: true,
    data: {
      count: sessions.length,
      sessions: sessions.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        componentCount: s.componentCount,
        netCount: s.netCount,
        modifiedAt: s.modifiedAt.toISOString(),
      })),
    },
  };
};

/**
 * circuit_switch_session - Switch to a different session
 */
export const circuitSwitchSessionTool: ToolDefinition = {
  name: 'circuit_switch_session',
  description: 'Switch to a different circuit building session by ID',
  inputSchema: {
    type: 'object',
    properties: {
      sessionId: {
        type: 'string',
        description: 'Session ID to switch to',
      },
    },
    required: ['sessionId'],
  },
};

export const circuitSwitchSessionHandler: ToolHandler = async (args) => {
  const sessionId = args.sessionId as string;

  if (setActiveSession(sessionId)) {
    const session = getSession(sessionId)!;
    return {
      success: true,
      data: {
        message: `Switched to session "${session.name}"`,
        sessionId: session.id,
        stats: getSessionStats(session),
      },
    };
  }

  return {
    success: false,
    error: `Session "${sessionId}" not found`,
    hint: 'Use circuit_list_sessions to see available sessions',
  };
};

/**
 * circuit_define_symbol - Define a custom symbol with pins
 */
export const circuitDefineSymbolTool: ToolDefinition = {
  name: 'circuit_define_symbol',
  description: 'Define a custom symbol with explicit pin definitions. Use this for ICs, sensors, or any component not in standard KiCad libraries.',
  inputSchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Symbol name (e.g., "AS72651", "MyCustomIC")',
      },
      pins: {
        type: 'array',
        description: 'Array of pin definitions',
        items: {
          type: 'object',
          properties: {
            number: {
              type: ['number', 'string'],
              description: 'Pin number (as on footprint)',
            },
            name: {
              type: 'string',
              description: 'Pin name (functional name)',
            },
            type: {
              type: 'string',
              enum: ['input', 'output', 'bidirectional', 'tri_state', 'passive', 'power_in', 'power_out', 'open_collector', 'open_emitter', 'no_connect', 'unspecified'],
              description: 'Electrical type of the pin',
            },
          },
          required: ['number', 'name', 'type'],
        },
      },
      footprint: {
        type: 'string',
        description: 'Default footprint (e.g., "Package_LGA:LGA-20_4.5x4.7mm")',
      },
      description: {
        type: 'string',
        description: 'Description of the symbol',
      },
      referencePrefix: {
        type: 'string',
        description: 'Reference prefix (default: "U")',
      },
    },
    required: ['name', 'pins'],
  },
};

export const circuitDefineSymbolHandler: ToolHandler = async (args) => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const name = args.name as string;
  const pinsData = args.pins as Array<{ number: string | number; name: string; type: string }>;
  const footprint = args.footprint as string | undefined;
  const description = args.description as string | undefined;
  const referencePrefix = args.referencePrefix as string | undefined;

  // Convert pin data to PinDefinition[]
  const pins: PinDefinition[] = pinsData.map((p) => ({
    number: p.number,
    name: p.name,
    type: p.type as PinElectricalType,
  }));

  const symbol = createSymbolDefinition(name, pins, {
    footprint,
    description,
    referencePrefix,
  });

  addSymbol(session, symbol);

  return {
    success: true,
    data: {
      message: `Symbol "${name}" defined with ${pins.length} pins`,
      symbolId: symbol.id,
      name: symbol.name,
      pinCount: symbol.pins.length,
      footprint: symbol.footprint,
      pins: symbol.pins.map((p) => ({
        number: p.number,
        name: p.name,
        type: p.type,
      })),
    },
  };
};

/**
 * circuit_add_component - Add a component instance to the circuit
 */
export const circuitAddComponentTool: ToolDefinition = {
  name: 'circuit_add_component',
  description: 'Add a component instance to the circuit. Can use a custom symbol (defined with circuit_define_symbol) or a standard library symbol.',
  inputSchema: {
    type: 'object',
    properties: {
      reference: {
        type: 'string',
        description: 'Reference designator (e.g., "U1", "R1", "C1"). If omitted, auto-generated.',
      },
      symbol: {
        type: 'string',
        description: 'Symbol name - either a custom symbol name or a library type like "resistor", "capacitor", "led", "diode", "transistor_npn", "mosfet_n", "opamp", "regulator_78xx", etc.',
      },
      value: {
        type: 'string',
        description: 'Component value (e.g., "10k", "100nF", "AS72651")',
      },
      footprint: {
        type: 'string',
        description: 'Footprint override (optional)',
      },
      exclude_from_bom: { type: 'boolean', description: 'Exclude mechanical items, test pads and solder jumpers from the assembly BOM' },
    },
    required: ['symbol', 'value'],
  },
};

export const circuitAddComponentHandler: ToolHandler = async (args) => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const symbolName = args.symbol as string;
  const value = args.value as string;
  const footprint = args.footprint as string | undefined;
  let reference = args.reference as string | undefined;

  // Check if it's a custom symbol
  const customSymbol = getSymbol(session, symbolName);

  // Determine reference if not provided
  if (!reference) {
    let prefix: string;
    if (customSymbol) {
      prefix = customSymbol.referencePrefix || 'U';
    } else {
      prefix = getReferencePrefix(symbolName);
    }
    reference = getNextReference(session, prefix);
  }

  // Create the component
  let componentData;
  if (customSymbol) {
    componentData = createComponentFromCustomSymbol(reference, symbolName, value, { footprint });
  } else {
    // Check if it's a known library type
    const libRef = STANDARD_LIBRARY_SYMBOLS[symbolName];
    if (libRef) {
      componentData = createComponentFromLibrary(reference, libRef, value, { footprint });
    } else {
      // Assume it's a direct library reference like "Device:R"
      const [lib, sym] = symbolName.includes(':') ? symbolName.split(':') : ['Device', symbolName];
      componentData = createComponentFromLibrary(reference, { library: lib, symbol: sym }, value, { footprint });
    }
  }

  const component = addComponent(session, { ...componentData, excludeFromBom: args.exclude_from_bom as boolean | undefined });

  return {
    success: true,
    data: {
      message: `Component ${reference} added`,
      reference: component.reference,
      value: component.value,
      symbol: typeof component.symbol === 'string' ? component.symbol : `${component.symbol.library}:${component.symbol.symbol}`,
      footprint: component.footprint,
    },
  };
};

/**
 * circuit_list_components - List all components in the session
 */
export const circuitListComponentsTool: ToolDefinition = {
  name: 'circuit_list_components',
  description: 'List all components in the current circuit session',
  inputSchema: {
    type: 'object',
    properties: {},
  },
};

export const circuitListComponentsHandler: ToolHandler = async () => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const components = Array.from(session.components.values()).map((c) => ({
    reference: c.reference,
    value: c.value,
    symbol: typeof c.symbol === 'string' ? c.symbol : `${c.symbol.library}:${c.symbol.symbol}`,
    position: c.position,
    footprint: c.footprint,
  }));

  return {
    success: true,
    data: {
      sessionName: session.name,
      count: components.length,
      components,
    },
  };
};

/**
 * circuit_connect - Connect two pins
 */
export const circuitConnectTool: ToolDefinition = {
  name: 'circuit_connect',
  description: 'Connect two pins together. Use "Component.Pin" format (e.g., "U1.VCC", "R1.1", "U2.SDA").',
  inputSchema: {
    type: 'object',
    properties: {
      from: {
        type: 'string',
        description: 'Source pin reference (e.g., "U1.SLV1_RESN", "R1.1")',
      },
      to: {
        type: 'string',
        description: 'Destination pin reference (e.g., "U2.RESN", "C1.1")',
      },
      net_name: {
        type: 'string',
        description: 'Optional net name for this connection (e.g., "I2C_SDA")',
      },
    },
    required: ['from', 'to'],
  },
};

export const circuitConnectHandler: ToolHandler = async (args) => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const from = args.from as string;
  const to = args.to as string;
  const netName = args.net_name as string | undefined;

  const connection = connect(session, from, to, netName);

  if (!connection) {
    return {
      success: false,
      error: `Failed to create connection from ${from} to ${to}`,
      hint: 'Check that both components and pins exist. Use circuit_list_components to verify.',
    };
  }

  return {
    success: true,
    data: {
      message: `Connected ${from} to ${to}`,
      from: formatPinReference(connection.from),
      to: formatPinReference(connection.to),
      netName: connection.netName,
    },
  };
};

/**
 * circuit_create_net - Create a named net with multiple pins
 */
export const circuitCreateNetTool: ToolDefinition = {
  name: 'circuit_create_net',
  description: 'Create a named net connecting multiple pins (e.g., power rails). More efficient than multiple circuit_connect calls for shared nets.',
  inputSchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Net name (e.g., "VCC_3V3", "GND", "I2C_SDA")',
      },
      pins: {
        type: 'array',
        items: {
          type: 'string',
        },
        description: 'Array of pin references to connect (e.g., ["U1.VDD1", "U2.VDD", "C1.1"])',
      },
      is_power: {
        type: 'boolean',
        description: 'Whether this is a power net (adds power symbols)',
      },
      voltage: {
        type: 'number',
        description: 'Voltage level for power nets (e.g., 3.3, 5, 12)',
      },
    },
    required: ['name', 'pins'],
  },
};

export const circuitCreateNetHandler: ToolHandler = async (args) => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const name = args.name as string;
  const pins = args.pins as string[];
  const isPower = args.is_power as boolean | undefined;
  const voltage = args.voltage as number | undefined;

  const net = createNamedNet(session, name, pins, { isPower, voltage });

  if (!net) {
    return {
      success: false,
      error: `Failed to create net "${name}"`,
      hint: 'Check that all pin references are valid',
    };
  }

  return {
    success: true,
    data: {
      message: `Net "${name}" created with ${net.nodes.length} connections`,
      name: net.name,
      nodeCount: net.nodes.length,
      nodes: net.nodes.map((n) => formatPinReference(n)),
      isPower: net.isPower,
      voltage: net.voltage,
    },
  };
};

/**
 * circuit_list_nets - List all nets in the circuit
 */
export const circuitListNetsTool: ToolDefinition = {
  name: 'circuit_list_nets',
  description: 'List all nets (connections) in the current circuit',
  inputSchema: {
    type: 'object',
    properties: {},
  },
};

export const circuitListNetsHandler: ToolHandler = async () => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const nets = mergeConnectionsIntoNets(session);

  return {
    success: true,
    data: {
      sessionName: session.name,
      count: nets.size,
      nets: Array.from(nets.values()).map((n) => ({
        name: n.name,
        nodeCount: n.nodes.length,
        nodes: n.nodes.map((node) => formatPinReference(node)),
        isPower: n.isPower,
        voltage: n.voltage,
      })),
    },
  };
};

/**
 * circuit_place_component - Place a component at specific coordinates
 */
export const circuitPlaceComponentTool: ToolDefinition = {
  name: 'circuit_place_component',
  description: 'Place a component at specific schematic coordinates',
  inputSchema: {
    type: 'object',
    properties: {
      reference: {
        type: 'string',
        description: 'Component reference (e.g., "U1")',
      },
      x: {
        type: 'number',
        description: 'X coordinate in mm',
      },
      y: {
        type: 'number',
        description: 'Y coordinate in mm',
      },
      rotation: {
        type: 'number',
        description: 'Rotation in degrees (0, 90, 180, 270)',
      },
      mirror: {
        type: 'boolean',
        description: 'Mirror horizontally',
      },
    },
    required: ['reference', 'x', 'y'],
  },
};

export const circuitPlaceComponentHandler: ToolHandler = async (args) => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const reference = args.reference as string;
  const x = args.x as number;
  const y = args.y as number;
  const rotation = args.rotation as number | undefined;
  const mirror = args.mirror as boolean | undefined;

  if (placeComponent(session, reference, x, y, { rotation, mirror })) {
    const component = getComponent(session, reference);
    return {
      success: true,
      data: {
        message: `Component ${reference} placed at (${x}, ${y})`,
        reference,
        position: component?.position,
        rotation: component?.rotation,
        mirror: component?.mirror,
      },
    };
  }

  return {
    success: false,
    error: `Component "${reference}" not found`,
    hint: 'Use circuit_list_components to see available components',
  };
};

/**
 * circuit_auto_layout - Automatically layout all components
 */
export const circuitAutoLayoutTool: ToolDefinition = {
  name: 'circuit_auto_layout',
  description: 'Automatically layout all components in the circuit. Useful before generating the schematic.',
  inputSchema: {
    type: 'object',
    properties: {
      style: {
        type: 'string',
        enum: ['grid', 'flow', 'hierarchical'],
        description: 'Layout style: grid (rows/columns), flow (left-to-right with wrap), hierarchical (groups connected components)',
      },
      spacing: {
        type: 'number',
        exclusiveMinimum: 0,
        description: 'Component spacing in mm (default: 25.4)',
      },
    },
  },
};

export const circuitAutoLayoutHandler: ToolHandler = async (args) => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const style = args.style as 'grid' | 'flow' | 'hierarchical' | undefined;
  const spacing = args.spacing as number | undefined;

  const placements = autoLayoutComponents(session, { style, componentSpacing: spacing });

  return {
    success: true,
    data: {
      message: `Auto-layout complete: ${placements.length} components placed`,
      style: style || 'flow',
      placements: placements.map((p) => ({
        reference: p.reference,
        x: p.x,
        y: p.y,
        rotation: p.rotation,
      })),
    },
  };
};

/**
 * circuit_validate - Validate the circuit before export
 */
export const circuitValidateTool: ToolDefinition = {
  name: 'circuit_validate',
  description: 'Validate the circuit for errors (unconnected pins, missing symbols, etc.)',
  inputSchema: {
    type: 'object',
    properties: {},
  },
};

export const circuitValidateHandler: ToolHandler = async () => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const result = validateCircuit(session);

  return {
    success: true,
    data: {
      valid: result.valid,
      stats: result.stats,
      errorCount: result.issues.filter((i) => i.severity === 'error').length,
      warningCount: result.issues.filter((i) => i.severity === 'warning').length,
      issues: result.issues.map((i) => ({
        severity: i.severity,
        code: i.code,
        message: i.message,
        component: i.component,
        pin: i.pin,
        net: i.net,
      })),
    },
  };
};

/**
 * circuit_generate_schematic - Generate KiCad schematic file
 */
export const circuitGenerateSchematicTool: ToolDefinition = {
  name: 'circuit_generate_schematic',
  description: 'Generate a KiCad schematic (.kicad_sch) file from the current session',
  inputSchema: {
    type: 'object',
    properties: {
      output_path: {
        type: 'string',
        description: 'Output file path (e.g., "./my_circuit.kicad_sch")',
      },
      title: {
        type: 'string',
        description: 'Schematic title (defaults to session name)',
      },
      auto_layout: {
        type: 'boolean',
        description: 'Auto-layout unplaced components (default: true)',
      },
      paper_size: { enum: ['A4', 'A3', 'A2', 'A1', 'A0'], description: 'Schematic sheet size (default A4)' },
      label_stubs: { type: 'boolean', description: 'Use short outward wires and orient net labels away from symbol bodies' },
    },
    required: ['output_path'],
  },
};

export const circuitGenerateSchematicHandler: ToolHandler = async (args) => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const outputPath = args.output_path as string;
  const title = args.title as string | undefined;
  const autoLayout = args.auto_layout as boolean | undefined;

  const result = await exportSchematic(session, {
    outputPath,
    title,
    autoLayout: autoLayout !== false,
    paperSize: args.paper_size as 'A4' | 'A3' | 'A2' | 'A1' | 'A0' | undefined,
    labelStubs: args.label_stubs as boolean | undefined,
  });

  if (result.success) {
    return {
      success: true,
      data: {
        message: `Schematic generated successfully`,
        outputPath: result.outputPath,
        stats: result.stats,
        validation: result.validation ? {
          valid: result.validation.valid,
          errorCount: result.validation.issues.filter((i) => i.severity === 'error').length,
          warningCount: result.validation.issues.filter((i) => i.severity === 'warning').length,
        } : undefined,
        nextSteps: [
          `Open ${outputPath} in KiCad Schematic Editor`,
          'Review component placement and adjust if needed',
          'Run ERC (Electrical Rules Check)',
          'Annotate schematic and assign footprints',
        ],
      },
    };
  }

  return {
    success: false,
    error: result.error,
    validation: result.validation,
  };
};

/**
 * circuit_get_summary - Get a summary of the current circuit
 */
export const circuitGetSummaryTool: ToolDefinition = {
  name: 'circuit_get_summary',
  description: 'Get a summary of the current circuit session',
  inputSchema: {
    type: 'object',
    properties: {},
  },
};

export const circuitGetSummaryHandler: ToolHandler = async () => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const summary = getCircuitSummary(session);

  return {
    success: true,
    data: summary,
  };
};

/**
 * circuit_delete_session - Delete a circuit session
 */
export const circuitDeleteSessionTool: ToolDefinition = {
  name: 'circuit_delete_session',
  description: 'Delete a circuit building session',
  inputSchema: {
    type: 'object',
    properties: {
      session_id: {
        type: 'string',
        description: 'Session ID to delete (optional - deletes current session if not specified)',
      },
    },
  },
};

export const circuitDeleteSessionHandler: ToolHandler = async (args) => {
  let sessionId = args.session_id as string | undefined;

  if (!sessionId) {
    const session = getActiveSession();
    if (!session) {
      return {
        success: false,
        error: 'No active session to delete',
      };
    }
    sessionId = session.id;
  }

  const session = getSession(sessionId);
  const sessionName = session?.name || sessionId;

  if (deleteSession(sessionId)) {
    return {
      success: true,
      data: {
        message: `Session "${sessionName}" deleted`,
        deletedSessionId: sessionId,
      },
    };
  }

  return {
    success: false,
    error: `Session "${sessionId}" not found`,
  };
};

/**
 * circuit_remove_component - Remove a component from the circuit
 */
export const circuitRemoveComponentTool: ToolDefinition = {
  name: 'circuit_remove_component',
  description: 'Remove a component from the circuit (also removes its connections)',
  inputSchema: {
    type: 'object',
    properties: {
      reference: {
        type: 'string',
        description: 'Component reference to remove (e.g., "U1")',
      },
    },
    required: ['reference'],
  },
};

export const circuitRemoveComponentHandler: ToolHandler = async (args) => {
  const session = getActiveSession();
  if (!session) {
    return {
      success: false,
      error: 'No active session',
      hint: 'Use circuit_start_session first',
    };
  }

  const reference = args.reference as string;

  if (removeComponent(session, reference)) {
    return {
      success: true,
      data: {
        message: `Component ${reference} removed`,
        reference,
        remainingComponents: session.components.size,
      },
    };
  }

  return {
    success: false,
    error: `Component "${reference}" not found`,
  };
};

// ============================================================================
// Tool Registration
// ============================================================================

/**
 * All circuit builder tools for registration
 */
export const circuitBuilderTools: Array<{ definition: ToolDefinition; handler: ToolHandler }> = [
  { definition: circuitStartSessionTool, handler: circuitStartSessionHandler },
  { definition: circuitListSessionsTool, handler: circuitListSessionsHandler },
  { definition: circuitSwitchSessionTool, handler: circuitSwitchSessionHandler },
  { definition: circuitDefineSymbolTool, handler: circuitDefineSymbolHandler },
  { definition: circuitAddComponentTool, handler: circuitAddComponentHandler },
  { definition: circuitListComponentsTool, handler: circuitListComponentsHandler },
  { definition: circuitRemoveComponentTool, handler: circuitRemoveComponentHandler },
  { definition: circuitConnectTool, handler: circuitConnectHandler },
  { definition: circuitCreateNetTool, handler: circuitCreateNetHandler },
  { definition: circuitListNetsTool, handler: circuitListNetsHandler },
  { definition: circuitPlaceComponentTool, handler: circuitPlaceComponentHandler },
  { definition: circuitAutoLayoutTool, handler: circuitAutoLayoutHandler },
  { definition: circuitValidateTool, handler: circuitValidateHandler },
  { definition: circuitGenerateSchematicTool, handler: circuitGenerateSchematicHandler },
  { definition: circuitGetSummaryTool, handler: circuitGetSummaryHandler },
  { definition: circuitDeleteSessionTool, handler: circuitDeleteSessionHandler },
];
