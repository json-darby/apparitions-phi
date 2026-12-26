// "Check for updates": what it says, and when it restarts. The browser's side is stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkNow, type Checked } from './update';

class Worker { state = 'installing'; private f: (() => void)[] = []; addEventListener(_: string, g: () => void) { this.f.push(g); } go(s: string) { this.state = s; this.f.forEach((g) => g()); } }
const browser = (reg: unknown, onLine = true) => vi.stubGlobal('navigator', { onLine, serviceWorker: { getRegistration: async () => reg } });
const run = async () => { const said: Checked[] = [], restart = vi.fn(); await checkNow((s) => said.push(s), restart); return { said, restart }; };
afterEach(() => vi.unstubAllGlobals());

describe('check for updates', () => {
  it('says so when there is nothing newer', async () => {
    browser({ update: async () => {}, installing: null, waiting: null });
    const { said, restart } = await run(); expect(said).toEqual(['newest']); expect(restart).not.toHaveBeenCalled();
  });
  it('restarts once the new version is in place, and only once', async () => {
    const w = new Worker(); browser({ update: async () => {}, installing: w, waiting: null });
    const { said, restart } = await run(); expect(said).toEqual(['fetching']); w.go('installed'); expect(restart).not.toHaveBeenCalled();
    w.go('activated'); w.go('activated'); expect(restart).toHaveBeenCalledTimes(1);
  });
  it('never restarts into a version that did not arrive', async () => {
    const w = new Worker(); browser({ update: async () => {}, installing: w, waiting: null });
    const { said, restart } = await run(); w.go('redundant'); expect(said).toEqual(['fetching', 'failed']); expect(restart).not.toHaveBeenCalled();
  });
  it('knows when there is no connection', async () => {
    browser({ update: async () => { throw new TypeError('offline'); }, installing: null, waiting: null }, false);
    expect((await run()).said).toEqual(['offline']);
  });
});
