import type { ToolDefinition, ToolHandler } from './index.js';
import { getKiCadClient } from '../../integrations/kicad/ipc-client.js';
import { pcbFileCommand } from '../../integrations/kicad/file-client.js';
import { startLocalRouting, getLocalRoutingStatus, cancelLocalRouting } from '../../integrations/freerouting/local.js';
import path from 'node:path';
import fs from 'node:fs/promises';

export const autoRouteBoardTool: ToolDefinition = {
  name: 'auto_route_board', description: 'Start local, account-free Freerouting. Returns a job ID immediately; poll get_routing_status. Saved boards may be imported and DRC checked on completion.',
  inputSchema: { type: 'object', properties: {
    pcbPath: { type: 'string' }, dsnPath: { type: 'string' }, maxPasses: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
    fanout: { type: 'boolean', default: true }, optimize: { type: 'boolean', default: true },
    importResult: { type: 'boolean', description: 'Import into the saved pcbPath on completion; defaults true for saved boards. Use import_ses for a live editor.' },
    timeoutMs: { type: 'integer', minimum: 100, maximum: 3600000 },
  } },
};
export const autoRouteBoardHandler: ToolHandler = async (args, context) => {
  let pcbPath = args.pcbPath as string | undefined;
  let dsnPath = args.dsnPath as string | undefined;
  let live = false;
  if (!pcbPath && !dsnPath) {
    if (!context.kicadConnected) throw new Error('Provide pcbPath or dsnPath, or connect to a live PCB');
    const client = getKiCadClient();
    await client.command('save_board');
    pcbPath = (await client.getBoardInfo()).path;
    live = true;
  }
  if (!dsnPath) {
    dsnPath = path.join(path.dirname(pcbPath!), '.mcp-routing', path.basename(pcbPath!, '.kicad_pcb') + '.dsn');
    await pcbFileCommand('export_dsn', { pcbPath, outputPath: dsnPath });
  }
  const job = await startLocalRouting({ dsnPath, pcbPath, importResult: !live && (args.importResult as boolean ?? !!pcbPath),
    maxPasses: args.maxPasses as number | undefined, fanout: args.fanout as boolean | undefined,
    optimize: args.optimize as boolean | undefined, timeoutMs: args.timeoutMs as number | undefined });
  return { success: true, data: { ...job, jobId: job.id, backend: 'local', nextStep: live ? 'Poll get_routing_status, then call import_ses on the live editor' : 'Poll get_routing_status for result and DRC' } };
};
export const getRoutingStatusTool: ToolDefinition = {
  name: 'get_routing_status', description: 'Read status, logs, output path and validation of a local routing job',
  inputSchema: { type: 'object', properties: { jobId: { type: 'string' } }, required: ['jobId'] },
};
export const getRoutingStatusHandler: ToolHandler = async args => ({ success: true, data: getLocalRoutingStatus(args.jobId as string) });
export const cancelAutoRouteTool: ToolDefinition = {
  name: 'cancel_auto_route', description: 'Cancel an active local router process, retaining existing board files',
  inputSchema: { type: 'object', properties: { jobId: { type: 'string' } }, required: ['jobId'] },
};
export const cancelAutoRouteHandler: ToolHandler = async args => ({ success: true, data: cancelLocalRouting(args.jobId as string) });
export const exportDsnTool: ToolDefinition = {
  name: 'export_dsn', description: 'Export real Specctra DSN from a saved PCB or the live KiCad editor',
  inputSchema: { type: 'object', properties: { pcbPath: { type: 'string' }, outputPath: { type: 'string' } }, required: ['outputPath'] },
};
export const exportDsnHandler: ToolHandler = async (args, context) => {
  if (args.pcbPath) return { success: true, data: await pcbFileCommand('export_dsn', args) };
  if (!context.kicadConnected) throw new Error('Provide pcbPath or connect to a live PCB');
  await getKiCadClient().exportDSN(path.resolve(args.outputPath as string));
  return { success: true, data: { outputPath: args.outputPath } };
};
export const importSesTool: ToolDefinition = {
  name: 'import_ses', description: 'Import Specctra routes into a saved PCB or the live editor, preserving a backup',
  inputSchema: { type: 'object', properties: { pcbPath: { type: 'string' }, sesPath: { type: 'string' }, outputPath: { type: 'string' } }, required: ['sesPath'] },
};
export const importSesHandler: ToolHandler = async (args, context) => {
  await fs.access(args.sesPath as string);
  if (args.pcbPath) return { success: true, data: await pcbFileCommand('import_ses', args) };
  if (!context.kicadConnected) throw new Error('Provide pcbPath or connect to a live PCB');
  await getKiCadClient().importSES(path.resolve(args.sesPath as string));
  return { success: true, data: await getKiCadClient().getBoardInfo() };
};
