import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EventEmitter } from 'node:events';
import { getConfig, getPythonPath } from '../../config.js';
import { logger } from '../../utils/logger.js';
import type { Component, Position, Net, DrcViolation } from '../../types/kicad.js';

type Response = { id: number; success: boolean; data?: unknown; error?: string };
type Pending = { resolve: (r: Response) => void; reject: (e: Error) => void; timer: NodeJS.Timeout };
export class KiCadIPCClient extends EventEmitter {
  private process: ChildProcessWithoutNullStreams | null = null;
  private starting: Promise<void> | null = null;
  private connected = false;
  private pending = new Map<number, Pending>();
  private nextId = 0;
  private buffer = '';
  constructor(private options: { executable?: string; bridgePath?: string; timeout?: number } = {}) { super(); }

  async start(): Promise<void> {
    if (this.starting) return this.starting;
    if (this.process) return;
    const config = getConfig();
    const args = [this.options.bridgePath || fileURLToPath(new URL('../../../python/kicad_bridge.py', import.meta.url))];
    if (config.kicad.apiSocket) args.push('--socket', config.kicad.apiSocket);
    this.buffer = '';
    const proc = spawn(this.options.executable || getPythonPath(), args, {
      stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
      env: { ...process.env, PYTHONUNBUFFERED: '1', KICAD_API_TOKEN: config.kicad.apiToken || '' },
    });
    this.process = proc;
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk: string) => {
      this.buffer += chunk;
      let index: number;
      while ((index = this.buffer.indexOf('\n')) !== -1) {
        const line = this.buffer.slice(0, index); this.buffer = this.buffer.slice(index + 1);
        if (!line.trim()) continue;
        try {
          const response = JSON.parse(line) as Response;
          const pending = this.pending.get(response.id);
          if (pending) { clearTimeout(pending.timer); this.pending.delete(response.id); pending.resolve(response); }
        } catch { this.fail(new Error('Malformed Python bridge response')); }
      }
    });
    proc.stderr.on('data', (data: Buffer) => logger.debug('Python bridge', { message: data.toString().trim() }));
    proc.on('error', error => { if (this.process === proc) this.process = null; this.fail(error); });
    proc.stdin.on('error', error => this.fail(error));
    proc.on('exit', (code, signal) => {
      if (this.process === proc) { this.process = null; this.connected = false; this.buffer = ''; this.fail(new Error(`Python bridge exited (${code ?? signal})`)); this.emit('disconnected'); }
    });
    this.starting = new Promise<void>((resolve, reject) => { proc.once('spawn', resolve); proc.once('error', reject); });
    try { await this.starting; } finally { this.starting = null; }
  }

  private fail(error: Error) {
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(error); }
    this.pending.clear();
  }

  async stop(): Promise<void> {
    const proc = this.process;
    this.connected = false;
    this.fail(new Error('Python bridge stopped'));
    if (!proc) return;
    await new Promise<void>(resolve => {
      if (proc.exitCode !== null) { resolve(); return; }
      proc.once('exit', () => resolve());
      proc.kill();
    });
    if (this.process === proc) this.process = null;
  }

  async command<T = unknown>(command: string, params: Record<string, unknown> = {}): Promise<T> {
    await this.start();
    const id = ++this.nextId;
    const response = await new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`Bridge timeout: ${command}`)); }, this.options.timeout || 30000);
      this.pending.set(id, { resolve, reject, timer });
      this.process!.stdin.write(JSON.stringify({ id, command, params }) + '\n', error => {
        if (error) { clearTimeout(timer); this.pending.delete(id); reject(error); }
      });
    });
    if (!response.success) throw new Error(response.error || `KiCad command failed: ${command}`);
    return response.data as T;
  }

  async connect(socketPath?: string): Promise<boolean> {
    await this.command('connect', socketPath ? { socket_path: socketPath } : {});
    this.connected = true; this.emit('connected'); return true;
  }
  async disconnect(): Promise<void> { await this.stop(); }
  isConnected(): boolean { return this.connected; }
  async getBoardInfo() { return this.command<{ path: string; width: number; height: number; layerCount: number; componentCount: number; netCount: number; trackCount: number }>('get_board_info'); }
  async getComponents(): Promise<Component[]> { return (await this.command<{ components: Component[] }>('get_components')).components; }
  async getNets(): Promise<Net[]> { return (await this.command<{ nets: Net[] }>('get_nets')).nets; }
  async placeComponent(reference: string, position: Position, rotation = 0, layer = 'F.Cu') {
    await this.command('place_component', { reference, ...position, rotation, layer }); return true;
  }
  async rotateComponent(reference: string, angle: number) { await this.command('rotate_component', { reference, angle }); return true; }
  async runDRC() { return this.command<{ violations: DrcViolation[]; errorCount: number; warningCount: number }>('run_drc'); }
  async exportDSN(outputPath: string) { await this.command('export_dsn', { output_path: outputPath }); return true; }
  async importSES(sesPath: string) { await this.command('import_ses', { ses_path: sesPath }); return true; }
}
let client: KiCadIPCClient | null = null;
export function getKiCadClient() { return client ||= new KiCadIPCClient(); }
export async function resetKiCadClient() { await client?.stop(); client = null; }
