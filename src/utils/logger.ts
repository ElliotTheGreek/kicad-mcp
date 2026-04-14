/**
 * Logging utility for KiCad MCP Server
 */

import winston from 'winston';
import { getConfig } from '../config.js';

const { combine, timestamp, printf, errors } = winston.format;

// Custom format for MCP stderr (no colors)
const mcpFormat = printf(({ level, message, timestamp: ts, stack, ...meta }) => {
  let output = `${ts} [${level.toUpperCase()}]: ${message}`;

  if (stack) {
    output += `\n${stack}`;
  }

  if (Object.keys(meta).length > 0) {
    output += ` ${JSON.stringify(meta)}`;
  }

  return output;
});

/**
 * Create logger instance
 */
function createLogger(): winston.Logger {
  const config = getConfig();

  const transports: winston.transport[] = [
    // Write to stderr for MCP compatibility (stdout is for MCP protocol)
    new winston.transports.Stream({
      stream: process.stderr,
      format: combine(
        timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        errors({ stack: true }),
        mcpFormat
      ),
    }),
  ];

  // Add file transport in debug mode
  if (config.server.debug) {
    transports.push(
      new winston.transports.File({
        filename: 'kicad-mcp-error.log',
        level: 'error',
        format: combine(
          timestamp(),
          errors({ stack: true }),
          winston.format.json()
        ),
      }),
      new winston.transports.File({
        filename: 'kicad-mcp.log',
        format: combine(
          timestamp(),
          errors({ stack: true }),
          winston.format.json()
        ),
      })
    );
  }

  return winston.createLogger({
    level: config.server.logLevel,
    transports,
  });
}

// Singleton logger instance
let loggerInstance: winston.Logger | null = null;

/**
 * Get the logger instance (singleton)
 */
export function getLogger(): winston.Logger {
  if (!loggerInstance) {
    loggerInstance = createLogger();
  }
  return loggerInstance;
}

/**
 * Reset logger (for testing)
 */
export function resetLogger(): void {
  loggerInstance = null;
}

/**
 * Log with structured data
 */
export function log(
  level: 'debug' | 'info' | 'warn' | 'error',
  message: string,
  meta?: Record<string, unknown>
): void {
  const logger = getLogger();
  logger.log(level, message, meta);
}

/**
 * Convenience methods
 */
export const logger = {
  debug: (message: string, meta?: Record<string, unknown>) => log('debug', message, meta),
  info: (message: string, meta?: Record<string, unknown>) => log('info', message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => log('warn', message, meta),
  error: (message: string, meta?: Record<string, unknown>) => log('error', message, meta),
};

export default logger;
