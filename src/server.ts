/**
 * MCP Server configuration and lifecycle management
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

import { getConfig, Config } from './config.js';
import { logger } from './utils/logger.js';
import { getKiCadClient } from './integrations/kicad/ipc-client.js';
import { stopLocalRouting } from './integrations/freerouting/local.js';
import { toolRegistry, ToolRegistry } from './mcp/tools/index.js';
import { resourceRegistry, ResourceRegistry } from './mcp/resources/index.js';
import { promptRegistry, PromptRegistry } from './mcp/prompts/index.js';

export interface ServerState {
  kicadConnected: boolean;
  currentProjectPath?: string;
  sessionId?: string;
}

export class KiCadMcpServer {
  private server: Server;
  private config: Config;
  private state: ServerState;
  private toolRegistry: ToolRegistry;
  private resourceRegistry: ResourceRegistry;
  private promptRegistry: PromptRegistry;

  constructor() {
    this.config = getConfig();
    this.state = {
      kicadConnected: false,
    };

    this.server = new Server(
      {
        name: 'kicad-mcp-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
          resources: {},
          prompts: {},
        },
      }
    );

    this.toolRegistry = toolRegistry;
    this.resourceRegistry = resourceRegistry;
    this.promptRegistry = promptRegistry;
    getKiCadClient().on('disconnected', () => this.updateState({ kicadConnected: false }));

    this.setupHandlers();
    this.setupErrorHandling();
  }

  private setupHandlers(): void {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      logger.debug('Listing tools');
      return {
        tools: this.toolRegistry.listTools(),
      };
    });

    // Execute a tool
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      logger.info(`Executing tool: ${name}`, { args });

      try {
        const result = await this.toolRegistry.executeTool(name, args || {}, {
          projectPath: this.state.currentProjectPath,
          kicadConnected: this.state.kicadConnected,
          sessionId: this.state.sessionId,
        });

        if (!result.success) {
          return {
            content: [
              {
                type: 'text',
                text: `Error: ${result.error}`,
              },
            ],
            isError: true,
          };
        }

        return {
          content: [
            {
              type: 'text',
              text: typeof result.data === 'string'
                ? result.data
                : JSON.stringify(result.data, null, 2),
            },
          ],
        };
      } catch (error) {
        logger.error(`Tool execution failed: ${name}`, {
          error: error instanceof Error ? error.message : String(error),
        });

        return {
          content: [
            {
              type: 'text',
              text: `Error executing tool: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    });

    // List available resources
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      logger.debug('Listing resources');
      return {
        resources: this.resourceRegistry.listResources(),
      };
    });

    // Read a resource
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      const { uri } = request.params;
      logger.info(`Reading resource: ${uri}`);

      try {
        const content = await this.resourceRegistry.readResource(uri, {
          projectPath: this.state.currentProjectPath,
          kicadConnected: this.state.kicadConnected,
          sessionId: this.state.sessionId,
        });

        return {
          contents: [content],
        };
      } catch (error) {
        logger.error(`Resource read failed: ${uri}`, {
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    });

    // List available prompts
    this.server.setRequestHandler(ListPromptsRequestSchema, async () => {
      logger.debug('Listing prompts');
      return {
        prompts: this.promptRegistry.listPrompts(),
      };
    });

    // Get a prompt
    this.server.setRequestHandler(GetPromptRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      logger.info(`Getting prompt: ${name}`, { args });

      try {
        const prompt = await this.promptRegistry.getPrompt(name, args || {});
        // Cast to satisfy MCP SDK types
        return prompt as unknown as { messages: Array<{ role: string; content: { type: string; text: string } }> };
      } catch (error) {
        logger.error(`Prompt retrieval failed: ${name}`, {
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    });
  }

  private setupErrorHandling(): void {
    this.server.onerror = (error) => {
      logger.error('MCP Server error', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
    };

    process.on('uncaughtException', (error) => {
      logger.error('Uncaught exception', {
        error: error.message,
        stack: error.stack,
      });
      process.exit(1);
    });

    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled rejection', {
        reason: reason instanceof Error ? reason.message : String(reason),
      });
    });
  }

  /**
   * Update server state
   */
  public updateState(updates: Partial<ServerState>): void {
    this.state = { ...this.state, ...updates };
    logger.debug('Server state updated', { state: this.state });
  }

  /**
   * Get current server state
   */
  public getState(): ServerState {
    return { ...this.state };
  }

  /**
   * Get configuration
   */
  public getConfig(): Config {
    return this.config;
  }

  /**
   * Start the server
   */
  public async start(): Promise<void> {
    logger.info('Starting KiCad MCP Server', {
      version: '1.0.0',
      logLevel: this.config.server.logLevel,
      debug: this.config.server.debug,
    });

    const transport = new StdioServerTransport();
    await this.server.connect(transport);

    logger.info('KiCad MCP Server started successfully');
  }

  /**
   * Stop the server
   */
  public async stop(): Promise<void> {
    logger.info('Stopping KiCad MCP Server');
    await getKiCadClient().stop();
    stopLocalRouting();
    await this.server.close();
    logger.info('KiCad MCP Server stopped');
  }
}

// Singleton server instance
let serverInstance: KiCadMcpServer | null = null;

/**
 * Get the server instance (singleton)
 */
export function getServer(): KiCadMcpServer {
  if (!serverInstance) {
    serverInstance = new KiCadMcpServer();
  }
  return serverInstance;
}

/**
 * Reset server (for testing)
 */
export function resetServer(): void {
  serverInstance = null;
}
