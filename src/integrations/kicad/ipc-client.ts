/**
 * KiCad IPC API Client
 *
 * Communicates with KiCad 9+ via Python bridge subprocess.
 * The Python bridge uses the kipy (kicad-python) library to
 * interface with KiCad's IPC API.
 */

import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { EventEmitter } from 'events';
import { logger } from '../../utils/logger.js';
import { getConfig } from '../../config.js';
import type {
  Component,
  Position,
  Net,
  DrcViolation,
} from '../../types/kicad.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface BridgeRequest {
  command: string;
  params: Record<string, unknown>;
}

interface BridgeResponse {
  success: boolean;
  data?: unknown;
  error?: string;
}

interface PendingRequest {
  resolve: (value: BridgeResponse) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
}

export class KiCadIPCClient extends EventEmitter {
  private pythonProcess: ChildProcess | null = null;
  private connected: boolean = false;
  private pendingRequests: Map<number, PendingRequest> = new Map();
  private requestId: number = 0;
  private responseBuffer: string = '';
  private readonly requestTimeout: number = 30000; // 30 seconds

  constructor() {
    super();
  }

  /**
   * Start the Python bridge subprocess
   */
  async start(): Promise<void> {
    if (this.pythonProcess) {
      logger.warn('Python bridge already running');
      return;
    }

    const config = getConfig();
    const pythonPath = path.resolve(__dirname, '../../../python/kicad_bridge.py');

    const args = [pythonPath];
    if (config.kicad.apiSocket) {
      args.push('--socket', config.kicad.apiSocket);
    }
    if (config.kicad.apiToken) {
      args.push('--token', config.kicad.apiToken);
    }

    // Use Python from kicad-mcp conda environment (Python 3.12)
    // kipy requires Python 3.9-3.12, not 3.13+
    const pythonExecutable = process.env.KICAD_PYTHON_PATH ||
      'C:\\Users\\ElliotMousseau\\anaconda3\\envs\\kicad-mcp\\python.exe';

    logger.info('Starting Python bridge', { pythonPath, pythonExecutable });

    return new Promise((resolve, reject) => {
      try {
        this.pythonProcess = spawn(pythonExecutable, args, {
          stdio: ['pipe', 'pipe', 'pipe'],
          env: { ...process.env, PYTHONUNBUFFERED: '1' },
        });

        this.pythonProcess.stdout?.on('data', (data: Buffer) => {
          this.handleStdout(data);
        });

        this.pythonProcess.stderr?.on('data', (data: Buffer) => {
          const message = data.toString().trim();
          if (message) {
            logger.debug(`Python bridge: ${message}`);
          }
        });

        this.pythonProcess.on('error', (error) => {
          logger.error('Python bridge process error', { error: error.message });
          this.emit('error', error);
          reject(error);
        });

        this.pythonProcess.on('exit', (code, signal) => {
          logger.info('Python bridge exited', { code, signal });
          this.pythonProcess = null;
          this.connected = false;
          this.emit('disconnected');
        });

        // Give the process a moment to start
        setTimeout(() => {
          if (this.pythonProcess && !this.pythonProcess.killed) {
            logger.info('Python bridge started successfully');
            resolve();
          }
        }, 500);

      } catch (error) {
        logger.error('Failed to start Python bridge', {
          error: error instanceof Error ? error.message : String(error),
        });
        reject(error);
      }
    });
  }

  /**
   * Stop the Python bridge subprocess
   */
  async stop(): Promise<void> {
    if (!this.pythonProcess) {
      return;
    }

    logger.info('Stopping Python bridge');

    return new Promise((resolve) => {
      if (this.pythonProcess) {
        this.pythonProcess.once('exit', () => {
          this.pythonProcess = null;
          this.connected = false;
          resolve();
        });

        this.pythonProcess.kill('SIGTERM');

        // Force kill after timeout
        setTimeout(() => {
          if (this.pythonProcess) {
            this.pythonProcess.kill('SIGKILL');
          }
        }, 5000);
      } else {
        resolve();
      }
    });
  }

  /**
   * Handle stdout data from Python process
   */
  private handleStdout(data: Buffer): void {
    this.responseBuffer += data.toString();

    // Process complete JSON lines
    const lines = this.responseBuffer.split('\n');
    this.responseBuffer = lines.pop() || '';

    for (const line of lines) {
      if (line.trim()) {
        try {
          const response = JSON.parse(line) as BridgeResponse;
          this.handleResponse(response);
        } catch (error) {
          logger.error('Failed to parse bridge response', { line });
        }
      }
    }
  }

  /**
   * Handle a response from the Python bridge
   */
  private handleResponse(response: BridgeResponse): void {
    // For now, responses are synchronous per-request
    // In the future, we could add request IDs for async handling
    const pending = this.pendingRequests.values().next().value as PendingRequest | undefined;
    if (pending) {
      clearTimeout(pending.timeout);
      this.pendingRequests.delete(this.pendingRequests.keys().next().value!);
      pending.resolve(response);
    }
  }

  /**
   * Send a command to the Python bridge
   */
  private async sendCommand(
    command: string,
    params: Record<string, unknown> = {}
  ): Promise<BridgeResponse> {
    if (!this.pythonProcess || !this.pythonProcess.stdin) {
      throw new Error('Python bridge not running');
    }

    const requestId = ++this.requestId;
    const request: BridgeRequest = { command, params };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error(`Request timeout: ${command}`));
      }, this.requestTimeout);

      this.pendingRequests.set(requestId, { resolve, reject, timeout });

      const message = JSON.stringify(request) + '\n';
      this.pythonProcess!.stdin!.write(message);
    });
  }

  /**
   * Connect to KiCad via IPC API
   */
  async connect(): Promise<boolean> {
    if (!this.pythonProcess) {
      await this.start();
    }

    const response = await this.sendCommand('connect');
    this.connected = response.success;

    if (this.connected) {
      this.emit('connected');
      logger.info('Connected to KiCad');
    } else {
      logger.error('Failed to connect to KiCad', { error: response.error });
    }

    return this.connected;
  }

  /**
   * Disconnect from KiCad
   */
  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.sendCommand('disconnect');
      this.connected = false;
      this.emit('disconnected');
    }
  }

  /**
   * Check if connected to KiCad
   */
  isConnected(): boolean {
    return this.connected;
  }

  // ==========================================================================
  // Board Operations
  // ==========================================================================

  /**
   * Get current board information
   */
  async getBoardInfo(): Promise<{
    width: number;
    height: number;
    layerCount: number;
    componentCount: number;
    netCount: number;
    trackCount: number;
  } | null> {
    const response = await this.sendCommand('get_board_info');
    if (response.success && response.data) {
      return response.data as {
        width: number;
        height: number;
        layerCount: number;
        componentCount: number;
        netCount: number;
        trackCount: number;
      };
    }
    return null;
  }

  /**
   * Get all components on the board
   */
  async getComponents(): Promise<Component[]> {
    const response = await this.sendCommand('get_components');
    if (response.success && response.data) {
      const data = response.data as { components: Component[] };
      return data.components;
    }
    return [];
  }

  /**
   * Get all nets on the board
   */
  async getNets(): Promise<Net[]> {
    const response = await this.sendCommand('get_nets');
    if (response.success && response.data) {
      const data = response.data as { nets: Net[] };
      return data.nets;
    }
    return [];
  }

  /**
   * Place or move a component
   */
  async placeComponent(
    reference: string,
    position: Position,
    rotation: number = 0,
    layer: string = 'F.Cu'
  ): Promise<boolean> {
    const response = await this.sendCommand('place_component', {
      reference,
      x: position.x,
      y: position.y,
      rotation,
      layer,
    });
    return response.success;
  }

  /**
   * Rotate a component
   */
  async rotateComponent(reference: string, angle: number): Promise<boolean> {
    const response = await this.sendCommand('rotate_component', {
      reference,
      angle,
    });
    return response.success;
  }

  /**
   * Run Design Rule Check
   */
  async runDRC(): Promise<{
    violations: DrcViolation[];
    errorCount: number;
    warningCount: number;
  }> {
    const response = await this.sendCommand('run_drc');
    if (response.success && response.data) {
      return response.data as {
        violations: DrcViolation[];
        errorCount: number;
        warningCount: number;
      };
    }
    return { violations: [], errorCount: 0, warningCount: 0 };
  }

  /**
   * Export board to Specctra DSN format
   */
  async exportDSN(outputPath: string): Promise<boolean> {
    const response = await this.sendCommand('export_dsn', { output_path: outputPath });
    return response.success;
  }

  /**
   * Import routed Specctra session file
   */
  async importSES(sesPath: string): Promise<boolean> {
    const response = await this.sendCommand('import_ses', { ses_path: sesPath });
    return response.success;
  }
}

// Singleton instance
let clientInstance: KiCadIPCClient | null = null;

/**
 * Get the KiCad IPC client instance (singleton)
 */
export function getKiCadClient(): KiCadIPCClient {
  if (!clientInstance) {
    clientInstance = new KiCadIPCClient();
  }
  return clientInstance;
}

/**
 * Reset client (for testing)
 */
export function resetKiCadClient(): void {
  if (clientInstance) {
    clientInstance.stop();
  }
  clientInstance = null;
}
