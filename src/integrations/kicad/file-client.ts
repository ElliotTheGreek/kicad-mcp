import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { getConfig, getLibraryPaths, getLibraryTable } from '../../config.js';

/** Run pcbnew in KiCad's bundled interpreter, separate from the IPC virtualenv. */
export async function pcbFileCommand<T = Record<string, unknown>>(command: string, params: Record<string, unknown>): Promise<T> {
  const python = process.env.KICAD_PCB_PYTHON_PATH || path.join(getConfig().kicad.appPath || '', 'python.exe');
  return new Promise((resolve, reject) => {
    const proc = execFile(python, [fileURLToPath(new URL('../../../python/pcb_file.py', import.meta.url))], {
      timeout: 120000, windowsHide: true, maxBuffer: 16 * 1024 * 1024,
    }, (error, stdout, stderr) => {
      if (error) { reject(new Error(`KiCad file operation failed: ${stderr || error.message}`)); return; }
      try {
        const result = JSON.parse(stdout);
        if (!result.success) throw new Error(result.error);
        resolve(result.data as T);
      } catch (e) { reject(e); }
    });
    proc.stdin!.on('error', reject);
    proc.stdin!.end(JSON.stringify({ command, params: { footprintPaths: getLibraryPaths('footprints'), footprintTable: getLibraryTable('footprints'), ...params } }));
  });
}
