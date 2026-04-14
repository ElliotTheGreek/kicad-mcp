/**
 * Resource registry for MCP resources
 */

import { ToolExecutionContext } from '../../types/mcp.js';
import { logger } from '../../utils/logger.js';

export interface ResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface ResourceContent {
  uri: string;
  mimeType: string;
  text?: string;
  blob?: string;  // Base64 encoded
}

export type ResourceHandler = (
  uri: string,
  context: ToolExecutionContext
) => Promise<ResourceContent>;

interface RegisteredResource {
  definition: ResourceDefinition;
  handler: ResourceHandler;
}

export class ResourceRegistry {
  private resources: Map<string, RegisteredResource> = new Map();

  /**
   * Register a resource
   */
  register(definition: ResourceDefinition, handler: ResourceHandler): void {
    if (this.resources.has(definition.uri)) {
      logger.warn(`Resource already registered: ${definition.uri}, overwriting`);
    }

    this.resources.set(definition.uri, { definition, handler });
    logger.debug(`Resource registered: ${definition.uri}`);
  }

  /**
   * List all resources
   */
  listResources(): ResourceDefinition[] {
    return Array.from(this.resources.values()).map(r => r.definition);
  }

  /**
   * Read a resource
   */
  async readResource(
    uri: string,
    context: ToolExecutionContext
  ): Promise<ResourceContent> {
    const resource = this.resources.get(uri);

    if (!resource) {
      throw new Error(`Unknown resource: ${uri}`);
    }

    try {
      return await resource.handler(uri, context);
    } catch (error) {
      logger.error(`Resource read error: ${uri}`, {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Check if a resource exists
   */
  hasResource(uri: string): boolean {
    return this.resources.has(uri);
  }

  /**
   * Get resource count
   */
  get count(): number {
    return this.resources.size;
  }
}

// Create and export the registry instance
export const resourceRegistry = new ResourceRegistry();

// =============================================================================
// Register resources
// =============================================================================

resourceRegistry.register(
  {
    uri: 'kicad://server/status',
    name: 'Server Status',
    description: 'Current status of the KiCad MCP server',
    mimeType: 'application/json',
  },
  async (_uri, context) => {
    return {
      uri: 'kicad://server/status',
      mimeType: 'application/json',
      text: JSON.stringify({
        connected: context.kicadConnected,
        projectPath: context.projectPath || null,
        sessionId: context.sessionId || null,
        version: '1.0.0',
      }, null, 2),
    };
  }
);

resourceRegistry.register(
  {
    uri: 'kicad://project/current/info',
    name: 'Current Project Info',
    description: 'Metadata about the currently open KiCad project',
    mimeType: 'application/json',
  },
  async (_uri, context) => {
    if (!context.projectPath) {
      return {
        uri: 'kicad://project/current/info',
        mimeType: 'application/json',
        text: JSON.stringify({
          error: 'No project currently open',
          projectPath: null,
        }, null, 2),
      };
    }

    return {
      uri: 'kicad://project/current/info',
      mimeType: 'application/json',
      text: JSON.stringify({
        projectPath: context.projectPath,
        // Will be populated with actual project data
        name: null,
        schematicPath: null,
        boardPath: null,
        libraries: [],
      }, null, 2),
    };
  }
);

resourceRegistry.register(
  {
    uri: 'kicad://project/current/board',
    name: 'Board Properties',
    description: 'Current PCB board dimensions, layers, and settings',
    mimeType: 'application/json',
  },
  async (_uri, context) => {
    if (!context.projectPath) {
      return {
        uri: 'kicad://project/current/board',
        mimeType: 'application/json',
        text: JSON.stringify({
          error: 'No project currently open',
        }, null, 2),
      };
    }

    return {
      uri: 'kicad://project/current/board',
      mimeType: 'application/json',
      text: JSON.stringify({
        // Will be populated with actual board data
        width: null,
        height: null,
        layerCount: null,
        layers: [],
        designRules: null,
      }, null, 2),
    };
  }
);

resourceRegistry.register(
  {
    uri: 'kicad://project/current/components',
    name: 'Component List',
    description: 'All components on the current board with positions',
    mimeType: 'application/json',
  },
  async (_uri, context) => {
    if (!context.projectPath) {
      return {
        uri: 'kicad://project/current/components',
        mimeType: 'application/json',
        text: JSON.stringify({
          error: 'No project currently open',
        }, null, 2),
      };
    }

    return {
      uri: 'kicad://project/current/components',
      mimeType: 'application/json',
      text: JSON.stringify({
        // Will be populated with actual component data
        count: 0,
        components: [],
      }, null, 2),
    };
  }
);

resourceRegistry.register(
  {
    uri: 'kicad://project/current/nets',
    name: 'Net List',
    description: 'Electrical connectivity netlist',
    mimeType: 'application/json',
  },
  async (_uri, context) => {
    if (!context.projectPath) {
      return {
        uri: 'kicad://project/current/nets',
        mimeType: 'application/json',
        text: JSON.stringify({
          error: 'No project currently open',
        }, null, 2),
      };
    }

    return {
      uri: 'kicad://project/current/nets',
      mimeType: 'application/json',
      text: JSON.stringify({
        // Will be populated with actual net data
        count: 0,
        nets: [],
      }, null, 2),
    };
  }
);

resourceRegistry.register(
  {
    uri: 'kicad://project/current/design-rules',
    name: 'Design Rules',
    description: 'Current DRC rule configuration',
    mimeType: 'application/json',
  },
  async (_uri, context) => {
    if (!context.projectPath) {
      return {
        uri: 'kicad://project/current/design-rules',
        mimeType: 'application/json',
        text: JSON.stringify({
          error: 'No project currently open',
        }, null, 2),
      };
    }

    return {
      uri: 'kicad://project/current/design-rules',
      mimeType: 'application/json',
      text: JSON.stringify({
        // Will be populated with actual design rules
        trackWidth: { min: 0.2, default: 0.25 },
        clearance: { min: 0.2, default: 0.2 },
        viaDrill: { min: 0.3, default: 0.4 },
        viaSize: { min: 0.6, default: 0.8 },
      }, null, 2),
    };
  }
);

resourceRegistry.register(
  {
    uri: 'kicad://project/current/drc-report',
    name: 'DRC Report',
    description: 'Latest design rule check results',
    mimeType: 'application/json',
  },
  async (_uri, context) => {
    if (!context.projectPath) {
      return {
        uri: 'kicad://project/current/drc-report',
        mimeType: 'application/json',
        text: JSON.stringify({
          error: 'No project currently open',
        }, null, 2),
      };
    }

    return {
      uri: 'kicad://project/current/drc-report',
      mimeType: 'application/json',
      text: JSON.stringify({
        // Will be populated with actual DRC results
        lastRun: null,
        errors: 0,
        warnings: 0,
        violations: [],
      }, null, 2),
    };
  }
);

resourceRegistry.register(
  {
    uri: 'kicad://capabilities',
    name: 'Server Capabilities',
    description: 'List of available capabilities and integrations',
    mimeType: 'application/json',
  },
  async (_uri, _context) => {
    return {
      uri: 'kicad://capabilities',
      mimeType: 'application/json',
      text: JSON.stringify({
        version: '1.0.0',
        integrations: {
          kicad: {
            minVersion: '9.0',
            features: ['ipc-api', 'cli'],
          },
          nexar: {
            configured: false,  // Will check actual config
            features: ['component-search', 'cad-model-download'],
          },
          freerouting: {
            configured: false,  // Will check actual config
            features: ['auto-routing'],
          },
        },
        toolCategories: [
          'component-search',
          'library-management',
          'project-management',
          'schematic-design',
          'pcb-layout',
          'routing',
          'design-validation',
          'natural-language-adjustments',
          'export',
        ],
      }, null, 2),
    };
  }
);

logger.info(`Resource registry initialized with ${resourceRegistry.count} resources`);
