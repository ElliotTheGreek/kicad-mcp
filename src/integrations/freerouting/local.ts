import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { pcbFileCommand } from '../kicad/file-client.js';
import { runRuleCheck } from '../kicad/cli.js';

export function localRouterPath(): string {
  return process.env.FREEROUTING_PATH || path.join(process.env.LOCALAPPDATA || '', 'kicad-mcp', 'tools', process.platform === 'win32' ? 'freerouting-cli.exe' : 'freerouting-cli');
}
type Job = { id: string; status: 'running' | 'completed' | 'failed' | 'cancelled'; phase: 'routing' | 'importing' | 'checking'; startedAt: string; completedAt?: string; outputPath: string; log: string; error?: string; validation?: unknown; imported?: boolean };
const jobs = new Map<string, { job: Job; process: ChildProcess }>();
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

export async function startLocalRouting(options: { dsnPath: string; pcbPath?: string; importResult?: boolean; maxPasses?: number; fanout?: boolean; optimize?: boolean; timeoutMs?: number }) {
  const executable = localRouterPath();
  if (!existsSync(executable)) throw new Error('Local Freerouting CLI not found. Set FREEROUTING_PATH. No cloud account is required.');
  const input = path.resolve(options.dsnPath);
  if (path.extname(input).toLowerCase() !== '.dsn') throw new Error('Routing input must be a .dsn file');
  await fs.access(input);
  const id = randomUUID();
  const output = path.join(path.dirname(input), `${path.basename(input, '.dsn')}-${id}.ses`);
  const boardHash = options.pcbPath ? digest(await fs.readFile(options.pcbPath)) : undefined;
  const extraInputs: string[] = [];
  if (options.pcbPath) {
    extraInputs.push(path.resolve(options.pcbPath));
    for (const extension of ['.kicad_pro', '.kicad_dru']) {
      const candidate = options.pcbPath.replace(/\.kicad_pcb$/i, extension);
      if (existsSync(candidate)) extraInputs.push(path.resolve(candidate));
    }
  }
  const args = ['-de', input, ...extraInputs, '-do', output,
    `--router.autorouter.max_passes=${options.maxPasses ?? 10}`, '--router.max_threads=2',
    `--router.fanout.enabled=${options.fanout ?? true}`, `--router.optimizer.enabled=${options.optimize ?? true}`];
  const proc = spawn(executable, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const job: Job = { id, status: 'running', phase: 'routing', startedAt: new Date().toISOString(), outputPath: output, log: '' };
  jobs.set(id, { job, process: proc });
  const collect = (data: Buffer) => { job.log = (job.log + data.toString()).slice(-16000); };
  proc.stdout.on('data', collect); proc.stderr.on('data', collect);
  const timer = setTimeout(() => { job.error = 'Local routing timed out'; job.status = 'failed'; job.completedAt = new Date().toISOString(); proc.kill(); }, options.timeoutMs ?? 300000);
  proc.on('error', error => { clearTimeout(timer); job.status = 'failed'; job.error = error.message; job.completedAt = new Date().toISOString(); });
  proc.on('close', async code => {
    clearTimeout(timer);
    if (job.status !== 'running') return;
    try {
      if (code !== 0) throw new Error(`Freerouting exited with code ${code}`);
      const outputContent = await fs.readFile(output, 'utf8');
      if (job.status !== 'running') return;
      if (!/^\s*\(session\b/.test(outputContent)) throw new Error('Freerouting did not produce a valid session');
      if (options.importResult && options.pcbPath) {
        if (digest(await fs.readFile(options.pcbPath)) !== boardHash) throw new Error('Board changed during routing; result retained but not imported');
        if (job.status !== 'running') return;
        job.phase = 'importing';
        await pcbFileCommand('import_ses', { pcbPath: options.pcbPath, sesPath: output });
        job.imported = true;
        job.phase = 'checking';
        job.validation = await runRuleCheck('pcb', options.pcbPath);
      }
      job.status = 'completed';
    } catch (error) { job.status = 'failed'; job.error = error instanceof Error ? error.message : String(error); }
    job.completedAt = new Date().toISOString();
  });
  return { ...job };
}

export function getLocalRoutingStatus(id: string): Job {
  const record = jobs.get(id);
  if (!record) throw new Error(`Unknown local routing job: ${id}`);
  return { ...record.job };
}
export function cancelLocalRouting(id: string): Job {
  const record = jobs.get(id);
  if (!record) throw new Error(`Unknown local routing job: ${id}`);
  if (record.job.status === 'running') {
    if (record.job.phase !== 'routing') throw new Error('Routing has finished; import/validation is in progress and cannot be cancelled');
    record.job.status = 'cancelled'; record.job.completedAt = new Date().toISOString(); record.process.kill();
  }
  return { ...record.job };
}
export function stopLocalRouting(): void { for (const { job } of jobs.values()) if (job.status === 'running' && job.phase === 'routing') cancelLocalRouting(job.id); }
