/**
 * Configuration management for KiCad MCP Server
 */

import { config as dotenvConfig } from 'dotenv';
import { z } from 'zod';
import path from 'path';
import os from 'os';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { parseSExpr, children, child, atom } from './utils/sexpr.js';

// Get the directory of this file to find the .env file
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

// Load environment variables from project root .env file
dotenvConfig({ path: path.join(projectRoot, '.env'), quiet: true });

// Configuration schema
const ConfigSchema = z.object({
  // KiCad
  kicad: z.object({
    apiSocket: z.string().optional(),
    apiToken: z.string().optional(),
    userDir: z.string().optional(),
    appPath: z.string().optional(),
  }),

  // Nexar/Octopart
  nexar: z.object({
    clientId: z.string().optional(),
    clientSecret: z.string().optional(),
    apiUrl: z.string().url().default('https://api.nexar.com/graphql/'),
    tokenUrl: z.string().url().default('https://identity.nexar.com/connect/token'),
  }),

  // FreeRouting
  freerouting: z.object({
    apiUrl: z.string().url().default('https://api.freerouting.app/v1'),
    apiKey: z.string().optional(),
    timeout: z.number().default(300000), // 5 minutes
  }),

  // Server
  server: z.object({
    logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    debug: z.boolean().default(false),
    defaultProjectDir: z.string().optional(),
  }),

  // Libraries
  libraries: z.object({
    symbolPaths: z.array(z.string()).default([]),
    footprintPaths: z.array(z.string()).default([]),
    model3dPaths: z.array(z.string()).default([]),
    cacheDir: z.string().optional(),
  }),
});

export type Config = z.infer<typeof ConfigSchema>;

/**
 * Get the default KiCad user directory based on OS
 */
function getDefaultKiCadUserDir(): string {
  const platform = os.platform();
  const homeDir = os.homedir();

  switch (platform) {
    case 'win32':
      return path.join(process.env.APPDATA || path.join(homeDir, 'AppData', 'Roaming'), 'kicad', '10.0');
    case 'darwin':
      return path.join(homeDir, 'Library', 'Preferences', 'kicad', '10.0');
    case 'linux':
      return path.join(homeDir, '.config', 'kicad', '10.0');
    default:
      return path.join(homeDir, '.kicad');
  }
}

/**
 * Get the default KiCad application path based on OS
 */
function getDefaultKiCadAppPath(): string {
  const platform = os.platform();

  switch (platform) {
    case 'win32':
      // Check common installation paths
      const windowsPaths = [
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'KiCad', '10.0', 'bin'),
        'C:\\Program Files\\KiCad\\10.0\\bin',
        'C:\\Program Files\\KiCad\\9.0\\bin',
        'C:\\Program Files (x86)\\KiCad\\9.0\\bin',
      ];
      for (const p of windowsPaths) {
        if (fs.existsSync(p)) return p;
      }
      return windowsPaths[0];
    case 'darwin':
      return '/Applications/KiCad/KiCad.app/Contents/MacOS';
    case 'linux':
      return '/usr/bin';
    default:
      return '/usr/bin';
  }
}

/** Interpreter belonging to this checkout or KiCad, never a developer-specific path. */
export function getPythonPath(): string {
  if (process.env.KICAD_PYTHON_PATH) return process.env.KICAD_PYTHON_PATH;
  const candidates = [
    path.join(projectRoot, 'python', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'),
    path.join(getConfig().kicad.appPath || '', 'python.exe'),
  ];
  return candidates.find(p => fs.existsSync(p)) || (process.platform === 'win32' ? 'python' : 'python3');
}

export function getLibraryPaths(kind: 'symbols' | 'footprints'): string[] {
  const config = getConfig();
  const supplied = kind === 'symbols' ? config.libraries.symbolPaths : config.libraries.footprintPaths;
  return [...supplied, path.join(config.kicad.userDir!, 'libraries'), path.resolve(config.kicad.appPath || '', '../share/kicad', kind), `/usr/share/kicad/${kind}`];
}

/** Resolve registered nicknames, including libraries installed in custom locations. */
export function getLibraryTable(kind: 'symbols' | 'footprints'): Record<string, string> {
  const config = getConfig();
  const filename = path.join(config.kicad.userDir!, kind === 'symbols' ? 'sym-lib-table' : 'fp-lib-table');
  if (!fs.existsSync(filename)) return {};
  const table = parseSExpr(fs.readFileSync(filename, 'utf8'));
  const base = path.resolve(config.kicad.appPath!, '../share/kicad');
  return Object.fromEntries(children(table, 'lib').map(lib => [atom(child(lib, 'name')?.[1]), atom(child(lib, 'uri')?.[1]).replace(/\$\{([^}]+)\}/g, (match, key: string) => process.env[key] || (/^KICAD\d+_SYMBOL_DIR$/.test(key) ? path.join(base, 'symbols') : /^KICAD\d+_FOOTPRINT_DIR$/.test(key) ? path.join(base, 'footprints') : match))]));
}

/**
 * Get the default cache directory
 */
function getDefaultCacheDir(): string {
  const platform = os.platform();
  const homeDir = os.homedir();

  switch (platform) {
    case 'win32':
      return path.join(homeDir, 'AppData', 'Local', 'kicad-mcp', 'cache');
    case 'darwin':
      return path.join(homeDir, 'Library', 'Caches', 'kicad-mcp');
    case 'linux':
      return path.join(homeDir, '.cache', 'kicad-mcp');
    default:
      return path.join(homeDir, '.kicad-mcp', 'cache');
  }
}

/**
 * Parse comma-separated paths
 */
function parsePaths(value: string | undefined): string[] {
  if (!value) return [];
  return value.split(',').map(p => p.trim()).filter(p => p.length > 0);
}

/**
 * Load and validate configuration
 */
export function loadConfig(): Config {
  const rawConfig = {
    kicad: {
      apiSocket: process.env.KICAD_API_SOCKET || undefined,
      apiToken: process.env.KICAD_API_TOKEN || undefined,
      userDir: process.env.KICAD_USER_DIR || getDefaultKiCadUserDir(),
      appPath: process.env.KICAD_APP_PATH || getDefaultKiCadAppPath(),
    },
    nexar: {
      clientId: process.env.NEXAR_CLIENT_ID || undefined,
      clientSecret: process.env.NEXAR_CLIENT_SECRET || undefined,
      apiUrl: process.env.NEXAR_API_URL || 'https://api.nexar.com/graphql/',
      tokenUrl: process.env.NEXAR_TOKEN_URL || 'https://identity.nexar.com/connect/token',
    },
    freerouting: {
      apiUrl: process.env.FREEROUTING_API_URL || 'https://api.freerouting.app/v1',
      apiKey: process.env.FREEROUTING_API_KEY || undefined,
      timeout: 300000,
    },
    server: {
      logLevel: (process.env.LOG_LEVEL as Config['server']['logLevel']) || 'info',
      debug: process.env.DEBUG === 'true',
      defaultProjectDir: process.env.DEFAULT_PROJECT_DIR || undefined,
    },
    libraries: {
      symbolPaths: parsePaths(process.env.SYMBOL_LIBRARY_PATHS),
      footprintPaths: parsePaths(process.env.FOOTPRINT_LIBRARY_PATHS),
      model3dPaths: parsePaths(process.env.MODEL_3D_PATHS),
      cacheDir: process.env.COMPONENT_CACHE_DIR || getDefaultCacheDir(),
    },
  };

  return ConfigSchema.parse(rawConfig);
}

/**
 * Check if Nexar API is configured
 */
export function isNexarConfigured(config: Config): boolean {
  return !!(config.nexar.clientId && config.nexar.clientSecret);
}

/**
 * Check if FreeRouting API key is configured
 */
export function isFreeRoutingConfigured(config: Config): boolean {
  return !!config.freerouting.apiKey;
}

/**
 * Get KiCad CLI executable path
 */
export function getKiCadCliPath(config: Config): string {
  const platform = os.platform();
  const ext = platform === 'win32' ? '.exe' : '';
  return path.join(config.kicad.appPath || getDefaultKiCadAppPath(), `kicad-cli${ext}`);
}

/**
 * Ensure cache directory exists
 */
export async function ensureCacheDir(config: Config): Promise<string> {
  const cacheDir = config.libraries.cacheDir || getDefaultCacheDir();
  await fs.promises.mkdir(cacheDir, { recursive: true });
  return cacheDir;
}

// Singleton config instance
let configInstance: Config | null = null;

/**
 * Get the configuration instance (singleton)
 */
export function getConfig(): Config {
  if (!configInstance) {
    configInstance = loadConfig();
  }
  return configInstance;
}

/**
 * Reset config (for testing)
 */
export function resetConfig(): void {
  configInstance = null;
}
