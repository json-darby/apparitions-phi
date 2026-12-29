import { describe, expect, it } from 'vitest';
import { ask, canAsk, choices, DATE, planOf, send, type Asking, type Guest } from './date';
import { begin } from './run';

const K = begin({ meet: 'f', friends: false, adult: false, you: 'm', name: 'Sam' });
describe('asking somebody out', () => {
  it('always ends in a plan, whatever you pick', () => { for (const who of ['shy', 'bold'] as Guest[]) for (let n = 0; n < 24; n++) { let a: Asking = ask(who), i = 0; for (; choices(a).length && i < 9; i++) a = send(a, (n >> i) % choices(a).length, K); expect(planOf(a)).not.toBeNull(); expect(a.said[a.said.length - 1].line).toBe(DATE.close); } });
  it('one of them is busy tomorrow and says another day', () => { const a = send(ask('bold'), 0, K); expect(planOf(a)).toBeNull(); expect(a.day).toBe('saturday'); expect(choices(a)).toEqual([DATE.agree]); expect(choices(send(a, 0, K))).toBe(DATE.places); });
  it('notices when you remembered where they like to go', () => { const at = (flags: string[]) => { const a = send(ask('shy'), 1, { flags }); return send(a, DATE.places.findIndex((p) => p.place === 'beach'), { flags }).said.map((s) => s.line); }; expect(at(['sea'])).toContain(DATE.loves.shy.knew); expect(at([])).not.toContain(DATE.loves.shy.knew); });
  it('waits until the story is over and you have written back', () => { expect(canAsk(K, 'bold')).toBe(false); expect(canAsk({ ...K, ended: 1 }, 'bold')).toBe(false); expect(canAsk({ ...K, ended: 1, sent: { 'p-us': 0 } }, 'bold')).toBe(true); });
  it('a reply that is not there changes nothing', () => { const a = ask('shy'); expect(send(a, 9, K)).toBe(a); });
});
