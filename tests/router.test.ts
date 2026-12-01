import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
const fakes=vi.hoisted(()=>({processes:[] as any[],importBoard:vi.fn(),check:vi.fn()}));
vi.mock('node:child_process',async()=>{const {EventEmitter}=await import('node:events');return {spawn:vi.fn(()=>{const proc=new EventEmitter() as any;proc.stdout=new EventEmitter();proc.stderr=new EventEmitter();proc.kill=vi.fn(()=>{proc.emit('close',null);return true;});fakes.processes.push(proc);return proc;})};});
vi.mock('../src/integrations/kicad/file-client.js',()=>({pcbFileCommand:fakes.importBoard}));
vi.mock('../src/integrations/kicad/cli.js',()=>({runRuleCheck:fakes.check}));
import {startLocalRouting,getLocalRoutingStatus,cancelLocalRouting,stopLocalRouting} from '../src/integrations/freerouting/local.js';
let dir:string;
beforeEach(async()=>{vi.stubEnv('FREEROUTING_PATH',process.execPath);fakes.processes=[];fakes.importBoard.mockReset().mockResolvedValue({});fakes.check.mockReset().mockResolvedValue({passed:true});await fs.mkdir('.qa/router-faults',{recursive:true});dir=await fs.mkdtemp(path.resolve('.qa/router-faults/run-'));await fs.writeFile(path.join(dir,'in.dsn'),'(pcb test)');await fs.writeFile(path.join(dir,'board.kicad_pcb'),'original board');});
afterEach(()=>{stopLocalRouting();vi.unstubAllEnvs();});
async function start(overrides={}){return startLocalRouting({dsnPath:path.join(dir,'in.dsn'),pcbPath:path.join(dir,'board.kicad_pcb'),importResult:true,timeoutMs:1000,...overrides});}
async function wait(id:string,predicate=(s:any)=>s.status!=='running'){const deadline=Date.now()+2000;for(;;){const state=getLocalRoutingStatus(id);if(predicate(state))return state;if(Date.now()>deadline)throw new Error('Fault test timed out');await new Promise(r=>setTimeout(r,5));}}
describe('router failure recovery',()=>{
 it('propagates process failure and retains board',async()=>{const job=await start();fakes.processes[0].emit('close',7);expect((await wait(job.id)).error).toContain('code 7');expect(fakes.importBoard).not.toHaveBeenCalled();expect(await fs.readFile(path.join(dir,'board.kicad_pcb'),'utf8')).toBe('original board');});
 it('rejects absent output instead of claiming completion',async()=>{const job=await start();fakes.processes[0].emit('close',0);expect((await wait(job.id)).status).toBe('failed');expect(fakes.importBoard).not.toHaveBeenCalled();});
 it('rejects invalid session output',async()=>{const job=await start();await fs.writeFile(job.outputPath,'not a session');fakes.processes[0].emit('close',0);expect((await wait(job.id)).error).toContain('valid session');});
 it('times out and kills the process',async()=>{const job=await start({timeoutMs:15});const status=await wait(job.id);expect(status.error).toContain('timed out');expect(status.completedAt).toBeTruthy();expect(fakes.processes[0].kill).toHaveBeenCalledOnce();});
 it('cancels without importing a late result',async()=>{const job=await start();expect(cancelLocalRouting(job.id).status).toBe('cancelled');await fs.writeFile(job.outputPath,'(session test)');fakes.processes[0].emit('close',0);expect(getLocalRoutingStatus(job.id).status).toBe('cancelled');expect(fakes.importBoard).not.toHaveBeenCalled();});
 it('refuses to overwrite a board edited while routing',async()=>{const job=await start();await fs.writeFile(path.join(dir,'board.kicad_pcb'),'new user work');await fs.writeFile(job.outputPath,'(session test)');fakes.processes[0].emit('close',0);expect((await wait(job.id)).error).toContain('Board changed');expect(fakes.importBoard).not.toHaveBeenCalled();expect(await fs.readFile(path.join(dir,'board.kicad_pcb'),'utf8')).toBe('new user work');});
 it('reports import failure',async()=>{fakes.importBoard.mockRejectedValue(new Error('Import failed'));const job=await start();await fs.writeFile(job.outputPath,'(session test)');fakes.processes[0].emit('close',0);expect((await wait(job.id)).error).toBe('Import failed');expect(fakes.check).not.toHaveBeenCalled();});
 it('does not claim cancellation once import is underway',async()=>{let release!:()=>void;fakes.importBoard.mockImplementation(()=>new Promise<void>(r=>{release=r;}));const job=await start();await fs.writeFile(job.outputPath,'(session test)');fakes.processes[0].emit('close',0);await wait(job.id,s=>s.phase==='importing');expect(()=>cancelLocalRouting(job.id)).toThrow('cannot be cancelled');release();expect((await wait(job.id)).status).toBe('completed');expect(cancelLocalRouting(job.id).status).toBe('completed');});
 it('rejects unknown job IDs',()=>{expect(()=>getLocalRoutingStatus('missing')).toThrow('Unknown');expect(()=>cancelLocalRouting('missing')).toThrow('Unknown');});
});
