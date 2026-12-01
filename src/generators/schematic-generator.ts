import type { ParsedCircuit } from '../nlp/circuit-parser.js';
import type { CircuitPattern } from './circuit-patterns.js';
import { createSession, deleteSession, getActiveSessionId, setActiveSession, addComponent } from '../circuit-builder/session.js';
import { createComponentFromLibrary } from '../circuit-builder/symbol-builder.js';
import { createNamedNet } from '../circuit-builder/netlist-builder.js';
import { autoLayoutComponents } from '../circuit-builder/layout-engine.js';
import { generateSchematicContent } from '../circuit-builder/schematic-export.js';

export function generateSchematic(parsed: ParsedCircuit, outputPath: string) {
  if (!parsed.suggestedPattern) throw new Error('No supported topology matched. Use circuit_* tools to define the circuit explicitly.');
  return generateSchematicFromPattern(parsed.suggestedPattern, parsed.parameterValues, outputPath);
}

export function generateSchematicFromPattern(pattern: CircuitPattern, parameters: Record<string, number | string>, outputPath: string) {
  const values: Record<string, number | string> = {};
  for (const parameter of pattern.parameters) {
    const value = parameters[parameter.name] ?? parameter.default;
    if (value === undefined) throw new Error(`Missing parameter ${parameter.name}`);
    if (parameter.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || (parameter.min !== undefined && value < parameter.min) || (parameter.max !== undefined && value > parameter.max))) throw new Error(`Invalid ${parameter.name}`);
    if (parameter.options && !parameter.options.includes(String(value))) throw new Error(`Invalid ${parameter.name}: choose ${parameter.options.join(', ')}`);
    values[parameter.name] = value;
  }
  if (pattern.id === 'led_driver_resistor' && Number(values.supplyVoltage) <= Number(values.ledVf)) throw new Error('Supply must exceed LED forward voltage');
  if (pattern.id === 'level_shifter' && Number(values.highVoltage) <= Number(values.lowVoltage)) throw new Error('High supply must exceed low supply');
  if (pattern.id === 'ldo_regulator' && values.outputVoltage !== 3.3) throw new Error('This AMS1117-3.3 template only supports 3.3 V output');
  const calculated = pattern.calculateValues?.(values as Record<string, number>) || {};
  const previous = getActiveSessionId();
  const session = createSession(pattern.name, pattern.description);
  try {
    for (const part of pattern.components) {
      let [library, symbol] = part.symbol.split(':');
      if (symbol === 'CP') symbol = 'C_Polarized';
      const value = part.value || calculated[part.valueFromParam || ''] || String(values[part.valueFromParam || ''] || '');
      if (pattern.id === 'linear_regulator_78xx' && part.id === 'U1') symbol = value;
      addComponent(session, createComponentFromLibrary(part.id, { library, symbol }, value, { footprint: part.footprint }));
    }
    const nets = new Map<string, Set<string>>();
    for (const connection of pattern.connections) {
      const name = connection.netName;
      if (!name) throw new Error('Pattern connection needs an explicit net name');
      if (!nets.has(name)) nets.set(name, new Set());
      for (const endpoint of [connection.from, connection.to]) {
        if (session.components.has(endpoint.component)) nets.get(name)!.add(`${endpoint.component}.${endpoint.pin}`);
      }
    }
    for (const [name, pins] of nets) {
      if (!createNamedNet(session, name, [...pins])) throw new Error(`Invalid pin in pattern net ${name}`);
    }
    autoLayoutComponents(session);
    const content = generateSchematicContent(session, { outputPath });
    return {
      filename: outputPath, content,
      symbols: [...session.components.values()], wires: session.wires, labels: session.labels, powerSymbols: [],
      metadata: { title: pattern.name, description: pattern.description, generatedAt: new Date().toISOString(), patternUsed: pattern.id },
    };
  } finally { deleteSession(session.id); if (previous) setActiveSession(previous); }
}
