import { describe, it, expect, afterEach } from 'vitest';
import path from 'node:path';
import { KiCadIPCClient } from '../src/integrations/kicad/ipc-client.js';
let client: KiCadIPCClient;
afterEach(async () => { await client?.stop(); });
function bridge(timeout=1000) { return client = new KiCadIPCClient({ executable:process.execPath, bridgePath:path.resolve('tests/fixtures/bridge.mjs'), timeout }); }
describe('IPC request lifecycle', () => {
 it('correlates concurrent responses arriving in reverse order', async () => {
  bridge(); expect(await Promise.all([client.command('echo',{value:'first',delay:100}),client.command('echo',{value:'second',delay:1})])).toEqual(['first','second']);
 });
 it('does not let late responses satisfy a later request', async () => {
  // Explicitly release the expired response while the next request is pending.
  // Short competing timers also measured process startup/load and were flaky.
  bridge(1000); await expect(client.command('hold_response',{value:'late'})).rejects.toThrow('timeout');
  expect(await client.command('release_previous',{value:'next'})).toBe('next');
 });
 it('propagates bridge errors', async () => { bridge(); await expect(client.command('reject')).rejects.toThrow('Intentional'); });
 it('rejects pending requests when the process crashes', async () => { bridge(); await expect(client.command('crash')).rejects.toThrow('exited'); });
 it('rejects malformed responses instead of hanging', async () => { bridge(); await expect(client.command('malformed')).rejects.toThrow('Malformed'); });
 it('handles missing executable without unhandled error events', async () => { client=new KiCadIPCClient({executable:'missing-kicad-python-qa'}); await expect(client.connect()).rejects.toThrow(); });
 it('stops pending work', async () => { bridge(); await client.start(); const work=client.command('hang'); const assertion=expect(work).rejects.toThrow('stopped'); await new Promise(r=>setTimeout(r,10)); await client.stop(); await assertion; });
});
