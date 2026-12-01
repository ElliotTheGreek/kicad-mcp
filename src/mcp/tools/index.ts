/**
 * Tool registry for MCP tools
 */

import { ToolExecutionContext, ToolExecutionResult } from '../../types/mcp.js';
import { logger } from '../../utils/logger.js';
import { getConfig, getKiCadCliPath, isNexarConfigured } from '../../config.js';
import { existsSync } from 'node:fs';
import { Ajv, type ValidateFunction } from 'ajv';
import { runKiCadCli, runRuleCheck } from '../../integrations/kicad/cli.js';

// Import tool implementations
import {
  searchComponentsTool, searchComponentsHandler,
  searchByMpnTool, searchByMpnHandler,
  getComponentDetailsTool, getComponentDetailsHandler,
} from './component-search.js';

import {
  autoRouteBoardTool, autoRouteBoardHandler,
  getRoutingStatusTool, getRoutingStatusHandler,
  cancelAutoRouteTool, cancelAutoRouteHandler,
  exportDsnTool, exportDsnHandler,
  importSesTool, importSesHandler,
} from './auto-routing.js';

// Import schematic generation functionality
import { parseCircuitDescription, summarizeParsedCircuit } from '../../nlp/circuit-parser.js';
import { generateSchematic, generateSchematicFromPattern } from '../../generators/schematic-generator.js';
import { CIRCUIT_PATTERNS, getPatternById } from '../../generators/circuit-patterns.js';

// Import PCB layout tools
import {
  placeComponentTool, placeComponentHandler,
  rotateComponentTool, rotateComponentHandler,
  getComponentsTool, getComponentsHandler,
  getBoardInfoTool, getBoardInfoHandler,
  getNetsTool, getNetsHandler,
  autoPlaceComponentsTool, autoPlaceComponentsHandler,
  alignComponentsTool, alignComponentsHandler,
} from './pcb-layout.js';

// Import path utilities
import { normalizePath, validateFilePath, ensureDirectory } from '../../utils/paths.js';

// Import KiCad validator for file generation
import {
  generateUUID,
  escapeKicadString,
  validateKicadContent,
} from '../../utils/kicad-validator.js';

// Import circuit builder tools
import { registerLocalWorkflow } from './local-workflow.js';
import { registerFabricationTools } from './fabrication.js';
import { localRouterPath } from '../../integrations/freerouting/local.js';
import { circuitBuilderTools } from './circuit-builder.js';

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
}

export type ToolHandler = (
  args: Record<string, unknown>,
  context: ToolExecutionContext
) => Promise<ToolExecutionResult>;

interface RegisteredTool {
  definition: ToolDefinition;
  handler: ToolHandler;
  validate: ValidateFunction;
}

export class ToolRegistry {
  private tools: Map<string, RegisteredTool> = new Map();
  private ajv = new Ajv({ strict: false, allErrors: true });

  /**
   * Register a tool
   */
  register(definition: ToolDefinition, handler: ToolHandler): void {
    definition = { ...definition, inputSchema: { additionalProperties: false, ...definition.inputSchema } };
    if (this.tools.has(definition.name)) {
      logger.warn(`Tool already registered: ${definition.name}, overwriting`);
    }

    this.tools.set(definition.name, { definition, handler, validate: this.ajv.compile(definition.inputSchema) });
    logger.debug(`Tool registered: ${definition.name}`);
  }

  /**
   * List all tools
   */
  listTools(): ToolDefinition[] {
    return Array.from(this.tools.values()).map(t => t.definition);
  }

  /**
   * Execute a tool
   */
  async executeTool(
    name: string,
    args: Record<string, unknown>,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResult> {
    const tool = this.tools.get(name);

    if (!tool) {
      return {
        success: false,
        error: `Unknown tool: ${name}`,
      };
    }

    const startTime = Date.now();

    try {
      if (!tool.validate(args)) {
        return { success: false, error: `Invalid arguments: ${this.ajv.errorsText(tool.validate.errors)}` };
      }
      const result = await tool.handler(args, context);
      result.duration = Date.now() - startTime;
      return result;
    } catch (error) {
      logger.error(`Tool execution error: ${name}`, {
        error: error instanceof Error ? error.message : String(error),
      });

      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        duration: Date.now() - startTime,
      };
    }
  }

  /**
   * Check if a tool exists
   */
  hasTool(name: string): boolean {
    return this.tools.has(name);
  }

  /**
   * Get tool count
   */
  get count(): number {
    return this.tools.size;
  }
}

// Create and export the registry instance
export const toolRegistry = new ToolRegistry();

// Import KiCad client for connection
import { getKiCadClient } from '../../integrations/kicad/index.js';
import { getServer } from '../../server.js';

// =============================================================================
// Register Server Status Tool
// =============================================================================

toolRegistry.register(
  {
    name: 'get_server_status',
    description: 'Get the current status of the KiCad MCP server, connection state, and configured integrations',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  async (_args, context) => {
    const config = getConfig();
    return {
      success: true,
      data: {
        version: '1.0.0',
        kicadConnected: context.kicadConnected,
        projectPath: context.projectPath || null,
        sessionId: context.sessionId || null,
        integrations: {
          nexar: isNexarConfigured(config),
          freerouting: existsSync(localRouterPath()),
          kicadCli: existsSync(getKiCadCliPath(config)),
        },
        capabilities: [
          'component-search',
          'library-management',
          'project-management',
          'schematic-design',
          'pcb-layout',
          'auto-routing',
          'design-validation',
          'natural-language-adjustments',
          'export',
        ],
        hint: context.kicadConnected
          ? 'KiCad is connected and ready'
          : 'Use connect_to_kicad tool to connect to a running KiCad instance',
      },
    };
  }
);

// =============================================================================
// Register KiCad Connection Tool
// =============================================================================

toolRegistry.register(
  {
    name: 'connect_to_kicad',
    description: 'Connect to a running KiCad instance via IPC API. KiCad 9+ must be running with IPC API enabled.',
    inputSchema: {
      type: 'object',
      properties: {
        socketPath: {
          type: 'string',
          description: 'Optional: Custom IPC socket path (auto-detected if not provided)',
        },
      },
    },
  },
  async (args, _context) => {
    try {
      const client = getKiCadClient();

      logger.info('Attempting to connect to KiCad...');

      const connected = await client.connect(args.socketPath as string | undefined);

      if (connected) {
        // Update server state
        const server = getServer();
        server.updateState({ kicadConnected: true });

        // Try to get board info
        const boardInfo = await client.getBoardInfo().catch(() => null);
        if (boardInfo?.path) server.updateState({ currentProjectPath: boardInfo.path });

        return {
          success: true,
          data: {
            message: 'Successfully connected to KiCad!',
            connected: true,
            boardInfo: boardInfo || 'No board currently open',
          },
        };
      } else {
        return {
          success: false,
          error: 'Failed to connect to KiCad',
          hint: 'Make sure KiCad 9+ is running and IPC API is enabled (Edit → Preferences → Common → API)',
        };
      }
    } catch (error) {
      return {
        success: false,
        error: `Connection failed: ${error instanceof Error ? error.message : String(error)}`,
        hint: 'Ensure KiCad 9+ is running with IPC API enabled. Verify python/.venv contains kicad-python.',
        troubleshooting: [
          '1. Open KiCad 9+',
          '2. Go to Edit → Preferences → Common → API',
          '3. Enable "Enable IPC API"',
          '4. Restart KiCad',
          '5. Try this command again',
        ],
      };
    }
  }
);

toolRegistry.register(
  {
    name: 'disconnect_from_kicad',
    description: 'Disconnect from the KiCad IPC API',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  async (_args, _context) => {
    try {
      const client = getKiCadClient();
      await client.disconnect();

      // Update server state
      const server = getServer();
      server.updateState({ kicadConnected: false });

      return {
        success: true,
        data: {
          message: 'Disconnected from KiCad',
          connected: false,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: `Disconnect failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
);

// =============================================================================
// Register Component Search Tools (Nexar API)
// =============================================================================

toolRegistry.register(searchComponentsTool, searchComponentsHandler);
toolRegistry.register(searchByMpnTool, searchByMpnHandler);
toolRegistry.register(getComponentDetailsTool, getComponentDetailsHandler);


// =============================================================================
// Register Project Management Tools
// =============================================================================

toolRegistry.register(
  {
    name: 'list_projects',
    description: 'List KiCad projects in a directory',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Directory path to search for projects (defaults to user documents)',
        },
        recursive: {
          type: 'boolean',
          description: 'Search subdirectories recursively',
          default: false,
        },
      },
    },
  },
  async (args, _context) => {
    const searchPath = args.path as string || process.env.HOME || process.env.USERPROFILE || '.';
    const recursive = args.recursive as boolean || false;

    try {
      const fs = await import('fs/promises');
      const path = await import('path');

      const projects: Array<{ name: string; path: string; modified: string }> = [];

      async function scanDir(dir: string, depth: number = 0): Promise<void> {
        if (!recursive && depth > 0) return;
        if (depth > 5) return; // Max depth

        try {
          const entries = await fs.readdir(dir, { withFileTypes: true });

          for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);

            if (entry.isFile() && entry.name.endsWith('.kicad_pro')) {
              const stat = await fs.stat(fullPath);
              projects.push({
                name: entry.name.replace('.kicad_pro', ''),
                path: fullPath,
                modified: stat.mtime.toISOString(),
              });
            } else if (entry.isDirectory() && !entry.name.startsWith('.')) {
              await scanDir(fullPath, depth + 1);
            }
          }
        } catch (error) {
          if (depth === 0) throw error;
          // Skip inaccessible subdirectories.
        }
      }

      await scanDir(searchPath);

      // Sort by modification date (newest first)
      projects.sort((a, b) => new Date(b.modified).getTime() - new Date(a.modified).getTime());

      return {
        success: true,
        data: {
          searchPath,
          recursive,
          count: projects.length,
          projects: projects.slice(0, 20), // Limit to 20
        },
      };
    } catch (error) {
      return {
        success: false,
        error: `Failed to list projects: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
);

toolRegistry.register(
  {
    name: 'create_project',
    description: 'Create a new KiCad project with schematic and PCB files',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Project name',
        },
        path: {
          type: 'string',
          description: 'Directory path where to create the project',
        },
      },
      required: ['name', 'path'],
    },
  },
  async (args, _context) => {
    const name = args.name as string;
    const basePath = args.path as string;

    if (!/^[A-Za-z0-9][A-Za-z0-9 _-]*$/.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) {
      return { success: false, error: 'Project name must be a safe directory name (letters, digits, spaces, underscores or hyphens).' };
    }

    try {
      const fs = await import('fs/promises');
      const path = await import('path');

      const projectDir = path.join(basePath, name);
      const projectFile = path.join(projectDir, `${name}.kicad_pro`);
      const schFile = path.join(projectDir, `${name}.kicad_sch`);
      const pcbFile = path.join(projectDir, `${name}.kicad_pcb`);

      // Create project directory
      await fs.mkdir(basePath, { recursive: true });
      await fs.mkdir(projectDir); // Refuse to overwrite an existing project.

      // Create minimal project file
      const projectContent = JSON.stringify({
        meta: {
          filename: `${name}.kicad_pro`,
          version: 1,
        },
        project: {
          name: name,
        },
      }, null, 2);

      await fs.writeFile(projectFile, projectContent);

      // Create empty schematic with validated content
      // IMPORTANT: No comments (;;, //, #) allowed in KiCad files!
      const schUUID = generateUUID();
      const schContent = `(kicad_sch (version 20231120) (generator "kicad-mcp-server")
  (uuid "${schUUID}")
  (paper "A4")
  (title_block
    (title "${escapeKicadString(name)}")
    (date "${new Date().toISOString().split('T')[0]}")
    (comment 1 "Generated by kicad-mcp-server")
  )
  (lib_symbols)
  (sheet_instances
    (path "/"
      (page "1")
    )
  )
  (symbol_instances)
)`;
      await fs.writeFile(schFile, schContent);

      // Create empty PCB with validated content
      // IMPORTANT: Layer names must be quoted! NO 'center' justify allowed!
      const pcbContent = `(kicad_pcb (version 20231014) (generator "kicad-mcp-server")
  (general
    (thickness 1.6)
    (legacy_teardrops no)
  )
  (paper "A4")
  (title_block
    (title "${escapeKicadString(name)}")
    (date "${new Date().toISOString().split('T')[0]}")
    (comment 1 "Generated by kicad-mcp-server")
  )
  (layers
    (0 "F.Cu" signal)
    (31 "B.Cu" signal)
    (32 "B.Adhes" user "B.Adhesive")
    (33 "F.Adhes" user "F.Adhesive")
    (34 "B.Paste" user)
    (35 "F.Paste" user)
    (36 "B.SilkS" user "B.Silkscreen")
    (37 "F.SilkS" user "F.Silkscreen")
    (38 "B.Mask" user)
    (39 "F.Mask" user)
    (40 "Dwgs.User" user "User.Drawings")
    (41 "Cmts.User" user "User.Comments")
    (42 "Eco1.User" user "User.Eco1")
    (43 "Eco2.User" user "User.Eco2")
    (44 "Edge.Cuts" user)
    (45 "Margin" user)
    (46 "B.CrtYd" user "B.Courtyard")
    (47 "F.CrtYd" user "F.Courtyard")
    (48 "B.Fab" user)
    (49 "F.Fab" user)
  )
  (setup
    (pad_to_mask_clearance 0)
    (allow_soldermask_bridges_in_footprints no)
    (pcbplotparams
      (layerselection 0x00010fc_ffffffff)
      (plot_on_all_layers_selection 0x0000000_00000000)
      (disableapertmacros no)
      (usegerberextensions no)
      (usegerberattributes yes)
      (usegerberadvancedattributes yes)
      (creategerberjobfile yes)
      (dashed_line_dash_ratio 12.000000)
      (dashed_line_gap_ratio 3.000000)
      (svgprecision 4)
      (plotframeref no)
      (viasonmask no)
      (mode 1)
      (useauxorigin no)
      (hpglpennumber 1)
      (hpglpenspeed 20)
      (hpglpendiameter 15.000000)
      (pdf_front_fp_property_popups yes)
      (pdf_back_fp_property_popups yes)
      (dxfpolygonmode yes)
      (dxfimperialunits yes)
      (dxfusepcbnewfont yes)
      (psnegative no)
      (psa4output no)
      (plotreference yes)
      (plotvalue yes)
      (plotfptext yes)
      (plotinvisibletext no)
      (sketchpadsonfab no)
      (subtractmaskfromsilk no)
      (outputformat 1)
      (mirror no)
      (drillshape 1)
      (scaleselection 1)
      (outputdirectory "")
    )
  )
  (net 0 "")
)`;
      await fs.writeFile(pcbFile, pcbContent);

      // Validate generated content
      const schValidation = validateKicadContent(schContent, 'schematic');
      const pcbValidation = validateKicadContent(pcbContent, 'pcb');

      const validationWarnings: string[] = [];
      if (!schValidation.valid) {
        validationWarnings.push(`Schematic: ${schValidation.errors.map(e => e.message).join(', ')}`);
      }
      if (!pcbValidation.valid) {
        validationWarnings.push(`PCB: ${pcbValidation.errors.map(e => e.message).join(', ')}`);
      }

      return {
        success: true,
        data: {
          message: `Project "${name}" created successfully`,
          projectDir,
          files: {
            project: projectFile,
            schematic: schFile,
            pcb: pcbFile,
          },
          validation: validationWarnings.length > 0 ? validationWarnings : 'All files validated successfully',
          nextStep: `Open ${projectFile} in KiCad to start designing`,
          formatNotes: [
            'Files follow KiCad format specification',
            'No comments (;;, //, #) in generated files',
            'All UUIDs are valid 8-4-4-4-12 format',
            'Layer names are properly quoted',
          ],
        },
      };
    } catch (error) {
      return {
        success: false,
        error: `Failed to create project: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
);

// =============================================================================
// Register Auto-Routing Tools (FreeRouting API)
// =============================================================================

toolRegistry.register(autoRouteBoardTool, autoRouteBoardHandler);
toolRegistry.register(getRoutingStatusTool, getRoutingStatusHandler);
toolRegistry.register(cancelAutoRouteTool, cancelAutoRouteHandler);
toolRegistry.register(exportDsnTool, exportDsnHandler);
toolRegistry.register(importSesTool, importSesHandler);

// =============================================================================
// Register Schematic Generation Tools
// =============================================================================

toolRegistry.register(
  {
    name: 'list_circuit_patterns',
    description: 'List available circuit pattern templates for schematic generation',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'Filter by category (power, protection, analog, digital)',
        },
      },
    },
  },
  async (args, _context) => {
    const category = args.category as string | undefined;

    let patterns = CIRCUIT_PATTERNS;
    if (category) {
      patterns = patterns.filter((p) => p.category === category);
    }

    return {
      success: true,
      data: {
        count: patterns.length,
        categories: [...new Set(CIRCUIT_PATTERNS.map((p) => p.category))],
        patterns: patterns.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          category: p.category,
          keywords: p.keywords.slice(0, 5),
          parameters: p.parameters.map((param) => ({
            name: param.name,
            type: param.type,
            unit: param.unit,
            default: param.default,
          })),
        })),
      },
    };
  }
);

toolRegistry.register(
  {
    name: 'generate_schematic_from_description',
    description: 'Generate a KiCad schematic from a natural language circuit description. Analyzes the description, finds matching patterns, and creates a .kicad_sch file.',
    inputSchema: {
      type: 'object',
      properties: {
        description: {
          type: 'string',
          description: 'Natural language description of the circuit (e.g., "LED driver for 350mA with 12V input", "5V to 3.3V voltage regulator with 500mA output")',
        },
        outputPath: {
          type: 'string',
          description: 'Path where to save the generated .kicad_sch file',
        },
        parameters: {
          type: 'object',
          description: 'Optional parameter overrides (e.g., { inputVoltage: 12, ledCurrent: 20 })',
        },
      },
      required: ['description', 'outputPath'],
    },
  },
  async (args, _context) => {
    const description = args.description as string;
    const outputPath = args.outputPath as string;
    const paramOverrides = args.parameters as Record<string, number | string> || {};

    try {
      // Parse the circuit description
      const parsed = parseCircuitDescription(description);

      // Merge parameter overrides
      for (const [key, value] of Object.entries(paramOverrides)) {
        parsed.parameterValues[key] = value;
      }

      // Generate the schematic
      const result = generateSchematic(parsed, outputPath);

      // Write the file
      const fs = await import('fs/promises');
      const path = await import('path');

      // Ensure directory exists
      await fs.mkdir(path.dirname(outputPath), { recursive: true });
      await fs.writeFile(outputPath, result.content);

      return {
        success: true,
        data: {
          message: 'Schematic generated successfully',
          outputPath: result.filename,
          analysis: summarizeParsedCircuit(parsed),
          metadata: result.metadata,
          statistics: {
            symbolCount: result.symbols.length,
            wireCount: result.wires.length,
            powerSymbolCount: result.powerSymbols.length,
          },
          warnings: parsed.warnings,
          nextSteps: [
            `Open ${outputPath} in KiCad Schematic Editor`,
            'Review and adjust component values',
            'Add any missing connections',
            'Run ERC to validate the design',
          ],
        },
      };
    } catch (error) {
      return {
        success: false,
        error: `Failed to generate schematic: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
);

toolRegistry.register(
  {
    name: 'generate_schematic_from_pattern',
    description: 'Generate a schematic from a specific circuit pattern template with custom parameters',
    inputSchema: {
      type: 'object',
      properties: {
        patternId: {
          type: 'string',
          description: 'Pattern ID from list_circuit_patterns (e.g., "led_driver_resistor", "linear_regulator_78xx")',
        },
        parameters: {
          type: 'object',
          description: 'Parameter values for the pattern (e.g., { supplyVoltage: 12, ledCurrent: 20, ledVf: 2.1 })',
        },
        outputPath: {
          type: 'string',
          description: 'Path where to save the generated .kicad_sch file',
        },
      },
      required: ['patternId', 'outputPath'],
    },
  },
  async (args, _context) => {
    const patternId = args.patternId as string;
    const parameters = args.parameters as Record<string, number | string> || {};
    const outputPath = args.outputPath as string;

    try {
      // Get the pattern
      const pattern = getPatternById(patternId);
      if (!pattern) {
        return {
          success: false,
          error: `Pattern not found: ${patternId}`,
          hint: 'Use list_circuit_patterns to see available patterns',
        };
      }

      // Validate required parameters
      const missingParams: string[] = [];
      for (const param of pattern.parameters) {
        if (param.default === undefined && parameters[param.name] === undefined) {
          missingParams.push(param.name);
        }
      }

      if (missingParams.length > 0) {
        return {
          success: false,
          error: `Missing required parameters: ${missingParams.join(', ')}`,
          hint: 'Provide all required parameters or use defaults',
          pattern: {
            id: pattern.id,
            name: pattern.name,
            parameters: pattern.parameters.map((p) => ({
              name: p.name,
              type: p.type,
              unit: p.unit,
              default: p.default,
              min: p.min,
              max: p.max,
            })),
          },
        };
      }

      // Generate the schematic
      const result = generateSchematicFromPattern(pattern, parameters, outputPath);

      // Write the file
      const fs = await import('fs/promises');
      const path = await import('path');

      await fs.mkdir(path.dirname(outputPath), { recursive: true });
      await fs.writeFile(outputPath, result.content);

      return {
        success: true,
        data: {
          message: `Schematic generated from pattern: ${pattern.name}`,
          outputPath: result.filename,
          pattern: {
            id: pattern.id,
            name: pattern.name,
            description: pattern.description,
          },
          parameters,
          statistics: {
            symbolCount: result.symbols.length,
            wireCount: result.wires.length,
            powerSymbolCount: result.powerSymbols.length,
          },
          nextSteps: [
            `Open ${outputPath} in KiCad Schematic Editor`,
            'Review calculated component values',
            'Run ERC to validate the design',
          ],
        },
      };
    } catch (error) {
      return {
        success: false,
        error: `Failed to generate schematic: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
);

toolRegistry.register(
  {
    name: 'parse_circuit_description',
    description: 'Analyze a natural language circuit description without generating a schematic. Returns detected components, specifications, and matching patterns.',
    inputSchema: {
      type: 'object',
      properties: {
        description: {
          type: 'string',
          description: 'Natural language description of the circuit',
        },
      },
      required: ['description'],
    },
  },
  async (args, _context) => {
    const description = args.description as string;

    const parsed = parseCircuitDescription(description);

    return {
      success: true,
      data: {
        summary: summarizeParsedCircuit(parsed),
        parsed: {
          confidence: parsed.confidence,
          detectedPurpose: parsed.detectedPurpose,
          specifications: parsed.specifications,
          components: parsed.components,
          matchingPatterns: parsed.matchingPatterns.slice(0, 5).map((m) => ({
            patternId: m.pattern.id,
            patternName: m.pattern.name,
            score: m.score,
          })),
          suggestedPattern: parsed.suggestedPattern ? {
            id: parsed.suggestedPattern.id,
            name: parsed.suggestedPattern.name,
            description: parsed.suggestedPattern.description,
          } : null,
          parameterValues: parsed.parameterValues,
          warnings: parsed.warnings,
        },
      },
    };
  }
);

// =============================================================================
// Register PCB Layout Tools
// =============================================================================

toolRegistry.register(placeComponentTool, placeComponentHandler);
toolRegistry.register(rotateComponentTool, rotateComponentHandler);
toolRegistry.register(getComponentsTool, getComponentsHandler);
toolRegistry.register(getBoardInfoTool, getBoardInfoHandler);
toolRegistry.register(getNetsTool, getNetsHandler);
toolRegistry.register(autoPlaceComponentsTool, autoPlaceComponentsHandler);
toolRegistry.register(alignComponentsTool, alignComponentsHandler);


// =============================================================================
// Register Validation Tools
// =============================================================================

toolRegistry.register(
  {
    name: 'run_drc',
    description: 'Run Design Rule Check on the current PCB using kicad-cli',
    inputSchema: {
      type: 'object',
      properties: {
        pcbPath: {
          type: 'string',
          description: 'Path to the .kicad_pcb file',
        },
        reportPath: {
          type: 'string',
          description: 'Path to save the DRC report (JSON format)',
        },
      },
      required: ['pcbPath'],
    },
  },
  async (args, _context) => {
    const rawPcbPath = args.pcbPath as string;
    const rawReportPath = args.reportPath as string | undefined;

    // Normalize paths for Windows
    const pcbPath = normalizePath(rawPcbPath);
    const reportPath = rawReportPath
      ? normalizePath(rawReportPath)
      : undefined;

    // Validate PCB file exists
    const validation = await validateFilePath(pcbPath, '.kicad_pcb');
    if (!validation.valid) {
      return {
        success: false,
        error: validation.error,
        hint: 'Provide a valid path to a .kicad_pcb file on this machine',
      };
    }

    try {
      return { success: true, data: await runRuleCheck('pcb', pcbPath, reportPath) };
    } catch (error) {
      return { success: false, error: `DRC failed: ${error instanceof Error ? error.message : String(error)}` };
    }
  }
);

// =============================================================================
// Register Export Tools
// =============================================================================

toolRegistry.register(
  {
    name: 'export_gerber',
    description: 'Export Gerber fabrication files from the PCB using kicad-cli',
    inputSchema: {
      type: 'object',
      properties: {
        pcbPath: {
          type: 'string',
          description: 'Path to the .kicad_pcb file',
        },
        outputDir: {
          type: 'string',
          description: 'Output directory for Gerber files',
        },
      },
      required: ['pcbPath', 'outputDir'],
    },
  },
  async (args, _context) => {
    const rawPcbPath = args.pcbPath as string;
    const rawOutputDir = args.outputDir as string;

    // Normalize paths for Windows
    const pcbPath = normalizePath(rawPcbPath);
    const outputDir = normalizePath(rawOutputDir);

    // Validate PCB file exists
    const validation = await validateFilePath(pcbPath, '.kicad_pcb');
    if (!validation.valid) {
      return {
        success: false,
        error: validation.error,
        hint: 'Provide a valid path to a .kicad_pcb file on this machine',
      };
    }

    try {
      const fs = await import('fs/promises');
      const dirResult = await ensureDirectory(outputDir);
      if (!dirResult.success) return { success: false, error: dirResult.error };
      await runKiCadCli(['pcb', 'export', 'gerbers', '--check-zones', '--output', outputDir + '/', pcbPath]);
      await runKiCadCli(['pcb', 'export', 'drill', '--output', outputDir + '/', pcbPath]);

      // List generated files
      const files = await fs.readdir(outputDir);

      return {
        success: true,
        data: {
          message: 'Gerber export completed',
          pcbPath,
          outputDir,
          files,
          fileCount: files.length,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: `Gerber export failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
);

toolRegistry.register(
  {
    name: 'export_bom',
    description: 'Export Bill of Materials from the schematic using kicad-cli',
    inputSchema: {
      type: 'object',
      properties: {
        schPath: {
          type: 'string',
          description: 'Path to the .kicad_sch file',
        },
        outputPath: {
          type: 'string',
          description: 'Output file path (CSV format)',
        },
      },
      required: ['schPath', 'outputPath'],
    },
  },
  async (args, _context) => {
    const rawSchPath = args.schPath as string;
    const rawOutputPath = args.outputPath as string;

    // Normalize paths for Windows
    const schPath = normalizePath(rawSchPath);
    const outputPath = normalizePath(rawOutputPath);

    // Validate schematic file exists
    const validation = await validateFilePath(schPath, '.kicad_sch');
    if (!validation.valid) {
      return {
        success: false,
        error: validation.error,
        hint: 'Provide a valid path to a .kicad_sch file on this machine',
      };
    }

    try {
      const path = await import('node:path');
      if (path.resolve(outputPath) === path.resolve(schPath)) throw new Error('BOM output must differ from source schematic');
      await ensureDirectory(path.dirname(outputPath));
      await runKiCadCli(['sch', 'export', 'bom', '--output', outputPath, schPath]);

      // Read the BOM
      const fs = await import('fs/promises');
      const bomContent = await fs.readFile(outputPath, 'utf-8');
      const lines = bomContent.trim().split('\n');

      return {
        success: true,
        data: {
          message: 'BOM export completed',
          schPath,
          outputPath,
          lineCount: lines.length,
          preview: lines.slice(0, 10).join('\n'),
        },
      };
    } catch (error) {
      return {
        success: false,
        error: `BOM export failed: ${error instanceof Error ? error.message : String(error)}`,
        hint: 'Make sure kicad-cli is installed and in your PATH. On Windows, add C:\\Program Files\\KiCad\\9.0\\bin to your PATH.',
      };
    }
  }
);

// =============================================================================
// Additional local workflows
// =============================================================================


// =============================================================================
// Register Circuit Builder Tools (Semantic Circuit Definition API)
// =============================================================================

for (const tool of circuitBuilderTools) {
  toolRegistry.register(tool.definition, tool.handler);
}


toolRegistry.register({
  name: 'run_erc', description: 'Run KiCad electrical rule checking on a saved schematic. Returns all violations and explicit passed status.',
  inputSchema: { type: 'object', properties: { schPath: { type: 'string' }, reportPath: { type: 'string' } }, required: ['schPath'] },
}, async args => ({ success: true, data: await runRuleCheck('sch', args.schPath as string, args.reportPath as string | undefined) }));

toolRegistry.register({
  name: 'export_netlist', description: 'Export actual KiCad electrical connectivity as an XML netlist for inspection and PCB generation.',
  inputSchema: { type: 'object', properties: { schPath: { type: 'string' }, outputPath: { type: 'string' } }, required: ['schPath', 'outputPath'] },
}, async args => {
  const path = await import('node:path');
  if (path.resolve(args.outputPath as string) === path.resolve(args.schPath as string)) throw new Error('Netlist output must differ from source schematic');
  await ensureDirectory(path.dirname(args.outputPath as string));
  await runKiCadCli(['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', args.outputPath as string, args.schPath as string]);
  return { success: true, data: { outputPath: args.outputPath } };
});

registerLocalWorkflow(toolRegistry);
registerFabricationTools(toolRegistry);

logger.info(`Tool registry initialized with ${toolRegistry.count} tools`);
