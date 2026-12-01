import fs from 'node:fs/promises';
import path from 'node:path';
import type { ToolRegistry } from './index.js';
import { pcbFileCommand } from '../../integrations/kicad/file-client.js';
import { runKiCadCli } from '../../integrations/kicad/cli.js';
import { getKiCadClient } from '../../integrations/kicad/ipc-client.js';
import { installLibrary } from './library-install.js';
import { getServer } from '../../server.js';
import { alignComponentsHandler } from './pcb-layout.js';

const coordinate = { type: 'number', minimum: -2000, maximum: 2000 };
const point = { type: 'object', properties: { x: coordinate, y: coordinate }, required: ['x', 'y'] };
export function registerLocalWorkflow(registry: ToolRegistry) {
  registry.register({ name: 'inspect_pcb', description: 'Inspect saved board footprints, exact pad positions, nets and tracks with KiCad.',
    inputSchema: { type: 'object', properties: { pcbPath: { type: 'string' } }, required: ['pcbPath'] } },
    async args => ({ success: true, data: await pcbFileCommand('inspect_pcb', args) }));
  registry.register({ name: 'build_pcb', description: 'Build a real PCB from KiCad schematic connectivity and installed footprints. Rejects missing/mismatched pads. Creates an unrouted board for layout and routing.',
    inputSchema: { type: 'object', properties: {
      schPath: { type: 'string' }, outputPath: { type: 'string' }, width: { type: 'number', exclusiveMinimum: 0, maximum: 2000 }, height: { type: 'number', exclusiveMinimum: 0, maximum: 2000 },
      layers: { type: 'integer', minimum: 2, maximum: 32, multipleOf: 2 }, overwrite: { type: 'boolean', default: false },
      footprints: { type: 'object', additionalProperties: { type: 'string' } },
      placements: { type: 'array', items: { type: 'object', properties: { reference: { type: 'string' }, x: coordinate, y: coordinate, rotation: { type: 'number' }, layer: { enum: ['F.Cu', 'B.Cu'] } }, required: ['reference', 'x', 'y'] } },
    }, required: ['schPath', 'outputPath', 'width', 'height'] } }, async args => {
      const output = path.resolve(args.outputPath as string);
      if (!output.endsWith('.kicad_pcb')) throw new Error('Output must be a .kicad_pcb file');
      if (!args.overwrite && await fs.access(output).then(() => true, () => false)) throw new Error(`Refusing to overwrite ${output}`);
      await fs.mkdir(path.dirname(output), { recursive: true });
      const netlist = output.replace(/\.kicad_pcb$/, '.net');
      await runKiCadCli(['sch', 'export', 'netlist', '--format', 'kicadxml', '-o', netlist, path.resolve(args.schPath as string)]);
      return { success: true, data: await pcbFileCommand('build_pcb', { ...args, outputPath: output, netlistPath: netlist }) };
    });
  registry.register({ name: 'add_tracks', description: 'Add explicit copper segments to a saved PCB by net name. Run run_drc after routing.',
    inputSchema: { type: 'object', properties: { pcbPath: { type: 'string' }, outputPath: { type: 'string' }, segments: { type: 'array', minItems: 1, items: {
      type: 'object', properties: { net: { type: 'string', minLength: 1 }, start: point, end: point, width: { type: 'number', exclusiveMinimum: 0 }, layer: { type: 'string' } }, required: ['net', 'start', 'end'],
    } } }, required: ['pcbPath', 'segments'] } }, async args => ({ success: true, data: await pcbFileCommand('add_tracks', args) }));
  registry.register({ name: 'open_project', description: 'Select an existing project for resources and file operations, disconnecting any live bridge. Use connect_to_kicad to control an open PCB editor.',
    inputSchema: { type: 'object', properties: { projectPath: { type: 'string' } }, required: ['projectPath'] } }, async args => {
      const projectPath = path.resolve(args.projectPath as string);
      if (!/\.kicad_(pro|pcb|sch)$/i.test(projectPath)) throw new Error('Expected KiCad project, PCB or schematic path');
      await fs.access(projectPath);
      await getKiCadClient().disconnect();
      getServer().updateState({ currentProjectPath: projectPath, kicadConnected: false });
      return { success: true, data: { projectPath } };
    });
  registry.register({ name: 'save_board', description: 'Save the current live KiCad board to disk', inputSchema: { type: 'object', properties: {} } },
    async () => ({ success: true, data: await getKiCadClient().command('save_board') }));
  registry.register({ name: 'setup_board', description: 'Set rectangular outline and copper layer count on a saved PCB or the live editor. Existing outlines are replaced; layer removal is refused.',
    inputSchema: { type: 'object', properties: { pcbPath: { type: 'string' }, width: { type: 'number', exclusiveMinimum: 0, maximum: 2000 }, height: { type: 'number', exclusiveMinimum: 0, maximum: 2000 }, layers: { type: 'integer', minimum: 2, maximum: 32, multipleOf: 2 }, originX: coordinate, originY: coordinate }, required: ['width', 'height'] } },
    async args => ({ success: true, data: args.pcbPath ? await pcbFileCommand('setup_board', args) : await getKiCadClient().command('setup_board', args) }));
  registry.register({ name: 'install_component_library', description: 'Install supplied KiCad symbols, footprints and optional STEP/WRL models, and register library tables. No external CAD provider account is required.',
    inputSchema: { type: 'object', properties: { symbolPath: { type: 'string' }, footprintPath: { type: 'string' }, modelPaths: { type: 'array', minItems: 1, items: { type: 'string' } }, libraryName: { type: 'string' }, destinationDir: { type: 'string' }, overwrite: { type: 'boolean' } } } },
    async args => ({ success: true, data: await installLibrary(args) }));
  registry.register({ name: 'adjust_from_description', description: 'Apply supported live PCB commands: rotate R1 90 degrees; move C1 to 50, 30; align R1 R2 horizontally; spread capacitors near U1.',
    inputSchema: { type: 'object', properties: { description: { type: 'string' } }, required: ['description'] } }, async (args, context) => {
      if (!context.kicadConnected) throw new Error('Connect to the KiCad PCB editor first');
      const text = (args.description as string).trim();
      const client = getKiCadClient();
      const rotate = text.match(/^rotate\s+([a-z]+\d+)\s+(-?\d+(?:\.\d+)?)\s*(?:degrees?)?$/i);
      if (rotate) { await client.rotateComponent(rotate[1].toUpperCase(), Number(rotate[2])); return { success: true, data: { applied: true, operation: 'rotate', reference: rotate[1] } }; }
      const move = text.match(/^move\s+([a-z]+\d+)\s+(?:to\s+)?(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/i);
      if (move) {
        const component = (await client.getComponents()).find(c => c.reference === move[1].toUpperCase());
        if (!component) throw new Error('Component not found');
        await client.placeComponent(component.reference, { x: Number(move[2]), y: Number(move[3]) }, component.rotation, component.layer);
        return { success: true, data: { applied: true, operation: 'move', reference: component.reference } };
      }
      const align = text.match(/^align\s+((?:[a-z]+\d+[\s,]*)+)\s+(horizontally|vertically)$/i);
      if (align) return alignComponentsHandler({ references: align[1].toUpperCase().match(/[A-Z]+\d+/g), axis: align[2].toLowerCase() === 'horizontally' ? 'horizontal' : 'vertical' }, context);
      const spread = text.match(/^spread\s+(?:out\s+)?(?:the\s+)?(capacitors|resistors|inductors)\s+near\s+([a-z]+\d+)$/i);
      if (spread) {
        const components = await client.getComponents();
        const anchor = components.find(c => c.reference === spread[2].toUpperCase());
        if (!anchor) throw new Error('Anchor component not found');
        const prefix = { capacitors: 'C', resistors: 'R', inductors: 'L' }[spread[1].toLowerCase()]!;
        const selected = components.filter(c => c.reference.startsWith(prefix) && Math.hypot(c.position.x - anchor.position.x, c.position.y - anchor.position.y) <= 30 && c.reference !== anchor.reference);
        if (!selected.length) throw new Error('No matching components within 30 mm of the anchor');
        for (let i = 0; i < selected.length; i++) {
          const c = selected[i];
          await client.placeComponent(c.reference, { x: anchor.position.x + (i - (selected.length - 1) / 2) * 10, y: anchor.position.y + 10 }, c.rotation, c.layer);
        }
        return { success: true, data: { applied: true, operation: 'spread', references: selected.map(c => c.reference) } };
      }
      throw new Error('Unsupported instruction. Use a supported rotate, move, align or spread command with explicit references.');
    });
}
