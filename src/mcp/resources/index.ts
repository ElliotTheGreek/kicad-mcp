/**
 * Resource registry for MCP resources
 */

import { ToolExecutionContext } from '../../types/mcp.js';
import { logger } from '../../utils/logger.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { getConfig, getKiCadCliPath, isNexarConfigured } from '../../config.js';
import { getKiCadClient } from '../../integrations/kicad/ipc-client.js';
import { pcbFileCommand } from '../../integrations/kicad/file-client.js';
import { summarizeReport, fingerprintInputs } from '../../integrations/kicad/cli.js';
import { localRouterPath } from '../../integrations/freerouting/local.js';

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

function registerJson(uri: string, name: string, description: string, read: (context: ToolExecutionContext) => Promise<unknown>) {
  resourceRegistry.register({ uri, name, description, mimeType: 'application/json' }, async (_uri, context) => ({ uri, mimeType: 'application/json', text: JSON.stringify(await read(context), null, 2) }));
}
function basePath(context: ToolExecutionContext): string {
  if (!context.projectPath) throw new Error('No active project. Use open_project or connect_to_kicad.');
  return path.resolve(context.projectPath).replace(/\.kicad_(pro|pcb|sch)$/i, '');
}
registerJson('kicad://server/status', 'Server Status', 'Live server connection and project state', async context => ({
  connected: getKiCadClient().isConnected(), projectPath: context.projectPath || null, sessionId: context.sessionId || null, version: '1.0.0',
}));
registerJson('kicad://project/current/info', 'Current Project Info', 'Actual project paths and metadata', async context => {
  const base = basePath(context);
  const projectPath = base + '.kicad_pro';
  const metadata = existsSync(projectPath) ? JSON.parse(await fs.readFile(projectPath, 'utf8')) : null;
  return { name: path.basename(base), projectPath, schematicPath: base + '.kicad_sch', boardPath: base + '.kicad_pcb', metadata };
});
registerJson('kicad://project/current/board', 'Board Properties', 'Actual board dimensions and item counts', async context => context.kicadConnected
  ? getKiCadClient().getBoardInfo() : pcbFileCommand('inspect_pcb', { pcbPath: basePath(context) + '.kicad_pcb' }));
registerJson('kicad://project/current/components', 'Component List', 'Actual footprint and pad data', async context => {
  const components = context.kicadConnected ? await getKiCadClient().getComponents() : (await pcbFileCommand<{ components: unknown[] }>('inspect_pcb', { pcbPath: basePath(context) + '.kicad_pcb' })).components;
  return { count: components.length, components };
});
registerJson('kicad://project/current/nets', 'Net List', 'Actual board nets', async context => {
  const nets = context.kicadConnected ? await getKiCadClient().getNets() : (await pcbFileCommand<{ nets: unknown[] }>('inspect_pcb', { pcbPath: basePath(context) + '.kicad_pcb' })).nets;
  return { count: nets.length, nets };
});
registerJson('kicad://project/current/design-rules', 'Design Rules', 'Saved project constraints and net classes; unset values remain unset', async context => {
  const file = basePath(context) + '.kicad_pro';
  const project = JSON.parse(await fs.readFile(file, 'utf8'));
  return { source: file, rules: project.board?.design_settings?.rules ?? null, netSettings: project.net_settings ?? null };
});
registerJson('kicad://project/current/drc-report', 'DRC Report', 'Saved DRC results with staleness detection', async context => {
  const base = basePath(context);
  const candidates = await Promise.all([base + '_drc.json', base + '.drc.json'].filter(existsSync).map(async file => ({ file, time: (await fs.stat(file)).mtimeMs })));
  const file = candidates.sort((a, b) => b.time - a.time)[0]?.file;
  if (!file) throw new Error('No DRC report has been generated for this board');
  const report = JSON.parse(await fs.readFile(file, 'utf8'));
  const reportTime = (await fs.stat(file)).mtime;
  let stale = (await fs.stat(base + '.kicad_pcb')).mtimeMs > reportTime.getTime();
  if (existsSync(file + '.inputs.json')) {
    const inputs = JSON.parse(await fs.readFile(file + '.inputs.json', 'utf8')) as Record<string, string>;
    const current = await fingerprintInputs(Object.keys(inputs));
    stale ||= Object.entries(inputs).some(([input, hash]) => current[input] !== hash);
  }
  const summary = summarizeReport(report, 'pcb');
  return { ...summary, passed: !stale && summary.passed, stale, reportPath: file, lastRun: reportTime.toISOString() };
});
registerJson('kicad://capabilities', 'Server Capabilities', 'Detected local and optional account integrations', async () => {
  const config = getConfig();
  return { version: '1.0.0', integrations: {
    kicad: { cli: existsSync(getKiCadCliPath(config)), ipcConnected: getKiCadClient().isConnected() },
    nexar: { configured: isNexarConfigured(config), requiresAccount: true },
    freerouting: { local: existsSync(localRouterPath()), cloudConfigured: !!config.freerouting.apiKey },
  } };
});
