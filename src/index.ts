#!/usr/bin/env node
/**
 * KiCad MCP Server - Entry Point
 *
 * MCP server for KiCad PCB design automation with natural language control.
 * Enables Claude Desktop to interact with KiCad for component sourcing,
 * schematic generation, auto-routing, and design validation.
 */

import { getServer } from './server.js';
import { logger } from './utils/logger.js';

async function main(): Promise<void> {
  logger.info('KiCad MCP Server starting...');

  try {
    const server = getServer();
    await server.start();

    // Handle graceful shutdown
    const shutdown = async (signal: string) => {
      logger.info(`Received ${signal}, shutting down...`);
      await server.stop();
      process.exit(0);
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.stdin.on('end', () => shutdown('stdin closed'));

  } catch (error) {
    logger.error('Failed to start server', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    process.exit(1);
  }
}

main();
