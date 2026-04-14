/**
 * Auto-Routing Tools
 *
 * Tools for automatic PCB routing via FreeRouting cloud API.
 */

import { ToolDefinition, ToolHandler } from './index.js';
import { getFreeRoutingClient } from '../../integrations/freerouting/index.js';
import { logger } from '../../utils/logger.js';
import type { RoutingJob } from '../../types/freerouting.js';

// Store for active routing jobs
const activeJobs: Map<string, RoutingJob> = new Map();

// Tool: auto_route_board
export const autoRouteBoardTool: ToolDefinition = {
  name: 'auto_route_board',
  description: 'Automatically route the PCB using the FreeRouting cloud service. Exports DSN, routes via cloud, and imports the routed result.',
  inputSchema: {
    type: 'object',
    properties: {
      maxPasses: {
        type: 'number',
        description: 'Maximum routing passes (1-100)',
        default: 10,
      },
      fanout: {
        type: 'boolean',
        description: 'Enable fanout routing for SMD pads',
        default: true,
      },
      optimize: {
        type: 'boolean',
        description: 'Run optimization after initial routing',
        default: true,
      },
      dsnPath: {
        type: 'string',
        description: 'Optional: Path to existing DSN file (skips export from KiCad)',
      },
    },
  },
};

export const autoRouteBoardHandler: ToolHandler = async (args, context) => {
  const maxPasses = Math.min(Math.max((args.maxPasses as number) || 10, 1), 100);
  const fanout = (args.fanout as boolean) ?? true;
  const optimize = (args.optimize as boolean) ?? true;
  const dsnPath = args.dsnPath as string | undefined;

  const frClient = getFreeRoutingClient();

  try {
    let dsnContent: string;

    if (dsnPath) {
      // Read DSN from file
      const fs = await import('fs/promises');
      dsnContent = await fs.readFile(dsnPath, 'utf-8');
      logger.info('Using DSN file', { path: dsnPath });
    } else {
      // Export DSN from KiCad
      if (!context.kicadConnected) {
        return {
          success: false,
          error: 'KiCad not connected. Please open a project in KiCad first.',
        };
      }

      // For now, return instructions since DSN export needs kicad-cli
      return {
        success: false,
        error: 'DSN export from KiCad requires kicad-cli. Please export manually:\n' +
               '1. In KiCad PCB Editor: File > Export > Specctra DSN\n' +
               '2. Run this tool again with dsnPath parameter',
        data: {
          hint: 'Use: auto_route_board with dsnPath="/path/to/board.dsn"',
        },
      };
    }

    logger.info('Starting FreeRouting job', { maxPasses, fanout, optimize });

    // Create and run routing job
    const result = await frClient.routeBoard(
      dsnContent,
      {
        maxPasses,
        fanoutEnabled: fanout,
        optimizerEnabled: optimize,
      },
      (job) => {
        // Progress callback
        logger.debug('Routing progress', {
          jobId: job.id,
          progress: job.progress,
          status: job.status,
        });
        activeJobs.set(job.id, job);
      }
    );

    if (!result.success) {
      return {
        success: false,
        error: `Routing failed: ${result.job.error || result.job.status}`,
        data: {
          jobId: result.job.id,
          status: result.job.status,
          statistics: result.job.statistics,
        },
      };
    }

    // Save SES output
    const outputPath = dsnPath?.replace('.dsn', '.ses') || 'routed_board.ses';
    const fs = await import('fs/promises');
    await fs.writeFile(outputPath, result.sesContent!);

    const stats = result.job.statistics;

    return {
      success: true,
      data: {
        message: 'Routing completed successfully',
        jobId: result.job.id,
        outputPath,
        statistics: stats ? {
          completion: `${stats.completionPercentage.toFixed(1)}%`,
          routedNets: `${stats.routedNets}/${stats.totalNets}`,
          traceLength: `${(stats.totalTraceLength / 1000).toFixed(2)} mm`,
          viaCount: stats.totalViaCount,
          passes: stats.passes,
          timeSeconds: (stats.timeElapsed / 1000).toFixed(1),
          unroutedNets: stats.unroutedNets,
        } : null,
        nextStep: 'Import the SES file into KiCad: File > Import > Specctra Session',
      },
    };
  } catch (error) {
    logger.error('Auto-routing failed', {
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      success: false,
      error: `Routing failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: get_routing_status
export const getRoutingStatusTool: ToolDefinition = {
  name: 'get_routing_status',
  description: 'Check the status of an active auto-routing job',
  inputSchema: {
    type: 'object',
    properties: {
      jobId: {
        type: 'string',
        description: 'Job ID from a previous auto_route_board call',
      },
    },
    required: ['jobId'],
  },
};

export const getRoutingStatusHandler: ToolHandler = async (args, _context) => {
  const jobId = args.jobId as string;

  const frClient = getFreeRoutingClient();

  try {
    const job = await frClient.getJobStatus(jobId);

    return {
      success: true,
      data: {
        jobId: job.id,
        status: job.status,
        progress: `${job.progress}%`,
        startedAt: job.startedAt?.toISOString(),
        completedAt: job.completedAt?.toISOString(),
        statistics: job.statistics ? frClient.formatStatistics(job.statistics) : null,
        error: job.error,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: `Failed to get status: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: cancel_auto_route
export const cancelAutoRouteTool: ToolDefinition = {
  name: 'cancel_auto_route',
  description: 'Cancel a running auto-routing job',
  inputSchema: {
    type: 'object',
    properties: {
      jobId: {
        type: 'string',
        description: 'Job ID to cancel',
      },
    },
    required: ['jobId'],
  },
};

export const cancelAutoRouteHandler: ToolHandler = async (args, _context) => {
  const jobId = args.jobId as string;

  const frClient = getFreeRoutingClient();

  try {
    await frClient.cancelJob(jobId);
    activeJobs.delete(jobId);

    return {
      success: true,
      data: {
        message: `Job ${jobId} cancelled`,
        jobId,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: `Failed to cancel: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: export_dsn
export const exportDsnTool: ToolDefinition = {
  name: 'export_dsn',
  description: 'Export the current PCB to Specctra DSN format for auto-routing',
  inputSchema: {
    type: 'object',
    properties: {
      outputPath: {
        type: 'string',
        description: 'Output file path for the DSN file',
      },
    },
    required: ['outputPath'],
  },
};

export const exportDsnHandler: ToolHandler = async (args, context) => {
  const outputPath = args.outputPath as string;

  if (!context.kicadConnected) {
    return {
      success: false,
      error: 'KiCad not connected.',
      data: {
        hint: 'DSN export can be done manually in KiCad: File > Export > Specctra DSN',
      },
    };
  }

  // For now, provide instructions for manual export
  return {
    success: true,
    data: {
      message: 'Please export DSN manually from KiCad',
      instructions: [
        '1. In KiCad PCB Editor, go to File > Export > Specctra DSN',
        `2. Save to: ${outputPath}`,
        '3. Then run auto_route_board with the dsnPath parameter',
      ],
      outputPath,
    },
  };
};

// Tool: import_ses
export const importSesTool: ToolDefinition = {
  name: 'import_ses',
  description: 'Import a routed Specctra session (SES) file into KiCad',
  inputSchema: {
    type: 'object',
    properties: {
      sesPath: {
        type: 'string',
        description: 'Path to the SES file from FreeRouting',
      },
    },
    required: ['sesPath'],
  },
};

export const importSesHandler: ToolHandler = async (args, context) => {
  const sesPath = args.sesPath as string;

  if (!context.kicadConnected) {
    return {
      success: false,
      error: 'KiCad not connected.',
      data: {
        hint: 'SES import can be done manually in KiCad: File > Import > Specctra Session',
      },
    };
  }

  // For now, provide instructions for manual import
  return {
    success: true,
    data: {
      message: 'Please import SES manually into KiCad',
      instructions: [
        '1. In KiCad PCB Editor, go to File > Import > Specctra Session',
        `2. Select: ${sesPath}`,
        '3. The routed traces will be added to your PCB',
      ],
      sesPath,
    },
  };
};
