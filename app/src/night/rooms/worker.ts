// Builds one room at a time, away from the page, so the ride never waits for it.
import { bake } from './kit';
import { build } from './plan';
const me = self as unknown as { onmessage: ((e: MessageEvent<string>) => void) | null; postMessage(m: unknown, t?: Transferable[]): void };
me.onmessage = (e) => { const b = bake(build(e.data)); me.postMessage({ key: e.data, ...b }, [b.v, b.i.buffer as ArrayBuffer, b.lamps.buffer as ArrayBuffer, b.least.buffer as ArrayBuffer]); };
